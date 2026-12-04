"""Optional local step/pass metrics for /review-and-prep and /ship-and-land (Track 24A).

Loaded only by telemetry.py's early `metrics` dispatch, through a path derived from
telemetry.py itself, so it works under `python3 -I`. Records live in
<state>/analytics/workflow-metrics/<sha256(session_id)>.jsonl. This module never
touches the legacy start/finish handoff except to bind the first run event to it,
never calls the gstack logger or provenance detectors, and never changes a
workflow outcome: every result is one JSON envelope and the launcher exits 0.
See docs/telemetry.md#workflow-metrics and docs/workflow-metrics.schema.json.
"""
import errno
import fcntl
import hashlib
import json
import math
import os
import re
import select
import stat
import subprocess
import sys
import time
import traceback
import uuid
from pathlib import Path

V = 1
PASS_VERSIONS = (1, 2, 3, 4)
STDIN_LIMIT = 16 * 1024
MAX_DEPTH = 8
MAX_ARRAY = 256
MAX_RECORDS = 4096
MAX_BYTES = 8 * 1024 * 1024
ENVELOPE_LIMIT = 16 * 1024
DIAGNOSTICS_LIMIT = 4 * 1024
RECEIPT_LIMIT = 2 * 1024
STDIN_DEADLINE_S = 0.25
GIT_DEADLINE_S = 0.25
OPS = ("begin", "end", "decision", "pass", "correction", "read")
RECORD_OPS = ("begin", "end", "decision", "pass", "correction", "usage", "finding-cycles")
RECORD_VERSIONS = {"usage": 2, "finding-cycles": 3}
USAGE_STATUSES = ("ok", "partial", "unavailable")
USAGE_HARNESSES = ("claude", "codex", "cursor", "grok", "unknown")
USAGE_RELATIONS = ("own", "subagent", "nested", "cross-harness")
USAGE_EVIDENCE = ("direct", "correlated", "unknown")
USAGE_LINK_EVIDENCE = ("direct", "correlated")
USAGE_PLACEMENTS = ("step", "overlapping", "outside-steps")
USAGE_SLOTS = ("primary", "secondary")
USAGE_CLASSES = ("input", "cache_read", "cache_write", "output", "reasoning")
USAGE_REASONS = (
    "unverified-source", "harness-session-unknown", "log-missing", "log-truncated",
    "scan-budget", "malformed-record", "not-reported", "unsupported", "ambiguous",
    "outlived-step", "may-continue", "window-not-reported", "too-many-buckets",
    "too-many-sources", "too-many-models", "too-many-passes", "capacity",
    "no-usage-record", "missing-reference", "conflicting-usage",
    "partial-tail", "event-conflict",
)
MAX_USAGE_SOURCES = 64
MAX_USAGE_BUCKETS = 256
MAX_USAGE_WINDOWS = 8
MAX_USAGE_MODELS = 16
MAX_USAGE_PASSES = 32
MAX_USAGE_RECORD_BYTES = 65536
STAGES = ("review-and-prep", "ship-and-land")
PHASES = ("run", "evidence", "scope", "base-integration", "local-pass", "voice",
          "completion", "pregate", "coverage", "documentation", "tests", "commit",
          "publication", "external-review", "triage", "fix", "readiness", "handoff",
          "reuse", "release", "ship", "landing")
WAIT_CATEGORIES = ("human", "external-review", "checks", "deploy", "tool", "other")
DECISIONS = ("RUN", "REUSE", "N/A")
DECISION_REASONS = ("required", "matching-evidence", "candidate-changed", "base-changed",
                    "policy-changed", "evidence-missing", "evidence-stale",
                    "not-applicable", "user-deferred", "unknown")
SEVERITIES = ("P0", "P1", "P2", "P3", "critical", "high", "medium", "low", "info", "unknown")
RUBRICS = ("core", "specialist", "adversarial", "greptile", "gstack-review", "other", "unknown")
ADJUDICATIONS = ("accepted", "rejected", "deferred", "duplicate", "unclassified")
RESOLUTIONS = ("open", "fixed", "unknown")
NORMALIZED = {"P0": "critical", "critical": "critical", "P1": "high", "high": "high",
              "P2": "medium", "medium": "medium", "P3": "low", "low": "low",
              "info": "info", "unknown": "unclassified"}
# v=2 finding attribution (docs/telemetry.md#workflow-metrics-attribution): the part that reported a finding.
PART_RE = re.compile(r"(?:specialist:[a-z][a-z0-9-]{0,63}|red-team|native-adversarial|core|qa|greptile"
                     r"|outside:(?:challenge|structured))")
ATTRIBUTION_REASONS = ("not-reported", "unlisted-part", "unsupported")  # producer-sendable; the read adds v1-record
MAX_FOUND_BY = 8
MAX_PARTS = 24  # distinct part labels per scope in a read; the full label list is 16 with every upstream specialist
# v=3 delegated attempts (docs/telemetry.md#workflow-metrics-delegated): the provider a delegated part ran through.
DELEGATE_LABEL_RE = re.compile(r"[a-z][a-z0-9-]{0,31}")
DELEGATE_OUTCOMES = ("credited", "fell-back")
FALLBACK_REASONS = ("unresolved-claim", "timeout", "failed", "refused", "needs-context", "uncredited",
                    "unparsed-finding", "worktree-changed")
NAMESPACE = "9aa572eb-215f-452f-99e8-2bfdf0329cf3"
DELEGATE_COUNTS = ("wall_ms", "input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")
MAX_PROVIDERS = 8  # distinct provider labels in a read
# Finding identities and snapshots (docs/telemetry.md#workflow-metrics-finding-identities).
FINDING_KEY_RE = re.compile(r"fk1:[0-9a-f]{16}")
FINDING_CLASSES = ("safety", "concurrency", "contract", "validation", "scope", "test-gap",
                   "docs", "performance", "maintainability", "correctness", "other")
FINDING_CYCLE_COVERAGES = ("full", "delta", "mixed")
FINDING_CYCLE_OBSERVED = ("complete", "partial")
FINDING_CYCLE_PRIORS = ("none", "imported", "partial", "unavailable:not-supplied",
                        "unavailable:corrupt", "unavailable:newer-schema", "unavailable:not-stopped",
                        "unavailable:head-mismatch", "unavailable:binding-mismatch", "unavailable:digest-mismatch",
                        "unavailable:unusable-file", "unavailable:not-recorded")
MAX_FINDING_CYCLES = 32
FIX_TEXT = {
    "capture-disabled": "Detailed capture is off; no action is needed.",
    "invalid-input": "Send one valid JSON object on stdin; see the operation help.",
    "unsupported-version": "Use v=1 (a pass alone may use v=2 for attributed findings, v=3 for a delegated attempt, or v=4 for finding identities), or upgrade gstack-extend.",
    "identity-missing": "Provide the exact GE_TELEMETRY start session ID, or continue without capture.",
    "identity-mismatch": "Use the start ID from this invocation in this checkout, or continue without capture.",
    "unsafe-path": "Inspect the configured state root; nothing was moved, deleted or chmodded.",
    "lock-busy": "Drop this capture attempt; do not retry it.",
    "capacity": "Mark capture partial and continue the workflow; do not truncate the run file.",
    "malformed-record": "Mark capture partial and continue the workflow; do not repair the run file in place.",
    "partial-tail": "Mark capture partial and continue the workflow; do not append behind torn bytes.",
    "event-conflict": "Preserve the original event; a changed payload needs a new caller decision, never an overwrite.",
    "io-error": "Inspect the configured state root; continue the workflow without this capture.",
    "capture-missing": "No bound run exists for that ID; continue without capture.",
    "ambiguous-binding": "Run the first metrics call from the same git checkout as the legacy start, or continue without capture.",
    "clock-invalid": "Treat the affected duration as unknown; wall time is clock-sensitive.",
    "candidate-changed": "Start a new pass for the new candidate; keep the observed wall time labelled mixed.",
}
UUID_RE = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
SESSION_RE = re.compile(r"extend-" + UUID_RE.pattern)
VOICE_RE = re.compile(r"(?:[a-z][a-z0-9-]{0,63}|" + UUID_RE.pattern + r")")
SAFE_ID_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,127}")
HASH_RE = re.compile(r"(?:[0-9a-f]{40}|[0-9a-f]{64})")
SHA256_RE = re.compile(r"[0-9a-f]{64}")
RELEASE_RE = re.compile(r"[0-9]+(\.[0-9]+){2,3}")  # three-part releases and retained legacy four-part records
CANDIDATE_KEYS = ("candidate_head", "candidate_tree", "candidate_base", "binding")
# Why a read summary left something unknown (data.unknown_reasons; docs/telemetry.md#workflow-metrics-unknown).
UNKNOWN_REASONS = ("malformed-record", "partial-tail", "event-conflict", "missing-begin", "missing-end",
                   "missing-reference", "conflicting-terminal", "competing-correction", "incomplete-pass",
                   "cross-candidate", "clock-invalid", "open-wait", "unrecorded-work", "too-many-parts", "too-many-providers")
# The subset that means the stored records contradict or orphan each other: the read is partial.
INTEGRITY_REASONS = ("malformed-record", "partial-tail", "event-conflict", "missing-begin",
                     "missing-reference", "conflicting-terminal", "competing-correction", "cross-candidate")
# Reads pair a RUN decision with a begun step by step_id. A record written by the last
# pre-span release, 0.50.0, or earlier (or with no readable producer_version) may be offset by an unpaired
# top-level same-phase step, because those producers gave decisions fresh IDs; any later
# producer must match step_id exactly (docs/telemetry.md#workflow-metrics-untimed).
LEGACY_PAIRING_MAX = (0, 50, 0, 0)


class Fail(Exception):
    def __init__(self, status, reason, field=None, expected=None, actual=None, limit=None,
                 cause=None, side_effects="none"):
        super().__init__(reason)
        self.status, self.reason = status, reason
        self.field, self.expected = field, expected
        self.actual, self.limit, self.cause = actual, limit, cause
        self.side_effects = side_effects
        self.trace = None


def _now_ms():
    return int(time.time() * 1000)


def producer_version():
    try:
        text = _read_capped(Path(__file__).resolve().parents[2] / "VERSION", 128).decode("utf-8").strip()
    except (OSError, UnicodeDecodeError):
        return None
    return text if RELEASE_RE.fullmatch(text) else None


def state_root():
    override = os.environ.get("GSTACK_EXTEND_STATE_DIR")
    if override and os.path.isabs(override):
        return Path(override)
    return Path.home() / ".gstack-extend"


def metrics_disabled():
    """(disabled, config_source env names). Env off wins; provenance=false/off wins over detail."""
    sources = []
    env = os.environ.get("GSTACK_EXTEND_WORKFLOW_METRICS")
    if env is not None:
        sources.append("GSTACK_EXTEND_WORKFLOW_METRICS")
        if env in ("off", "false"):
            return True, sources
    try:
        raw = _read_capped(state_root() / "config", 1 << 20)
    except FileNotFoundError:
        return False, sources
    except OSError:
        return True, sources  # unreadable config is not evidence provenance is on (legacy rule)
    for line in raw.decode("utf-8", "replace").splitlines():
        name, sep, value = line.partition("=")
        if sep and name == "provenance":
            return value.strip() in ("false", "off"), sources
    return False, sources


def _read_capped(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > limit:
            raise OSError(errno.EINVAL, "not a private regular file")
        with os.fdopen(fd, "rb") as stream:
            fd = -1
            return stream.read(limit)
    finally:
        if fd >= 0:
            os.close(fd)


def diagnostics_for(op, fail, config_sources=()):
    diag = {
        "operation": op, "component": "workflow-metrics", "field": fail.field,
        "expected": fail.expected, "actual": fail.actual, "limit": fail.limit,
        "code": fail.reason, "doc_anchor": "docs/telemetry.md#workflow-metrics-" + fail.reason,
        "fix": FIX_TEXT.get(fail.reason, FIX_TEXT["io-error"]),
        "side_effects": fail.side_effects, "retry_bound": 0,
        "helper_version": producer_version(), "schema_version": V,
        "config_source": list(config_sources), "cause": fail.cause, "trace": fail.trace,
    }
    if len(json.dumps(diag).encode()) > DIAGNOSTICS_LIMIT:
        # Fields are bounded by construction; drop the variable ones rather than exceed the cap.
        diag.update(expected=None, actual=None, limit=None, cause=None, trace=None)
    return diag


def emit(status, reason, session_id, event_id, data, op, fail=None, config_sources=()):
    diag = diagnostics_for(op, fail, config_sources) if fail is not None else None
    envelope = {"v": V, "status": status, "reason": reason, "session_id": session_id,
                "event_id": event_id, "data": data, "diagnostics": diag}
    text = json.dumps(envelope, ensure_ascii=True, separators=(",", ":"))
    if len(text.encode()) > ENVELOPE_LIMIT:
        envelope = {"v": V, "status": "partial", "reason": "capacity", "session_id": session_id,
                    "event_id": event_id, "data": {"capture": "partial"},
                    "diagnostics": diagnostics_for(op, Fail("partial", "capacity"), config_sources)}
        text = json.dumps(envelope, ensure_ascii=True, separators=(",", ":"))
    print(text)
    # A closed fd 2 leaves sys.stderr None, and print(file=None) would add a second line to stdout.
    if status not in ("recorded", "replayed", "ok") and sys.stderr is not None:
        try:  # a broken stderr pipe must not turn into a second envelope on stdout
            print(f"workflow-metrics: {status} ({reason}). See docs/telemetry.md#workflow-metrics-{reason}.",
                  file=sys.stderr)
        except OSError:
            pass
    return envelope


def read_stdin():
    # Python sets sys.stdin to None when fd 0 was closed at startup. Check that first: a file the
    # interpreter opened since may now occupy fd 0 (seen on Python 3.9) and must never be read as input.
    if sys.stdin is None:
        raise Fail("unavailable", "invalid-input", field="stdin", cause="stdin-unavailable")
    if os.isatty(0):
        raise Fail("unavailable", "invalid-input", field="stdin", expected="pipe-or-file",
                   cause="stdin-tty")
    try:
        info = os.fstat(0)
    except OSError:
        raise Fail("unavailable", "invalid-input", field="stdin", cause="stdin-unavailable") from None
    chunks, total = [], 0
    if stat.S_ISREG(info.st_mode):
        while True:
            chunk = os.read(0, min(8192, STDIN_LIMIT + 1 - total))
            if not chunk:
                break
            chunks.append(chunk)
            total += len(chunk)
            if total > STDIN_LIMIT:
                break
    else:
        # O_NONBLOCK lives on the shared open file description, so restore it for any
        # sibling process that inherited the same stdin.
        was_blocking = os.get_blocking(0)
        os.set_blocking(0, False)
        try:
            deadline = time.monotonic() + STDIN_DEADLINE_S
            while True:
                remaining = deadline - time.monotonic()
                if remaining <= 0 or not select.select([0], [], [], remaining)[0]:
                    raise Fail("unavailable", "invalid-input", field="stdin", cause="input-timeout",
                               limit=int(STDIN_DEADLINE_S * 1000))
                try:
                    chunk = os.read(0, min(8192, STDIN_LIMIT + 1 - total))
                except BlockingIOError:
                    continue
                if not chunk:
                    break
                chunks.append(chunk)
                total += len(chunk)
                if total > STDIN_LIMIT:
                    break
        finally:
            try:
                os.set_blocking(0, was_blocking)
            except OSError:
                pass
    data = b"".join(chunks)
    if len(data) > STDIN_LIMIT:
        raise Fail("unavailable", "invalid-input", field="stdin", actual=len(data), limit=STDIN_LIMIT,
                   cause="input-too-large")
    if not data:
        raise Fail("unavailable", "invalid-input", field="stdin", cause="input-empty")
    return data


def _no_dupes(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError("duplicate-key")
        obj[key] = value
    return obj


def _const(_value):
    raise ValueError("nonfinite")


def parse_request(data):
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise Fail("unavailable", "invalid-input", field="stdin", cause="invalid-utf8") from None
    try:
        parsed = json.loads(text, object_pairs_hook=_no_dupes, parse_constant=_const)
    except ValueError:
        raise Fail("unavailable", "invalid-input", field="stdin", cause="invalid-json") from None
    except RecursionError:
        # Some interpreters' JSON decoders (e.g. Python 3.9) hit the recursion limit before depth 8 is checked.
        raise Fail("unavailable", "invalid-input", field="stdin", cause="too-deep", limit=MAX_DEPTH) from None
    if not isinstance(parsed, dict):
        raise Fail("unavailable", "invalid-input", field="stdin", expected="object", cause="not-object")
    _check_bounds(parsed, 1)
    return parsed


def _check_bounds(value, depth):
    if depth > MAX_DEPTH:
        raise Fail("unavailable", "invalid-input", cause="too-deep", limit=MAX_DEPTH)
    if isinstance(value, float) and not math.isfinite(value):
        raise Fail("unavailable", "invalid-input", cause="nonfinite")
    if isinstance(value, list):
        if len(value) > MAX_ARRAY:
            raise Fail("unavailable", "invalid-input", cause="array-too-large",
                       actual=len(value), limit=MAX_ARRAY)
        for item in value:
            _check_bounds(item, depth + 1)
    elif isinstance(value, dict):
        for item in value.values():
            _check_bounds(item, depth + 1)


# --- request validation: exact key sets, no free text anywhere ---

def _bad(field, expected="valid", cause="invalid-value"):
    return Fail("unavailable", "invalid-input", field=field, expected=expected, cause=cause)


def _keys(obj, required, optional, where):
    keys = set(obj)
    if not set(required) <= keys:
        raise _bad(where, "keys:" + ",".join(required), "missing-key")
    if keys - set(required) - set(optional):
        raise _bad(where, "no unknown keys", "unknown-key")


def _enum(obj, field, values):
    if obj.get(field) not in values:
        raise _bad(field, "|".join(values))


def _uuid(value, field):
    if not (isinstance(value, str) and UUID_RE.fullmatch(value)):
        raise _bad(field, "uuid")


def _nullable_uuid(obj, field):
    if obj[field] is not None:
        _uuid(obj[field], field)


def _session(value, field):
    if not (isinstance(value, str) and SESSION_RE.fullmatch(value)):
        raise _bad(field, "extend-uuid")


def _hash_or_null(value, field):
    if value is not None and not (isinstance(value, str) and HASH_RE.fullmatch(value)):
        raise _bad(field, "hex40-or-hex64-or-null")


def _context(value, full):
    if not isinstance(value, dict):
        raise _bad("context", "object")
    if full:
        _keys(value, ("candidate_head", "candidate_tree", "candidate_base", "binding",
                      "skill_sha256", "parent_session_id"), (), "context")
        if value["parent_session_id"] is not None:
            _session(value["parent_session_id"], "context.parent_session_id")
        skill = value["skill_sha256"]
        if skill is not None and not (isinstance(skill, str) and SHA256_RE.fullmatch(skill)):
            raise _bad("context.skill_sha256", "hex64-or-null")
    else:
        _keys(value, (), ("candidate_head", "candidate_tree", "candidate_base", "binding"), "context")
        if not value:
            raise _bad("context", "at least one candidate field")
    for field in ("candidate_head", "candidate_tree", "candidate_base"):
        if field in value:
            _hash_or_null(value[field], "context." + field)
    if "binding" in value:
        _enum(value, "binding", ("clean", "dirty", "unknown"))


def _model_context(value):
    if not isinstance(value, dict):
        raise _bad("model_context", "object")
    _keys(value, ("requested_model", "requested_effort", "reported_model", "reported_effort",
                  "requested_source", "reported_source", "unknown_reason"), (), "model_context")
    for field in ("requested_model", "requested_effort", "reported_model", "reported_effort"):
        item = value[field]
        if item is not None and not (isinstance(item, str) and SAFE_ID_RE.fullmatch(item)):
            raise _bad("model_context." + field, "bounded-identifier-or-null")
    _enum(value, "requested_source", ("launcher-config", "tool-result", "unavailable"))
    _enum(value, "reported_source", ("tool-result", "unavailable"))  # configuration is requested, never observed
    for side in ("requested", "reported"):
        if value[side + "_source"] == "unavailable" and (value[side + "_model"] is not None
                                                         or value[side + "_effort"] is not None):
            raise _bad("model_context." + side + "_source", "null-values-when-unavailable")
    if value["unknown_reason"] not in (None, "not-reported", "unsupported", "ambiguous", "capture-missing"):
        raise _bad("model_context.unknown_reason")
    if any(value[f] is None for f in ("requested_model", "reported_model", "requested_effort", "reported_effort")) \
            and value["unknown_reason"] is None:
        raise _bad("model_context.unknown_reason", "required-when-a-value-is-null")


def _finding(value, version=1):
    if not isinstance(value, dict):
        raise _bad("findings[]", "object")
    # v1 keeps its exact key set: found_by / attribution_reason on a v1 finding is an unknown key.
    attribution = ("found_by", "attribution_reason") if version >= 2 else ()
    identity = ("finding_key", "finding_class") if version >= 4 else ()
    _keys(value, ("finding_id", "severity_source", "severity_rubric", "adjudication",
                  "resolution", "duplicate_of") + attribution + identity, (), "findings[]")
    if not (isinstance(value["finding_id"], str) and SAFE_ID_RE.fullmatch(value["finding_id"])):
        raise _bad("findings[].finding_id", "bounded-identifier")
    _enum(value, "severity_source", SEVERITIES)
    _enum(value, "severity_rubric", RUBRICS)
    _enum(value, "adjudication", ADJUDICATIONS)
    _enum(value, "resolution", RESOLUTIONS)
    if value["duplicate_of"] is not None and not (
            isinstance(value["duplicate_of"], str) and SAFE_ID_RE.fullmatch(value["duplicate_of"])):
        raise _bad("findings[].duplicate_of", "bounded-identifier-or-null")
    if value["adjudication"] in ("rejected", "duplicate") and value["resolution"] != "unknown":
        raise _bad("findings[].resolution", "unknown-for-rejected-or-duplicate")
    if value["adjudication"] == "duplicate" and value["duplicate_of"] is None:
        raise _bad("findings[].duplicate_of", "required-for-duplicate")
    if value["duplicate_of"] == value["finding_id"]:
        raise _bad("findings[].duplicate_of", "another-finding")
    if version >= 2:
        _attribution(value)
    if version >= 4:
        _finding_identity(value)


def _finding_identity(value):
    key, finding_class = value["finding_key"], value["finding_class"]
    if key is not None and not (isinstance(key, str) and FINDING_KEY_RE.fullmatch(key)):
        raise _bad("findings[].finding_key", "fk1-lowercase-hex16-or-null")
    if finding_class is not None and finding_class not in FINDING_CLASSES:
        raise _bad("findings[].finding_class", "|".join(FINDING_CLASSES) + "|null")
    if key is not None and finding_class is None:
        raise _bad("findings[].finding_class", "required-when-finding-key-set")


def _delegate(value, attempt_outcome):
    """v3: the provider a delegated part ran through. credited <=> completed <=> no fallback reason."""
    if not isinstance(value, dict):
        raise _bad("delegate", "object")
    _keys(value, ("provider", "model", "outcome", "fallback_reason", "replay") + DELEGATE_COUNTS, (), "delegate")
    if not (isinstance(value["provider"], str) and DELEGATE_LABEL_RE.fullmatch(value["provider"])):
        raise _bad("delegate.provider", "provider-label")
    if not (isinstance(value["model"], str) and SAFE_ID_RE.fullmatch(value["model"])):
        raise _bad("delegate.model", "bounded-identifier")
    _enum(value, "outcome", DELEGATE_OUTCOMES)
    if value["fallback_reason"] is not None and value["fallback_reason"] not in FALLBACK_REASONS:
        raise _bad("delegate.fallback_reason", "|".join(FALLBACK_REASONS) + "|null")
    if type(value["replay"]) is not bool:
        raise _bad("delegate.replay", "boolean")
    for field in DELEGATE_COUNTS:
        count = value[field]
        if count is not None and not (type(count) is int and 0 <= count < (1 << 53)):
            raise _bad("delegate." + field, "non-negative-integer-or-null")
    if value["outcome"] == "credited":
        if attempt_outcome != "completed":
            raise _bad("delegate.outcome", "credited-needs-a-completed-attempt")
        if value["fallback_reason"] is not None:
            raise _bad("delegate.fallback_reason", "null-when-credited")
    else:
        if attempt_outcome != "failed":
            raise _bad("delegate.outcome", "fell-back-needs-a-failed-attempt")
        if value["fallback_reason"] is None:
            raise _bad("delegate.fallback_reason", "required-when-fell-back")


def _attribution(value):
    """v2: found_by lists the parts that reported the finding; empty needs a reason, never a guess."""
    parts = value["found_by"]
    if not isinstance(parts, list) or len(parts) > MAX_FOUND_BY:
        raise _bad("findings[].found_by", "array-of-at-most-%d-parts" % MAX_FOUND_BY)
    for part in parts:
        # Red Team has one spelling: red-team, never specialist:red-team.
        if not (isinstance(part, str) and PART_RE.fullmatch(part)) or part == "specialist:red-team":
            raise _bad("findings[].found_by[]", "part-label")
    if len(set(parts)) != len(parts):
        raise _bad("findings[].found_by", "unique-parts")
    reason = value["attribution_reason"]
    if parts:
        if reason is not None:
            raise _bad("findings[].attribution_reason", "null-when-attributed")
    elif reason not in ATTRIBUTION_REASONS:
        raise _bad("findings[].attribution_reason", "|".join(ATTRIBUTION_REASONS))


def validate_request(op, req):
    if type(req.get("v")) is not int:
        raise _bad("v", "integer-1|2|3|4" if op == "pass" else "integer-1")
    if req["v"] not in (PASS_VERSIONS if op == "pass" else (V,)):
        actual = req["v"] if -(1 << 31) <= req["v"] < (1 << 31) else None  # never echo an unbounded value
        raise Fail("unavailable", "unsupported-version", field="v",
                   expected="1|2|3|4" if op == "pass" else "1", actual=actual)
    _enum(req, "stage", STAGES)
    _session(req.get("session_id"), "session_id")
    _uuid(req.get("event_id"), "event_id")
    base = ("v", "stage", "session_id", "event_id")
    if op == "begin":
        _keys(req, base + ("step_id", "parent_step_id", "kind"), ("phase", "wait_category", "context"), "begin")
        _uuid(req["step_id"], "step_id")
        _nullable_uuid(req, "parent_step_id")
        _enum(req, "kind", ("run", "phase", "voice", "wait", "fix"))
        if req["kind"] == "run":
            if req.get("phase") != "run" or "wait_category" in req or req["parent_step_id"] is not None:
                raise _bad("begin", "run kind needs phase=run, null parent, no wait_category")
            if "context" not in req:
                raise _bad("context", "required-for-run")
            _context(req["context"], full=True)
        elif req["kind"] == "wait":
            _enum(req, "wait_category", WAIT_CATEGORIES)
            if "phase" in req:
                _enum(req, "phase", PHASES)
            if "context" in req:
                _context(req["context"], full=False)
        else:
            _enum(req, "phase", PHASES)
            if "wait_category" in req:
                raise _bad("wait_category", "wait-kind-only")
            if "context" in req:
                _context(req["context"], full=False)
    elif op == "end":
        _keys(req, base + ("step_id", "outcome"), ("context",), "end")
        _uuid(req["step_id"], "step_id")
        _enum(req, "outcome", ("completed", "failed", "paused", "cancelled"))
        if "context" in req:
            _context(req["context"], full=False)
    elif op == "decision":
        _keys(req, base + ("step_id", "phase", "decision", "reason"), ("context",), "decision")
        _uuid(req["step_id"], "step_id")
        _enum(req, "phase", PHASES)
        _enum(req, "decision", DECISIONS)
        _enum(req, "reason", DECISION_REASONS)
        if "context" in req:
            _context(req["context"], full=False)
    elif op == "pass":
        _validate_pass(base, req)
    elif op == "correction":
        _validate_correction(base, req)
    elif op == "usage":
        _validate_usage(base, req)
    elif op == "finding-cycles":
        _validate_finding_cycles(base, req)
    else:
        raise _bad("operation", "|".join(OPS))
    return req


def _validate_pass(base, req):
    state = req.get("state")
    if state not in ("started", "attempt", "voice-complete", "completed"):
        raise _bad("state", "started|attempt|voice-complete|completed")
    common = base + ("pass_id", "scope", "state")
    if state == "started":
        _keys(req, common + ("required_voice_ids",), ("context",), "pass.started")
        voices = req["required_voice_ids"]
        if not isinstance(voices, list) or not voices or not all(isinstance(v, str) for v in voices) \
                or len(set(voices)) != len(voices):
            raise _bad("required_voice_ids", "nonempty-unique-array")
        for voice in voices:
            if not (isinstance(voice, str) and VOICE_RE.fullmatch(voice)):
                raise _bad("required_voice_ids[]", "voice-id")
    elif state == "attempt":
        _keys(req, common + ("voice_id", "attempt_id", "predecessor_attempt_id", "attempt_outcome"),
              ("findings", "model_context", "context") + (("delegate",) if req["v"] >= 3 else ()), "pass.attempt")
        if not (isinstance(req["voice_id"], str) and VOICE_RE.fullmatch(req["voice_id"])):
            raise _bad("voice_id", "voice-id")
        _uuid(req["attempt_id"], "attempt_id")
        _nullable_uuid(req, "predecessor_attempt_id")
        _enum(req, "attempt_outcome", ("completed", "failed", "partial"))
        if req["attempt_outcome"] == "completed":
            if not isinstance(req.get("findings"), list):
                raise _bad("findings", "array-required-for-completed-attempt (empty means zero)")
            for finding in req["findings"]:
                _finding(finding, req["v"])
            ids = [finding["finding_id"] for finding in req["findings"]]
            if len(set(ids)) != len(ids):
                raise _bad("findings[].finding_id", "unique-within-attempt")
        elif "findings" in req:
            raise _bad("findings", "completed-attempts-only")
        if "model_context" in req:
            _model_context(req["model_context"])
        if "delegate" in req:
            _delegate(req["delegate"], req["attempt_outcome"])
    elif state == "voice-complete":
        _keys(req, common + ("voice_id", "voice_status"), ("selected_attempt_id", "na_reason", "context"),
              "pass.voice-complete")
        if not (isinstance(req["voice_id"], str) and VOICE_RE.fullmatch(req["voice_id"])):
            raise _bad("voice_id", "voice-id")
        _enum(req, "voice_status", ("completed", "not-applicable"))
        if req["voice_status"] == "completed":
            _uuid(req.get("selected_attempt_id"), "selected_attempt_id")
            if "na_reason" in req:
                raise _bad("na_reason", "not-applicable-only")
        else:
            _enum(req, "na_reason", ("not-applicable", "user-deferred"))
            if "selected_attempt_id" in req:
                raise _bad("selected_attempt_id", "completed-only")
    else:
        _keys(req, common, ("context",), "pass.completed")
    _uuid(req["pass_id"], "pass_id")
    _enum(req, "scope", ("local", "greptile"))
    if "context" in req:
        _context(req["context"], full=False)


def _validate_finding_cycles(base, req):
    _keys(req, base + ("cycles",), (), "finding-cycles")
    cycles = req["cycles"]
    if not isinstance(cycles, list) or not 1 <= len(cycles) <= MAX_FINDING_CYCLES:
        raise _bad("cycles", "array-of-1-to-%d-cycles" % MAX_FINDING_CYCLES)
    counts = ("new", "carried", "repeated_premise", "repeated_premise_pairs", "unkeyed")
    for cycle in cycles:
        if not isinstance(cycle, dict):
            raise _bad("cycles[]", "object")
        _keys(cycle, ("run", "cycle", "coverage", "observed", "prior") + counts, (), "cycles[]")
        run, number = cycle["run"], cycle["cycle"]
        if type(run) is not int or not 1 <= run < (1 << 31):
            raise _bad("cycles[].run", "positive-int32")
        if number != "greptile" and (type(number) is not int or not 1 <= number < (1 << 31)):
            raise _bad("cycles[].cycle", "positive-int32-or-greptile")
        for field in counts:
            value = cycle[field]
            if type(value) is not int or not 0 <= value < (1 << 31):
                raise _bad("cycles[]." + field, "non-negative-int32")
        _enum(cycle, "coverage", FINDING_CYCLE_COVERAGES)
        _enum(cycle, "observed", FINDING_CYCLE_OBSERVED)
        _enum(cycle, "prior", FINDING_CYCLE_PRIORS)
        repeated, pairs = cycle["repeated_premise"], cycle["repeated_premise_pairs"]
        if repeated > cycle["new"]:
            raise _bad("cycles[].repeated_premise", "at-most-new")
        if pairs > repeated or (pairs == 0) != (repeated == 0):
            raise _bad("cycles[].repeated_premise_pairs", "at-most-repeated-premise-and-zero-only-together")


def _validate_correction(base, req):
    allowed = ("supersedes_event_id", "pass_id", "voice_id", "attempt_id", "finding_id", "step_id",
               "parent_step_id", "fix_step_id", "selected_attempt_id", "adjudication", "resolution")
    _keys(req, base + ("correction_kind",), allowed, "correction")
    _enum(req, "correction_kind", ("retry", "fallback", "parent", "finding", "fix-cycle"))
    for field in ("supersedes_event_id", "pass_id", "attempt_id", "step_id", "parent_step_id",
                  "fix_step_id", "selected_attempt_id"):
        if field in req and req[field] is not None:
            _uuid(req[field], field)
    if "voice_id" in req and req["voice_id"] is not None and not (
            isinstance(req["voice_id"], str) and VOICE_RE.fullmatch(req["voice_id"])):
        raise _bad("voice_id", "voice-id")
    if "finding_id" in req and req["finding_id"] is not None and not (
            isinstance(req["finding_id"], str) and SAFE_ID_RE.fullmatch(req["finding_id"])):
        raise _bad("finding_id", "bounded-identifier")
    if "adjudication" in req and req["adjudication"] is not None:
        _enum(req, "adjudication", tuple(a for a in ADJUDICATIONS if a != "duplicate"))
    if "resolution" in req and req["resolution"] is not None:
        _enum(req, "resolution", RESOLUTIONS)
    kind = req["correction_kind"]
    if kind in ("retry", "fallback") and not req.get("attempt_id"):
        raise _bad("attempt_id", "required-for-retry-or-fallback")
    if kind == "parent" and not (req.get("step_id") and req.get("parent_step_id")):
        raise _bad("correction", "parent needs step_id and parent_step_id")
    if kind == "finding" and not (req.get("finding_id") and (req.get("adjudication") or req.get("resolution"))):
        raise _bad("correction", "finding needs finding_id and adjudication or resolution")
    if kind == "fix-cycle" and not req.get("fix_step_id"):
        raise _bad("fix_step_id", "required-for-fix-cycle")


def _validate_usage_link(link, where):
    if link is None:
        return
    if not isinstance(link, dict):
        raise _bad(where, "object-or-null")
    _keys(link, ("pass_id", "attempt_id", "voice_id", "pass", "attempt"), (), where)
    for field in ("pass_id", "attempt_id"):
        if link[field] is not None:
            _uuid(link[field], where + "." + field)
    if link["voice_id"] is not None and not (
            isinstance(link["voice_id"], str) and SAFE_ID_RE.fullmatch(link["voice_id"])):
        raise _bad(where + ".voice_id", "bounded-identifier-or-null")
    for field in ("pass", "attempt"):
        val = link[field]
        if val is not None and not (type(val) is int and 1 <= val < (1 << 31)):
            raise _bad(where + "." + field, "positive-integer-or-null")


def _validate_usage(base, req):
    _keys(req, base + ("status", "reasons", "harness", "window", "observed_through_ms",
                       "sources", "buckets", "windows"), ("cli_reported",), "usage")
    _enum(req, "status", USAGE_STATUSES)
    _enum(req, "harness", USAGE_HARNESSES)
    reasons = req["reasons"]
    if not isinstance(reasons, list) or len(reasons) > len(USAGE_REASONS) or len(set(reasons)) != len(reasons):
        raise _bad("reasons", "unique-controlled-reasons")
    for r in reasons:
        if r not in USAGE_REASONS:
            raise _bad("reasons[]", "|".join(USAGE_REASONS))
    window = req["window"]
    if not isinstance(window, dict):
        raise _bad("window", "object")
    _keys(window, ("begin_ms", "end_ms"), (), "window")
    for f in ("begin_ms", "end_ms"):
        if type(window[f]) is not int or not (0 <= window[f] < (1 << 53)):
            raise _bad("window." + f, "non-negative-integer")
    if window["end_ms"] < window["begin_ms"]:
        raise _bad("window.end_ms", "end_ms>=begin_ms")
    if type(req["observed_through_ms"]) is not int or not (0 <= req["observed_through_ms"] < (1 << 53)):
        raise _bad("observed_through_ms", "non-negative-integer")
    sources = req["sources"]
    if not isinstance(sources, list) or len(sources) > MAX_USAGE_SOURCES:
        raise _bad("sources", "array-of-at-most-%d" % MAX_USAGE_SOURCES)
    for src in sources:
        if not isinstance(src, dict):
            raise _bad("sources[]", "object")
        _keys(src, ("ref", "agent", "relation", "evidence", "parent_ref", "link", "link_evidence",
                    "models", "first_ms", "last_ms", "complete", "reasons"), (), "sources[]")
        if not (isinstance(src["ref"], str) and SHA256_RE.fullmatch(src["ref"])):
            raise _bad("sources[].ref", "hex64")
        _enum(src, "agent", USAGE_HARNESSES)
        _enum(src, "relation", USAGE_RELATIONS)
        _enum(src, "evidence", USAGE_EVIDENCE)
        if src["parent_ref"] is not None and not (
                isinstance(src["parent_ref"], str) and SHA256_RE.fullmatch(src["parent_ref"])):
            raise _bad("sources[].parent_ref", "hex64-or-null")
        _validate_usage_link(src["link"], "sources[].link")
        if src["link"] is None:
            if src["link_evidence"] is not None:
                raise _bad("sources[].link_evidence", "null-when-unlinked")
        elif src["link_evidence"] not in USAGE_LINK_EVIDENCE:
            raise _bad("sources[].link_evidence", "|".join(USAGE_LINK_EVIDENCE))
        models = src["models"]
        if not isinstance(models, list) or len(models) > MAX_USAGE_MODELS or len(set(models)) != len(models):
            raise _bad("sources[].models", "unique-models")
        for m in models:
            if not (isinstance(m, str) and SAFE_ID_RE.fullmatch(m)):
                raise _bad("sources[].models[]", "bounded-identifier")
        for tf in ("first_ms", "last_ms"):
            if src[tf] is not None and not (type(src[tf]) is int and 0 <= src[tf] < (1 << 53)):
                raise _bad("sources[]." + tf, "non-negative-integer-or-null")
        if type(src["complete"]) is not bool:
            raise _bad("sources[].complete", "boolean")
        sreasons = src["reasons"]
        if not isinstance(sreasons, list) or len(set(sreasons)) != len(sreasons):
            raise _bad("sources[].reasons", "unique-controlled-reasons")
        for r in sreasons:
            if r not in USAGE_REASONS:
                raise _bad("sources[].reasons[]", "|".join(USAGE_REASONS))
    buckets = req["buckets"]
    if not isinstance(buckets, list) or len(buckets) > MAX_USAGE_BUCKETS:
        raise _bad("buckets", "array-of-at-most-%d" % MAX_USAGE_BUCKETS)
    for b in buckets:
        if not isinstance(b, dict):
            raise _bad("buckets[]", "object")
        _keys(b, ("source", "model", "step_id", "placement", "input", "cache_read", "cache_write",
                  "output", "reasoning", "null_reasons", "responses"), (), "buckets[]")
        if type(b["source"]) is not int or not (0 <= b["source"] < len(sources)):
            raise _bad("buckets[].source", "valid-source-index")
        if b["model"] is not None and not (isinstance(b["model"], str) and SAFE_ID_RE.fullmatch(b["model"])):
            raise _bad("buckets[].model", "bounded-identifier-or-null")
        _enum(b, "placement", USAGE_PLACEMENTS)
        if b["placement"] == "step":
            _uuid(b["step_id"], "buckets[].step_id")
        elif b["step_id"] is not None:
            raise _bad("buckets[].step_id", "null-when-not-step-placement")
        for cls_key in USAGE_CLASSES:
            cval = b[cls_key]
            if cval is not None and not (type(cval) is int and 0 <= cval < (1 << 53)):
                raise _bad("buckets[]." + cls_key, "non-negative-integer-or-null")
        nreasons = b["null_reasons"]
        if not isinstance(nreasons, list) or len(set(nreasons)) != len(nreasons):
            raise _bad("buckets[].null_reasons", "unique-controlled-reasons")
        for r in nreasons:
            if r not in USAGE_REASONS:
                raise _bad("buckets[].null_reasons[]", "|".join(USAGE_REASONS))
        if any(b[k] is None for k in USAGE_CLASSES) and not nreasons:
            raise _bad("buckets[].null_reasons", "required-when-a-class-is-null")
        if type(b["responses"]) is not int or not (1 <= b["responses"] < (1 << 53)):
            raise _bad("buckets[].responses", "positive-integer")
    windows = req["windows"]
    if not isinstance(windows, list) or len(windows) > MAX_USAGE_WINDOWS:
        raise _bad("windows", "array-of-at-most-%d" % MAX_USAGE_WINDOWS)
    for w in windows:
        if not isinstance(w, dict):
            raise _bad("windows[]", "object")
        _keys(w, ("slot", "limit_id", "window_minutes", "used_percent", "resets_at",
                  "ts_ms", "reset_crossed", "attributable"), (), "windows[]")
        _enum(w, "slot", USAGE_SLOTS)
        if w["limit_id"] is not None and not (
                isinstance(w["limit_id"], str) and SAFE_ID_RE.fullmatch(w["limit_id"])):
            raise _bad("windows[].limit_id", "bounded-identifier-or-null")
        if w["window_minutes"] is not None and not (type(w["window_minutes"]) is int and 1 <= w["window_minutes"] < (1 << 31)):
            raise _bad("windows[].window_minutes", "positive-integer-or-null")
        up = w["used_percent"]
        if up is not None and not (type(up) in (int, float) and math.isfinite(up) and 0 <= up <= 1000):
            raise _bad("windows[].used_percent", "percentage-or-null")
        if w["resets_at"] is not None and not (type(w["resets_at"]) is int and 0 <= w["resets_at"] < (1 << 53)):
            raise _bad("windows[].resets_at", "non-negative-integer-or-null")
        if type(w["ts_ms"]) is not int or not (0 <= w["ts_ms"] < (1 << 53)):
            raise _bad("windows[].ts_ms", "non-negative-integer")
        if type(w["reset_crossed"]) is not bool:
            raise _bad("windows[].reset_crossed", "boolean")
        if w["attributable"] is not False:
            raise _bad("windows[].attributable", "false")
    if "cli_reported" in req:
        cli = req["cli_reported"]
        if not isinstance(cli, list) or len(cli) > MAX_USAGE_SOURCES:
            raise _bad("cli_reported", "array-of-at-most-%d" % MAX_USAGE_SOURCES)
        for item in cli:
            if not isinstance(item, dict):
                raise _bad("cli_reported[]", "object")
            _keys(item, ("voice_id", "link", "input_tokens", "output_tokens",
                         "cache_read_input_tokens", "cache_creation_input_tokens"), (), "cli_reported[]")
            if item["voice_id"] is not None and not (
                    isinstance(item["voice_id"], str) and SAFE_ID_RE.fullmatch(item["voice_id"])):
                raise _bad("cli_reported[].voice_id", "bounded-identifier-or-null")
            _validate_usage_link(item["link"], "cli_reported[].link")
            for cf in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
                cval = item[cf]
                if cval is not None and not (type(cval) is int and 0 <= cval < (1 << 53)):
                    raise _bad("cli_reported[]." + cf, "non-negative-integer-or-null")


def request_digest(op, req):
    canonical = json.dumps({"op": op, "request": req}, ensure_ascii=True, sort_keys=True,
                           separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


# --- storage: private no-follow files, per-run nonblocking lock, checked appends ---

def run_paths(session_id):
    digest = hashlib.sha256(session_id.encode()).hexdigest()
    root = state_root()
    metrics_dir = root / "analytics" / "workflow-metrics"
    return {
        "root": root, "analytics": root / "analytics", "metrics_dir": metrics_dir,
        "ledger": metrics_dir / (digest + ".jsonl"),
        "lock_dir": root / "workflow-metrics-locks",
        "lock": root / "workflow-metrics-locks" / (digest + ".lock"),
    }


def _dir_ok(path):
    """True absent-or-real-dir; False for symlink/file/other. No following, no repair."""
    try:
        info = os.lstat(path)
    except FileNotFoundError:
        return True
    except OSError:
        return False
    return stat.S_ISDIR(info.st_mode)


def _ensure_dirs(paths):
    # The state root and analytics/ predate this companion and may be user-managed
    # (even symlinked) exactly as the legacy sinks allow; only the two directories
    # this feature introduces must not be stand-ins.
    for directory in (paths["metrics_dir"], paths["lock_dir"]):
        if not _dir_ok(directory):
            raise Fail("unavailable", "unsafe-path", cause="unsafe-directory")
    try:
        paths["metrics_dir"].mkdir(parents=True, exist_ok=True, mode=0o700)
        paths["lock_dir"].mkdir(parents=True, exist_ok=True, mode=0o700)
    except PermissionError:
        raise Fail("unavailable", "io-error", cause="permission") from None
    except OSError:
        raise Fail("unavailable", "io-error", cause="mkdir") from None
    for directory in (paths["metrics_dir"], paths["lock_dir"]):
        if not _dir_ok(directory):
            raise Fail("unavailable", "unsafe-path", cause="unsafe-directory")


def _acquire_lock(paths):
    try:
        fd = os.open(paths["lock"], os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    except PermissionError:
        raise Fail("unavailable", "io-error", cause="permission") from None
    except OSError:
        raise Fail("unavailable", "unsafe-path", cause="unsafe-lock") from None
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise Fail("unavailable", "unsafe-path", cause="unsafe-lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        os.close(fd)
        raise Fail("unavailable", "lock-busy", cause="contention") from None
    except Fail:
        os.close(fd)
        raise
    except OSError:
        os.close(fd)
        raise Fail("unavailable", "io-error", cause="lock") from None
    return fd


def _open_ledger_read(paths):
    try:
        fd = os.open(paths["ledger"], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return None
    except PermissionError:
        raise Fail("unavailable", "io-error", cause="permission") from None
    except OSError:
        raise Fail("unavailable", "unsafe-path", cause="unsafe-ledger") from None
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        os.close(fd)
        raise Fail("unavailable", "unsafe-path", cause="unsafe-ledger")
    return fd


def _read_snapshot(fd):
    chunks, total = [], 0
    while True:
        chunk = os.read(fd, min(65536, MAX_BYTES + 1 - total))
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
        if total > MAX_BYTES:
            break
    return b"".join(chunks), total > MAX_BYTES


def parse_ledger(data, overflow=False):
    """(records, malformed, partial_tail). Exact duplicate lines stay; the reducer dedupes."""
    records, malformed = [], 0
    partial_tail = overflow
    if data and not data.endswith(b"\n"):
        partial_tail = True
        data = data[: data.rfind(b"\n") + 1]
    for line in data.split(b"\n"):
        if not line:
            continue
        try:
            record = json.loads(line.decode("utf-8"), object_pairs_hook=_no_dupes, parse_constant=_const)
            _validate_record(record)
        except (ValueError, UnicodeDecodeError, Fail, RecursionError, TypeError, AttributeError, KeyError):
            # Any structurally wrong stored line is malformed, never an unreadable run.
            malformed += 1
            continue
        records.append(record)
    return records, malformed, partial_tail


def _validate_record(record):
    if not isinstance(record, dict):
        raise ValueError("record")
    _keys(record, ("v", "op", "event_id", "request_digest", "captured_at_ms", "producer_version", "request"),
          (), "record")
    if record["op"] not in RECORD_OPS:
        raise ValueError("op")
    expected_v = RECORD_VERSIONS.get(record["op"], V)
    if type(record["v"]) is not int or record["v"] != expected_v:
        raise ValueError("version")
    _uuid(record["event_id"], "event_id")
    if not (isinstance(record["request_digest"], str) and SHA256_RE.fullmatch(record["request_digest"])):
        raise ValueError("digest")
    if type(record["captured_at_ms"]) is not int or record["captured_at_ms"] < 0:
        raise ValueError("captured_at_ms")
    version = record["producer_version"]
    if version is not None and not (isinstance(version, str) and RELEASE_RE.fullmatch(version)):
        raise ValueError("producer_version")
    if not isinstance(record["request"], dict):
        raise ValueError("request")
    validate_request(record["op"], record["request"])
    if record["request"]["event_id"] != record["event_id"]:
        raise ValueError("event-id-mismatch")
    if request_digest(record["op"], record["request"]) != record["request_digest"]:
        raise ValueError("digest-mismatch")


def _fsync_dir(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def _confirm(paths, file_fd):
    """File fsync plus the directory entries that make the file reachable. Any failure: unconfirmed."""
    os.fsync(file_fd)
    _fsync_dir(paths["metrics_dir"])
    _fsync_dir(paths["analytics"])
    _fsync_dir(paths["root"])


_clean_git_env = None


def _load_clean_git_env():
    global _clean_git_env
    if _clean_git_env is None:
        import importlib.util
        target = Path(__file__).resolve().parent / "telemetry.py"
        spec = importlib.util.spec_from_file_location("telemetry", target)
        if spec is None or spec.loader is None:
            raise OSError("telemetry helper unavailable")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        _clean_git_env = module.clean_git_env
    return _clean_git_env


def _git_root():
    try:
        result = subprocess.run(["git", "rev-parse", "--show-toplevel"], stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, timeout=GIT_DEADLINE_S, env=_load_clean_git_env()())
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0 or not result.stdout or len(result.stdout) > 16384:
        return None
    return os.fsdecode(result.stdout).removesuffix("\n") or None


def bind_initial(req):
    """Exact saved-handoff lookup for the first begin(kind=run). Raises Fail when unbound."""
    root = _git_root()
    if root is None:
        raise Fail("unavailable", "ambiguous-binding", cause="git-root-unavailable")
    skill = "extend:" + req["stage"]
    key = hashlib.sha256(json.dumps([root, skill]).encode()).hexdigest()
    sid = req["session_id"]
    store = state_root() / "telemetry" / key
    candidates = [store / (hashlib.sha256(sid.encode()).hexdigest() + ".json"),
                  state_root() / "telemetry" / (key + ".json")]
    saw_file = False
    for path in candidates:
        try:
            state = json.loads(_read_capped(path, 1 << 20).decode("utf-8"))
        except FileNotFoundError:
            continue
        except (OSError, ValueError, UnicodeDecodeError):
            saw_file = True
            continue
        saw_file = True
        if isinstance(state, dict) and state.get("session_id") == sid:
            if state.get("skill") == skill and state.get("root") == root:
                return
            raise Fail("unavailable", "identity-mismatch", cause="handoff-fields")
    if saw_file:
        raise Fail("unavailable", "ambiguous-binding", cause="handoff-unreadable")
    raise Fail("unavailable", "identity-missing", cause="no-handoff")


def mutate(op, req, binder=bind_initial, bound_event_ids=None):
    """Append one validated event, or replay/conflict an existing one. Returns (status, data)."""
    paths = run_paths(req["session_id"])
    digest = request_digest(op, req)
    initial = op == "begin" and req.get("kind") == "run"
    ledger_exists = os.path.lexists(paths["ledger"])
    if not ledger_exists:
        if initial:
            binder(req)  # before any directory or file creation
        else:
            raise Fail("unavailable", "capture-missing", cause="no-bound-run")
    _ensure_dirs(paths)
    lock_fd = _acquire_lock(paths)
    read_fd = None
    try:
        read_fd = _open_ledger_read(paths)
        data, overflow = (b"", False)
        if read_fd is not None:
            data, overflow = _read_snapshot(read_fd)
        records, malformed, partial_tail = parse_ledger(data, overflow)
        for record in records:
            if record["event_id"] == req["event_id"]:
                if record["request_digest"] != digest:
                    raise Fail("conflict", "event-conflict", cause="digest-differs")
                # Re-confirm the very file the record was read from: a replay acknowledgment
                # needs the same file fsync plus directory chain as a fresh append.
                try:
                    _confirm(paths, read_fd)
                except OSError:
                    raise Fail("unconfirmed", "io-error", cause="replay-confirm",
                               side_effects="unknown") from None
                return "replayed", {"captured_at_ms": record["captured_at_ms"],
                                     "request_digest": digest, "op": op}
        if partial_tail:
            raise Fail("partial", "partial-tail", side_effects="partial")
        if malformed or overflow:
            raise Fail("partial", "malformed-record", actual=malformed, side_effects="partial")
        bound = next((r for r in records
                      if r["op"] == "begin" and r["request"].get("kind") == "run"), None)
        if bound is not None and bound["request"]["stage"] != req["stage"]:
            raise Fail("unavailable", "identity-mismatch", cause="stage-differs-from-bound-run")
        if bound is not None and initial:
            # Derive may attach to an existing run boundary, but must not mix
            # its projection with another producer's pass/terminal records.
            if bound_event_ids is None or any(
                r["op"] in ("pass", "correction", "end") and r["event_id"] not in bound_event_ids
                for r in records
            ):
                raise Fail("conflict", "event-conflict", cause="run-already-bound")
            try:
                _confirm(paths, read_fd)
            except OSError:
                raise Fail("unconfirmed", "io-error", cause="replay-confirm", side_effects="unknown") from None
            return "replayed", {"captured_at_ms": bound["captured_at_ms"],
                                "request_digest": bound["request_digest"], "op": op,
                                "bound_step_id": bound["request"]["step_id"]}
        if ledger_exists and initial and bound is None:
            binder(req)  # file existed without a bound run (e.g. empty): still bind exactly
        if not initial and bound is None:
            raise Fail("unavailable", "capture-missing", cause="no-bound-run")
        captured = _now_ms()
        rec_v = RECORD_VERSIONS.get(op, V)
        record = {"v": rec_v, "op": op, "event_id": req["event_id"], "request_digest": digest,
                  "captured_at_ms": captured, "producer_version": producer_version(), "request": req}
        line = (json.dumps(record, ensure_ascii=True, separators=(",", ":")) + "\n").encode()
        if len(records) >= MAX_RECORDS or len(data) + len(line) > MAX_BYTES:
            raise Fail("unavailable", "capacity", actual=len(records), limit=MAX_RECORDS)
        try:
            fd = os.open(paths["ledger"], os.O_APPEND | os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW
                         | os.O_NONBLOCK, 0o600)
        except PermissionError:
            raise Fail("unavailable", "io-error", cause="permission") from None
        except OSError:
            raise Fail("unavailable", "unsafe-path", cause="unsafe-ledger") from None
        try:
            info = os.fstat(fd)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                raise Fail("unavailable", "unsafe-path", cause="unsafe-ledger")
            written = os.write(fd, line)
            if written != len(line):
                raise Fail("unconfirmed", "io-error", cause="short-write", actual=written,
                           limit=len(line), side_effects="partial")
            try:
                _confirm(paths, fd)
            except OSError:
                raise Fail("unconfirmed", "io-error", cause="confirm", side_effects="unknown") from None
        finally:
            os.close(fd)
        return "recorded", {"captured_at_ms": captured, "request_digest": digest, "op": op}
    finally:
        if read_fd is not None:
            os.close(read_fd)
        os.close(lock_fd)


def _load_telemetry_usage():
    import importlib.util
    target = Path(__file__).resolve().parent / "telemetry_usage.py"
    spec = importlib.util.spec_from_file_location("telemetry_usage", target)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _merge_buckets_by_source_model(buckets):
    grouped = {}
    for b in buckets:
        key = (b["source"], b["model"])
        grouped.setdefault(key, []).append(b)
    merged = []
    for (src_idx, model), items in grouped.items():
        out = {"source": src_idx, "model": model, "step_id": None, "placement": "outside-steps"}
        null_reasons = set()
        for cls_key in USAGE_CLASSES:
            vals = [it.get(cls_key) for it in items]
            if any(v is None for v in vals):
                out[cls_key] = None
                null_reasons.add("not-reported")
                for it in items:
                    if it.get(cls_key) is None:
                        null_reasons.update(it.get("null_reasons") or ("not-reported",))
            else:
                out[cls_key] = sum(vals)
        out["null_reasons"] = sorted(null_reasons)
        out["responses"] = sum(it.get("responses", 1) for it in items)
        merged.append(out)
    return merged


def capture_usage(sid, stage, begin_s, end_s, agent, root, home=None):
    """Capture run token usage at finish for a bound workflow-metrics ledger. Never raises."""
    try:
        disabled, _ = metrics_disabled()
        if disabled:
            return None
        if stage not in STAGES or not isinstance(sid, str) or not SESSION_RE.fullmatch(sid):
            return None
        paths = run_paths(sid)
        if not os.path.lexists(paths["ledger"]):
            return None
        read_fd = _open_ledger_read(paths)
        if read_fd is None:
            return None
        try:
            data, overflow = _read_snapshot(read_fd)
        finally:
            os.close(read_fd)
        records, _malformed, _partial_tail = parse_ledger(data, overflow)
        bound = next((r for r in records if r["op"] == "begin" and r["request"].get("kind") == "run"), None)
        if bound is None or bound["request"].get("stage") != stage:
            return None
        run_step_id = bound["request"]["step_id"]
        begins, ends = {}, {}
        for r in records:
            req = r["request"]
            if r["op"] == "begin":
                begins.setdefault(req["step_id"], []).append(r)
            elif r["op"] == "end":
                ends.setdefault(req["step_id"], []).append(r)
        steps = {}
        for step_id, starts in begins.items():
            first_req = starts[0]["request"]
            if first_req.get("kind") == "run":
                continue
            lo_ms = starts[0]["captured_at_ms"]
            finishes = ends.get(step_id, [])
            hi_ms = finishes[0]["captured_at_ms"] if finishes and finishes[0]["captured_at_ms"] >= lo_ms else None
            parent_id = first_req.get("parent_step_id")
            if parent_id == run_step_id:
                parent_id = None
            steps[step_id] = (lo_ms, hi_ms, parent_id)
        begin_ms = int(round(float(begin_s) * 1000)) if begin_s is not None else bound["captured_at_ms"]
        end_ms = int(round(float(end_s) * 1000)) if end_s is not None else _now_ms()
        if end_ms < begin_ms:
            end_ms = begin_ms
        if agent == "claude":
            harness_session = os.environ.get("CLAUDE_CODE_SESSION_ID")
        elif agent == "codex":
            harness_session = os.environ.get("CODEX_THREAD_ID")
        else:
            harness_session = None
        tu = _load_telemetry_usage()
        run_ends = ends.get(run_step_id, [])
        run_end_ms = run_ends[0]["captured_at_ms"] if run_ends else None
        req = tu.collect(agent, harness_session, begin_ms, end_ms, root, stage, sid, steps,
                         home=home, run_end_ms=run_end_ms)
        req["event_id"] = str(uuid.uuid5(uuid.NAMESPACE_URL, "gstack-extend:usage:" + sid))

        def _line_len(candidate_req):
            rec = {"v": 2, "op": "usage", "event_id": candidate_req["event_id"],
                   "request_digest": request_digest("usage", candidate_req),
                   "captured_at_ms": _now_ms(), "producer_version": producer_version(),
                   "request": candidate_req}
            return len((json.dumps(rec, ensure_ascii=True, separators=(",", ":")) + "\n").encode())

        if len(req["buckets"]) > MAX_USAGE_BUCKETS or _line_len(req) > MAX_USAGE_RECORD_BYTES:
            req["buckets"] = _merge_buckets_by_source_model(req["buckets"])
            req["reasons"] = sorted(set(req["reasons"]) | {"too-many-buckets"})
            if req["status"] == "ok":
                req["status"] = "partial"
        if len(req["buckets"]) > MAX_USAGE_BUCKETS or _line_len(req) > MAX_USAGE_RECORD_BYTES:
            req["buckets"] = []
            req["reasons"] = sorted(set(req["reasons"]) | {"capacity"})
            if req["status"] == "ok":
                req["status"] = "partial"
        if _line_len(req) > MAX_USAGE_RECORD_BYTES:
            # Source models/links and provider observations can exceed the cap
            # without any buckets. Keep a compact, explicitly unknown capture.
            req["sources"] = []
            req["windows"] = []
            req["cli_reported"] = []
        if _line_len(req) > MAX_USAGE_RECORD_BYTES:
            return None
        validate_request("usage", req)
        status, _ = mutate("usage", req)
        return status
    except Exception:
        return None


# --- read projection: raw observations in, qualified summaries out ---

def _legacy_pairing(version):
    if not isinstance(version, str) or not RELEASE_RE.fullmatch(version):
        return True
    parts = tuple(int(part) for part in version.split("."))
    return parts + (0,) * (4 - len(parts)) <= LEGACY_PAIRING_MAX


def _union_ms(intervals):
    if not intervals:
        return None
    total, start, end = 0, None, None
    for lo, hi in sorted(intervals):
        if start is None:
            start, end = lo, hi
        elif lo <= end:
            end = max(end, hi)
        else:
            total += end - start
            start, end = lo, hi
    return total + (end - start)


def _candidate(run_context, req, inherited=None):
    """Effective candidate: the entity's inherited candidate (else the run's), then this record's
    explicit override. A record without context inherits; nothing is guessed."""
    if inherited is not None:
        base = dict(zip(CANDIDATE_KEYS, inherited))
    else:
        base = {"candidate_head": None, "candidate_tree": None, "candidate_base": None, "binding": "unknown"}
        if run_context:
            base.update({k: run_context[k] for k in CANDIDATE_KEYS if k in run_context})
    override = req.get("context") or {}
    base.update({k: override[k] for k in CANDIDATE_KEYS if k in override})
    return tuple(base[k] for k in CANDIDATE_KEYS)


def summarize(records, malformed, partial_tail, overflow):
    unknown = set()
    if malformed:
        unknown.add("malformed-record")
    if partial_tail or overflow:
        unknown.add("partial-tail")
    by_event, effective = {}, []
    conflicts = set()
    for record in records:
        prior = by_event.get(record["event_id"])
        if prior is None:
            by_event[record["event_id"]] = record
            effective.append(record)
        elif prior["request_digest"] != record["request_digest"]:
            conflicts.add(record["event_id"])
    if conflicts:
        unknown.add("event-conflict")
        effective = [r for r in effective if r["event_id"] not in conflicts]
        by_event = {r["event_id"]: r for r in effective}
    total_records = len(effective)
    cycle_records = [r for r in effective if r["op"] == "finding-cycles"]
    effective = [r for r in effective if r["op"] not in ("usage", "finding-cycles")]
    by_event = {r["event_id"]: r for r in effective}
    stages = {r["request"]["stage"] for r in effective}
    run_begins = [r for r in effective if r["op"] == "begin" and r["request"].get("kind") == "run"]
    run_context = run_begins[0]["request"]["context"] if len(run_begins) == 1 else None
    if len(run_begins) > 1:
        unknown.add("conflicting-terminal")
    run = None
    if run_context is not None:
        run = {"bound": True,
               "candidate": dict(zip(CANDIDATE_KEYS, _candidate(run_context, {}))),
               "skill_sha256": run_context.get("skill_sha256"),
               "parent_session_id": run_context.get("parent_session_id"),
               "producer_version": run_begins[0]["producer_version"]}
    steps, phases, waits, union_intervals, fix_completed = _steps(effective, run_context, unknown)
    # Phases with RUN decisions or executed steps: their work happened, so a missing pass or
    # fix record makes that count unknown rather than zero.
    ran = {p["phase"] for p in phases if p["decisions"]["RUN"] or p["steps_started"]}
    corrections = _correction_counts(effective)
    passes = _passes(effective, by_event, run_context, unknown, ran)
    fix_unknown = "missing-begin" in unknown or steps["fix_invalid"]
    if "fix" in ran and not steps["fix_started"]:
        unknown.add("unrecorded-work")
        fix_unknown = True
    if any(c.get("fix_step_id") and c["fix_step_id"] not in steps["ids"]
           for c in (r["request"] for r in effective if r["op"] == "correction")):
        unknown.add("missing-reference")
        fix_unknown = True
    if malformed or partial_tail or overflow:
        # An unreadable line may have been any pass, correction or fix record: those counts are unknown.
        passes["local"] = {"attempted": None, "completed": None, "findings": None}
        passes["greptile"] = {"attempted": None, "completed": None, "findings": None}
        passes["excluded_na"] = None
        corrections = {kind: None for kind in corrections}
        fix_unknown = True
    integrity = any(reason in unknown for reason in INTEGRITY_REASONS)
    delegated = None if integrity else _delegated(effective, passes["delegate_findings"], unknown)
    data = {
        "capture": "partial" if integrity else "ok",
        "records": total_records, "malformed_records": malformed, "partial_tail": partial_tail,
        "conflicting_event_ids": len(conflicts),
        "stage": stages.pop() if len(stages) == 1 else None,
        "clock_basis": "utc-wall", "clock_quality": "clock-sensitive",
        "qualified_elapsed_ms": None, "qualified_reason": "unavailable-clock-domain",
        "run": run, "phases": phases, "waits": waits,
        "union_observed_wall_ms": _union_ms(union_intervals),
        "unknown_parents": steps["unknown_parents"],
        "mixed_candidate_steps": steps["mixed_candidate"],
        "local_passes": passes["local"]["completed"], "local_attempted": passes["local"]["attempted"],
        "greptile_passes": passes["greptile"]["completed"],
        "greptile_attempted": passes["greptile"]["attempted"],
        "fix_cycles": None if fix_unknown else fix_completed, "findings": passes["local"]["findings"],
        "greptile_findings": passes["greptile"]["findings"],
        "finding_cycles": None if integrity or not cycle_records else list(cycle_records[-1]["request"]["cycles"]),
        "excluded_na_voices": passes["excluded_na"],
        "delegated": delegated,
        "corrections": corrections,
        "unknown_reasons": sorted(unknown),
    }
    data["receipt_text"] = receipt_text(data)
    return data


def _delegated(effective, finding_stats, unknown):
    """data.delegated: per provider label, over the delegated attempts of the run ({} with none). Replays add no
    spend, so wall time and tokens sum over non-replay attempts that reported them; reported/accepted/rejected come
    from the selected attempts of completed local passes after corrections, null when those findings are unknown."""
    attempts = {}
    for record in effective:
        req = record["request"]
        if record["op"] == "pass" and req["state"] == "attempt" and "delegate" in req:
            attempts.setdefault((req["pass_id"], req["attempt_id"]), req["delegate"])
    slots = {}
    for delegate in attempts.values():
        slot = slots.setdefault(delegate["provider"], {
            "attempts": 0, "credited": 0, "fell_back": 0, "by_reason": {}, "wall_ms": 0, "input_tokens": 0,
            "output_tokens": 0, "cache_read_input_tokens": 0, "cache_creation_input_tokens": 0, "tokens_unreported": 0})
        slot["attempts"] += 1
        if delegate["outcome"] == "credited":
            slot["credited"] += 1
        else:
            slot["fell_back"] += 1
            slot["by_reason"][delegate["fallback_reason"]] = slot["by_reason"].get(delegate["fallback_reason"], 0) + 1
        if delegate["replay"]:
            continue
        for field in DELEGATE_COUNTS:
            if delegate[field] is not None:
                slot[field] += delegate[field]
        if delegate["input_tokens"] is None or delegate["output_tokens"] is None:
            slot["tokens_unreported"] += 1
    if len(slots) > MAX_PROVIDERS:
        unknown.add("too-many-providers")  # not an integrity reason: the read stays ok
        return None
    out = {}
    for label in sorted(slots):
        slot = slots[label]
        slot["by_reason"] = {reason: slot["by_reason"][reason] for reason in sorted(slot["by_reason"])}
        counts = None if finding_stats is None else finding_stats.get(label, {"reported": 0, "accepted": 0, "rejected": 0})
        for field in ("reported", "accepted", "rejected"):
            slot[field] = None if counts is None else counts[field]
        out[label] = slot
    return out


def _phase_slot(phase_data, phase):
    return phase_data.setdefault(phase, {"intervals": [], "started": 0, "completed": 0, "unknown": 0,
                                         "decisions": {d: 0 for d in DECISIONS}})


def _steps(effective, run_context, unknown):
    begins, ends, decisions = {}, {}, []
    for record in effective:
        req = record["request"]
        if record["op"] == "begin":
            begins.setdefault(req["step_id"], []).append(record)
        elif record["op"] == "end":
            ends.setdefault(req["step_id"], []).append(record)
        elif record["op"] == "decision":
            decisions.append(record)
    phase_data, wait_data, union_intervals = {}, {}, []
    unknown_parents = mixed = fix_completed = fix_started = 0
    fix_invalid = False
    for step_id in set(begins) | set(ends):
        starts = begins.get(step_id, [])
        finishes = ends.get(step_id, [])
        if not starts:
            unknown.add("missing-begin")
            continue
        first = starts[0]["request"]
        begin_candidate = _candidate(run_context, first)
        sigs = {(r["request"].get("kind"), r["request"].get("phase"), r["request"].get("wait_category"),
                 r["request"].get("parent_step_id"), _candidate(run_context, r["request"])) for r in starts}
        outcomes = {r["request"]["outcome"] for r in finishes}
        valid = (len(sigs) == 1 and len(outcomes) == 1 and len(finishes) >= 1
                 and len({r["captured_at_ms"] for r in starts}) == 1
                 and len({r["captured_at_ms"] for r in finishes}) == 1)
        interval = None
        if valid and first.get("kind") == "wait" and outcomes == {"paused"}:
            # The pause ended this invocation, not the wait: its real end was never observed.
            unknown.add("open-wait")
        elif valid:
            lo, hi = starts[0]["captured_at_ms"], finishes[0]["captured_at_ms"]
            if hi >= lo:
                interval = (lo, hi)
                union_intervals.append(interval)
            else:
                unknown.add("clock-invalid")
        elif finishes:
            unknown.add("conflicting-terminal")
        else:
            unknown.add("missing-end")
        # An end without its own context inherits the begin's candidate; only an explicit
        # override observed at the end can make the step's attribution mixed.
        if finishes and _candidate(run_context, finishes[0]["request"], begin_candidate) != begin_candidate:
            mixed += 1
        parent = first.get("parent_step_id")
        if parent is not None and parent not in begins:
            unknown_parents += 1
            unknown.add("missing-reference")
        if any(sig[0] == "fix" for sig in sigs) and (len(sigs) > 1 or (finishes and not valid)):
            fix_invalid = True  # a fix step declared or closed inconsistently: its cycle cannot be counted
        if first.get("kind") == "fix":
            fix_started += 1
            if outcomes == {"completed"}:
                fix_completed += 1
        if first.get("kind") == "wait":
            slot = wait_data.setdefault(first["wait_category"], {"intervals": [], "count": 0, "unknown": 0})
            slot["count"] += 1
        elif first.get("phase"):
            slot = _phase_slot(phase_data, first["phase"])
            slot["started"] += 1
            if outcomes == {"completed"}:
                slot["completed"] += 1
        else:
            continue
        if interval is not None:
            slot["intervals"].append(interval)
        else:
            slot["unknown"] += 1
    # One decision per (step_id, phase): distinct-ID repeats of the same choice count once;
    # differing choices for the same decision are a conflict and count as none.
    choices, legacy = {}, {}
    for record in decisions:
        req = record["request"]
        key = (req["step_id"], req["phase"])
        choices.setdefault(key, set()).add((req["decision"], req["reason"]))
        legacy.setdefault(key, _legacy_pairing(record["producer_version"]))
    # A RUN decision is timed by the begun step that shares its step_id and phase (a `tests`
    # decision may also name its enclosing `pregate` step). The run step never times a decision.
    first_of = {step_id: recs[0]["request"] for step_id, recs in begins.items()}
    paired, unpaired = {}, {}
    for (step_id, phase), made in choices.items():
        slot = _phase_slot(phase_data, phase)
        if len(made) != 1:
            unknown.add("conflicting-terminal")
            continue
        choice = next(iter(made))[0]
        slot["decisions"][choice] += 1
        if choice != "RUN":
            continue
        step = first_of.get(step_id)
        if (step is not None and step.get("kind") != "run"
                and (step.get("phase") == phase or (phase == "tests" and step.get("phase") == "pregate"))):
            paired.setdefault(phase, set()).add(step_id)
        else:
            unpaired.setdefault(phase, []).append(legacy[(step_id, phase)]
                                                 and (step is None or step.get("kind") != "run"))
    # Older producers minted fresh decision IDs: an unpaired older decision is covered by one
    # unpaired top-level step of its phase (a step nested under a same-phase step never covers).
    untimed = 0
    for phase, flags in unpaired.items():
        spare = 0
        if any(flags):
            spare = sum(1 for step_id, step in first_of.items()
                        if step.get("kind") != "run" and step.get("phase") == phase
                        and step_id not in paired.get(phase, ())
                        and first_of.get(step.get("parent_step_id"), {}).get("phase") != phase)
        left = len(flags) - min(sum(flags), spare)
        if left:
            phase_data[phase]["unknown"] += left
            untimed += left
    if untimed:
        unknown.add("unrecorded-work")
    phases = [{"phase": phase, "decisions": slot["decisions"], "steps_started": slot["started"],
               "steps_completed": slot["completed"],
               "observed_wall_duration_ms": None if slot["unknown"] else _union_ms(slot["intervals"]),
               "unknown_durations": slot["unknown"]}
              for phase, slot in sorted(phase_data.items())]
    waits = [{"wait_category": cat, "count": slot["count"],
              "observed_wall_duration_ms": None if slot["unknown"] else _union_ms(slot["intervals"]),
              "unknown_durations": slot["unknown"]} for cat, slot in sorted(wait_data.items())]
    return ({"ids": set(begins) | set(ends), "unknown_parents": unknown_parents, "mixed_candidate": mixed,
             "fix_started": fix_started, "fix_invalid": fix_invalid},
            phases, waits, union_intervals, fix_completed)


def _correction_counts(effective):
    counts = {"retry": 0, "fallback": 0, "parent": 0, "finding": 0, "fix-cycle": 0}
    for record in effective:
        if record["op"] == "correction":
            counts[record["request"]["correction_kind"]] += 1
    return counts


def _supersede_map(effective, by_event, unknown):
    mapping = {}
    for record in effective:
        if record["op"] != "correction":
            continue
        target = record["request"].get("supersedes_event_id")
        if target is None:
            continue
        if target not in by_event:
            unknown.add("missing-reference")
            continue
        mapping.setdefault(target, []).append(record)
    for target, items in mapping.items():
        if sum(1 for item in items if item["request"]["correction_kind"] != "finding") > 1:
            unknown.add("competing-correction")
    selections = {}
    for target, items in mapping.items():
        kept = [item for item in items if item["request"]["correction_kind"] != "finding"]
        if kept:
            selections[target] = kept
    return selections


def _effective_selection(record, mapping, unknown):
    """selected_attempt_id after an unambiguous acyclic supersession chain, or None when unknown."""
    selected = record["request"].get("selected_attempt_id")
    seen, current = set(), record["event_id"]
    while current in mapping:
        if current in seen:
            unknown.add("competing-correction")
            return None
        seen.add(current)
        items = mapping[current]
        if len(items) != 1:
            return None
        correction = items[0]
        if correction["request"].get("selected_attempt_id"):
            selected = correction["request"]["selected_attempt_id"]
        current = correction["event_id"]
    return selected


def _unknown_totals():
    return {"accepted": None, "fixed": None, "open": None, "rejected": None, "deferred": None,
            "duplicate": None, "unclassified": None,
            "by_normalized_severity": {k: None for k in ("critical", "high", "medium", "low", "info",
                                                         "unclassified")},
            "by_part": None, "unattributed": None}


def _finding_totals(selected, corrections, unknown, known_ids, delegate_labels=None, delegate_out=None):
    """selected: [(pass_id, voice_id, attempt_id, finding)] -> totals, or all-None when a correction
    or duplicate link is ambiguous. A correction targets exactly one finding by its origin (finding_id
    plus any pass/voice/attempt it names) and applies only as one linear supersession chain in append
    order: each later correction supersedes its predecessor. Anything else is unknown, never last-write-wins.
    delegate_labels ((pass_id, attempt_id) -> provider label) and delegate_out fill per-provider reported/accepted/rejected
    counts from the same corrected findings; delegate_out stays empty when the totals are unknown."""
    totals = {"accepted": 0, "fixed": 0, "open": 0, "rejected": 0, "deferred": 0,
              "duplicate": 0, "unclassified": 0,
              "by_normalized_severity": {"critical": 0, "high": 0, "medium": 0, "low": 0,
                                         "info": 0, "unclassified": 0}}
    by_part = {}
    unattributed = {reason: 0 for reason in ATTRIBUTION_REASONS + ("v1-record",)}
    findings = [(p, v, a, dict(f)) for p, v, a, f in selected]
    competing = dangling = False
    chains = {}
    index = _index(findings)
    for correction in corrections:
        targets = _targets(findings, index, correction)
        # A duplicate claim needs its duplicate_of link, which only the finding record carries.
        if len(targets) != 1 or correction.get("adjudication") == "duplicate":
            competing = True
            continue
        chains.setdefault(targets[0], []).append(correction)
    for index, items in chains.items():
        ids = {c["event_id"] for c in items}
        linear = items[0].get("supersedes_event_id") not in ids and all(
            items[k].get("supersedes_event_id") == items[k - 1]["event_id"] for k in range(1, len(items)))
        if not linear:
            competing = True
            continue
        target = findings[index][3]
        for correction in items:
            if correction.get("adjudication"):
                target["adjudication"] = correction["adjudication"]
            if correction.get("resolution"):
                target["resolution"] = correction["resolution"]
            if target["adjudication"] in ("rejected", "duplicate"):
                target["resolution"] = "unknown"
    if any(f["duplicate_of"] is not None and f["duplicate_of"] not in known_ids for _p, _v, _a, f in findings):
        dangling = True
    if competing:
        unknown.add("competing-correction")
    if dangling:
        unknown.add("missing-reference")
    if competing or dangling:
        return _unknown_totals()
    for _p, _v, _a, finding in findings:
        adj, res = finding["adjudication"], finding["resolution"]
        attempt_key = (_p, _a)
        if delegate_labels and delegate_out is not None and attempt_key in delegate_labels:
            slot = delegate_out.setdefault(delegate_labels[attempt_key], {"reported": 0, "accepted": 0, "rejected": 0})
            slot["reported"] += 1
            if adj in ("accepted", "rejected"):
                slot[adj] += 1
        totals["by_normalized_severity"][NORMALIZED[finding["severity_source"]]] += 1
        if adj == "accepted":
            totals["accepted"] += 1
            if res == "fixed":
                totals["fixed"] += 1
            elif res == "open":
                totals["open"] += 1
        elif adj in totals:
            totals[adj] += 1
        if "found_by" not in finding:
            unattributed["v1-record"] += 1  # an earlier v1 row: unknown, never reinterpreted
        elif not finding["found_by"]:
            unattributed[finding["attribution_reason"]] += 1
        else:
            for label in finding["found_by"]:  # a merged finding counts under every part that reported it
                slot = by_part.setdefault(label, {"reported": 0, "accepted": 0, "rejected": 0})
                slot["reported"] += 1
                if adj in ("accepted", "rejected"):
                    slot[adj] += 1
    if len(by_part) > MAX_PARTS:
        unknown.add("too-many-parts")  # not an integrity reason: the read stays ok
        totals["by_part"] = None
    else:
        totals["by_part"] = {label: by_part[label] for label in sorted(by_part)}
    totals["unattributed"] = unattributed
    return totals


def _index(findings):
    index = {}
    for position, (_p, _v, _a, finding) in enumerate(findings):
        index.setdefault(finding["finding_id"], []).append(position)
    return index


def _targets(findings, index, correction):
    """Positions of the findings a correction names: its finding_id plus any pass/voice/attempt it gives."""
    return [i for i in index.get(correction.get("finding_id"), [])
            if correction.get("pass_id") in (None, findings[i][0])
            and correction.get("voice_id") in (None, findings[i][1])
            and correction.get("attempt_id") in (None, findings[i][2])]


def _passes(effective, by_event, run_context, unknown, ran):
    mapping = _supersede_map(effective, by_event, unknown)
    finding_corrections = [r["request"] for r in effective
                           if r["op"] == "correction" and r["request"]["correction_kind"] == "finding"]
    known_ids = {f["finding_id"] for r in effective
                 if r["op"] == "pass" and r["request"]["state"] == "attempt"
                 for f in r["request"].get("findings") or []}
    delegate_labels = {(r["request"]["pass_id"], r["request"]["attempt_id"]): r["request"]["delegate"]["provider"] for r in effective
                       if r["op"] == "pass" and r["request"]["state"] == "attempt" and "delegate" in r["request"]}
    delegate_stats = {}
    grouped = {}
    for record in effective:
        if record["op"] != "pass":
            continue
        slot = grouped.setdefault(record["request"]["pass_id"],
                                  {"all": [], "started": [], "attempts": {}, "voice": {}, "completed": []})
        req = record["request"]
        slot["all"].append(record)
        if req["state"] == "started":
            slot["started"].append(record)
        elif req["state"] == "attempt":
            slot["attempts"].setdefault(req["attempt_id"], []).append(record)
        elif req["state"] == "voice-complete":
            slot["voice"].setdefault(req["voice_id"], []).append(record)
        else:
            slot["completed"].append(record)
    out = {scope: {"attempted": 0, "completed": 0, "findings": None} for scope in ("local", "greptile")}
    excluded_na = 0
    selected_by_scope = {"local": [], "greptile": []}
    scope_bad = {"local": False, "greptile": False}
    completed_unknown = {"local": False, "greptile": False}
    scope_unknown = {"local": False, "greptile": False}
    seen = set()
    pass_scope = {}
    for pass_id, slot in grouped.items():
        scopes = {r["request"]["scope"] for r in slot["all"]}
        seen |= scopes
        if not slot["started"]:
            # Orphaned pass records: that scope's counts cannot be zero or complete.
            unknown.add("missing-reference")
            for scope in scopes:
                scope_unknown[scope] = True
            continue
        if len(scopes) != 1:
            unknown.add("conflicting-terminal")
            for scope in scopes:
                scope_unknown[scope] = True
            continue
        starts = slot["started"]
        voice_sets = {tuple(r["request"]["required_voice_ids"]) for r in starts}
        candidates = {_candidate(run_context, r["request"]) for r in starts}
        scope = next(iter(scopes))
        if len(voice_sets) != 1 or len(candidates) != 1:
            unknown.add("conflicting-terminal")
            scope_unknown[scope] = True
            continue
        pass_scope[pass_id] = scope
        required = list(voice_sets.pop())
        candidate = candidates.pop()
        out[scope]["attempted"] += 1
        closed, selected = True, []
        for voice in required:
            declarations = slot["voice"].get(voice, [])
            if len(declarations) != 1:
                closed = False
                if len(declarations) > 1:
                    unknown.add("conflicting-terminal")
                continue
            declaration = declarations[0]["request"]
            if declaration["voice_status"] == "not-applicable":
                excluded_na += 1
                continue
            attempt_id = _effective_selection(declarations[0], mapping, unknown)
            attempts = slot["attempts"].get(attempt_id or "", [])
            if len(attempts) != 1:
                closed = False
                unknown.add("missing-reference")
                continue
            attempt = attempts[0]["request"]
            if attempt["voice_id"] != voice or attempt["attempt_outcome"] != "completed":
                closed = False
                unknown.add("incomplete-pass")
                continue
            # An attempt inherits its pass's candidate; only an explicit different override is cross-candidate.
            if _candidate(run_context, attempt, candidate) != candidate:
                closed = False
                unknown.add("cross-candidate")
                continue
            selected.extend((pass_id, voice, attempt_id, f) for f in attempt["findings"])
        completed = bool(slot["completed"])
        if completed and closed:
            out[scope]["completed"] += 1
            selected_by_scope[scope].extend(selected)
        else:
            scope_bad[scope] = True
            unknown.add("incomplete-pass")
            if completed:
                completed_unknown[scope] = True
    # Review work recorded as a phase but with no pass records at all: unknown, not zero.
    for scope, phase in (("local", "local-pass"), ("greptile", "external-review")):
        if phase in ran and scope not in seen:
            scope_unknown[scope] = True
            unknown.add("unrecorded-work")
    # Resolve each finding correction once across every selected finding in the run, so one
    # correction never lands in two scopes and an unmatched one is never silently dropped.
    pool = [(scope, item) for scope in ("local", "greptile") for item in selected_by_scope[scope]]
    pool_findings = [item for _scope, item in pool]
    pool_index = _index(pool_findings)
    recorded = [(r["request"]["pass_id"], r["request"]["voice_id"], r["request"]["attempt_id"], f)
                for r in effective if r["op"] == "pass" and r["request"]["state"] == "attempt"
                for f in r["request"].get("findings") or []]
    recorded_index = _index(recorded)
    routed = {"local": [], "greptile": []}
    tainted = set()
    for correction in finding_corrections:
        hits = _targets(pool_findings, pool_index, correction)
        if len(hits) == 1:
            routed[pool[hits[0]][0]].append(correction)
            continue
        if not hits and _targets(recorded, recorded_index, correction):
            # The finding exists but is not counted (an unclosed pass or an unselected attempt):
            # its scope is already unknown or unaffected, so this is neither missing nor ambiguous.
            continue
        named = pass_scope.get(correction.get("pass_id"))
        tainted |= {pool[i][0] for i in hits} or ({named} if named else {"local", "greptile"})
        unknown.add("competing-correction" if hits else "missing-reference")
    for scope in ("local", "greptile"):
        if scope_unknown[scope]:
            out[scope] = {"attempted": None, "completed": None, "findings": None}
            continue
        if completed_unknown[scope]:
            out[scope]["completed"] = None
        if out[scope]["completed"] and not scope_bad[scope]:
            out[scope]["findings"] = (_unknown_totals() if scope in tainted else
                                      _finding_totals(selected_by_scope[scope], routed[scope], unknown, known_ids,
                                                      delegate_labels if scope == "local" else None, delegate_stats))
    local_totals = out["local"]["findings"]
    known = local_totals is not None and local_totals["accepted"] is not None
    return {"local": out["local"], "greptile": out["greptile"], "excluded_na": excluded_na,
            "delegate_findings": delegate_stats if known else None}


def _fmt(value):
    return "unknown" if value is None else str(value)


def receipt_text(data):
    findings = data.get("findings") or {}
    greptile = data.get("greptile_findings") or {}
    # partial means stored records are broken or contradict each other; an in-progress run
    # (open steps, unfinished passes) stays ok and names its unknowns below.
    status = data.get("capture", "unavailable")
    text = ("Workflow metrics (local, optional): capture=" + status
            + "; clock=utc-wall clock-sensitive; qualified_elapsed=unknown (unavailable-clock-domain)"
            + "; local_passes=" + _fmt(data.get("local_passes"))
            + "; local_attempted=" + _fmt(data.get("local_attempted"))
            + "; greptile_passes=" + _fmt(data.get("greptile_passes"))
            + "; fix_cycles=" + _fmt(data.get("fix_cycles"))
            + "; local_findings accepted=" + _fmt(findings.get("accepted"))
            + " fixed=" + _fmt(findings.get("fixed")) + " open=" + _fmt(findings.get("open"))
            + " rejected=" + _fmt(findings.get("rejected")) + " deferred=" + _fmt(findings.get("deferred"))
            + " duplicate=" + _fmt(findings.get("duplicate"))
            + "; greptile_findings accepted=" + _fmt(greptile.get("accepted"))
            + " fixed=" + _fmt(greptile.get("fixed")) + " open=" + _fmt(greptile.get("open"))
            + "; na_voices=" + _fmt(data.get("excluded_na_voices"))
            + "; union_wall_ms=" + _fmt(data.get("union_observed_wall_ms"))
            + "; unknown=" + (",".join(data.get("unknown_reasons") or []) or "none") + ".")
    if len(text.encode()) > RECEIPT_LIMIT:
        text = "Workflow metrics (local, optional): capture=" + status + "."
    return text


def _sum_usage_buckets(buckets, unavailable=False):
    if unavailable:
        out = {k: None for k in USAGE_CLASSES}
        out["null_reasons"] = ["not-reported"]
        return out
    if not buckets:
        out = {k: 0 for k in USAGE_CLASSES}
        out["null_reasons"] = []
        return out
    out = {}
    null_reasons = set()
    for cls_key in USAGE_CLASSES:
        vals = [b.get(cls_key) for b in buckets]
        if any(v is None for v in vals):
            out[cls_key] = None
            null_reasons.add("not-reported")
            for b in buckets:
                if b.get(cls_key) is None:
                    null_reasons.update(b.get("null_reasons") or ("not-reported",))
        else:
            out[cls_key] = sum(vals)
    out["null_reasons"] = sorted(null_reasons)
    return out


def summarize_usage(records, malformed, partial_tail, overflow):
    reasons = set()
    if malformed:
        reasons.add("malformed-record")
    if partial_tail or overflow:
        reasons.add("partial-tail")
    by_event, effective = {}, []
    conflicts = set()
    usage_conflict = False
    for record in records:
        prior = by_event.get(record["event_id"])
        if prior is None:
            by_event[record["event_id"]] = record
            effective.append(record)
        elif prior["request_digest"] != record["request_digest"]:
            conflicts.add(record["event_id"])
            if record["op"] == "usage" or prior["op"] == "usage":
                usage_conflict = True
    if conflicts:
        reasons.add("event-conflict")
        effective = [r for r in effective if r["event_id"] not in conflicts or r["op"] == "usage"]
    if usage_conflict:
        reasons.add("conflicting-usage")
    non_usage = [r for r in effective if r["op"] != "usage" and r["event_id"] not in conflicts]
    stages = {r["request"]["stage"] for r in non_usage}
    stage = next(iter(stages)) if len(stages) == 1 else None
    step_phases = {}
    known_passes = set()
    known_attempts = set()
    for r in non_usage:
        req_r = r["request"]
        if r["op"] == "begin" and req_r.get("kind") != "run":
            step_phases.setdefault(req_r["step_id"], req_r.get("phase") or req_r.get("wait_category") or "unattributed")
        elif r["op"] == "pass":
            known_passes.add(req_r["pass_id"])
            if req_r.get("attempt_id"):
                known_attempts.add(req_r["attempt_id"])
    usage_recs = [r for r in effective if r["op"] == "usage"]
    if not usage_recs:
        reasons.add("no-usage-record")
        return {
            "capture": "missing",
            "reasons": sorted(reasons),
            "stage": stage,
            "harness": None,
            "window": None,
            "observed_through_ms": None,
            "totals": {
                "direct": _sum_usage_buckets([], unavailable=True),
                "correlated": _sum_usage_buckets([], unavailable=True),
                "unknown": _sum_usage_buckets([], unavailable=True),
            },
            "by_model": [],
            "by_phase": {},
            "by_pass": [],
            "children": {"direct": 0, "correlated": 0, "unknown": 0, "outlived-step": 0, "may-continue": 0},
            "cli_reported": [],
            "windows": [],
        }
    if len(usage_recs) > 1:
        reasons.add("conflicting-usage")
    req = usage_recs[0]["request"]
    reasons.update(req.get("reasons") or ())
    sources = req["sources"]
    buckets = req["buckets"]
    unavail = req["status"] == "unavailable"
    for src in sources:
        link = src.get("link")
        if isinstance(link, dict):
            if link.get("pass_id") is not None and link["pass_id"] not in known_passes:
                reasons.add("missing-reference")
            if link.get("attempt_id") is not None and link["attempt_id"] not in known_attempts:
                reasons.add("missing-reference")
    for item in req.get("cli_reported") or ():
        link = item.get("link")
        if isinstance(link, dict):
            if link.get("pass_id") is not None and link["pass_id"] not in known_passes:
                reasons.add("missing-reference")
            if link.get("attempt_id") is not None and link["attempt_id"] not in known_attempts:
                reasons.add("missing-reference")
    for b in buckets:
        if b["placement"] == "step" and b["step_id"] not in step_phases:
            reasons.add("missing-reference")

    by_ev = {"direct": [], "correlated": [], "unknown": []}
    for b in buckets:
        ev = sources[b["source"]]["evidence"]
        by_ev[ev].append(b)
    totals = {
        "direct": _sum_usage_buckets(by_ev["direct"], unavailable=unavail),
        "correlated": _sum_usage_buckets(by_ev["correlated"], unavailable=unavail),
        "unknown": _sum_usage_buckets(by_ev["unknown"], unavailable=unavail),
    }
    for source in sources:
        if "log-missing" in source["reasons"]:
            total = totals[source["evidence"]]
            total.update({key: None for key in USAGE_CLASSES})
            total["null_reasons"] = sorted(set(total["null_reasons"]) | {"log-missing"})
    missing_counts = {"capacity", "scan-budget", "log-missing"} & reasons
    if not buckets and missing_counts:
        # Discarded or unobserved usage is unknown, not zero work.
        for total in totals.values():
            total.update({key: None for key in USAGE_CLASSES})
            total["null_reasons"] = sorted(missing_counts)

    model_groups = {}
    for b in buckets:
        ev = sources[b["source"]]["evidence"]
        model_groups.setdefault((b["model"], ev), []).append(b)
    if len(model_groups) > MAX_USAGE_MODELS:
        by_model = None
        reasons.add("too-many-models")
    else:
        by_model = []
        for (model, ev) in sorted(model_groups, key=lambda k: (k[0] or "", k[1])):
            cls_obj = _sum_usage_buckets(model_groups[(model, ev)])
            by_model.append({
                "model": model,
                "evidence": ev,
                "classes": cls_obj,
                **cls_obj,
            })

    phase_groups = {}
    for b in buckets:
        ev = sources[b["source"]]["evidence"]
        if ev not in ("direct", "correlated"):
            continue
        if b["placement"] == "step" and b["step_id"] in step_phases:
            phase_name = step_phases[b["step_id"]]
        else:
            phase_name = "unattributed"
        phase_groups.setdefault(phase_name, {"direct": [], "correlated": []})[ev].append(b)
    by_phase = {}
    for phase_name in sorted(phase_groups):
        by_phase[phase_name] = {
            "direct": _sum_usage_buckets(phase_groups[phase_name]["direct"]),
            "correlated": _sum_usage_buckets(phase_groups[phase_name]["correlated"]),
        }

    pass_groups = {}
    for b in buckets:
        src = sources[b["source"]]
        link = src.get("link")
        link_ev = src.get("link_evidence")
        if not isinstance(link, dict) or link_ev not in ("direct", "correlated"):
            continue
        pkey = (
            link.get("pass_id"),
            link.get("pass"),
            link.get("attempt_id"),
            link.get("attempt"),
            link.get("voice_id"),
            link_ev,
        )
        pass_groups.setdefault(pkey, []).append(b)
    if len(pass_groups) > MAX_USAGE_PASSES:
        by_pass = None
        reasons.add("too-many-passes")
    else:
        by_pass = []
        for pkey in sorted(
            pass_groups,
            key=lambda k: (k[1] or 0, k[0] or "", k[3] or 0, k[2] or "", k[4] or "", k[5] or ""),
        ):
            pid, pnum, aid, anum, vid, lev = pkey
            cls_obj = _sum_usage_buckets(pass_groups[pkey])
            by_pass.append({
                "pass_id": pid,
                "pass": pnum,
                "attempt_id": aid,
                "attempt": anum,
                "voice_id": vid,
                "link_evidence": lev,
                "classes": cls_obj,
                **cls_obj,
            })

    child_sources = [s for s in sources if s["relation"] != "own"]
    children = {
        "direct": sum(1 for s in child_sources if s["evidence"] == "direct"),
        "correlated": sum(1 for s in child_sources if s["evidence"] == "correlated"),
        "unknown": sum(1 for s in child_sources if s["evidence"] == "unknown"),
        "outlived-step": sum(1 for s in child_sources if "outlived-step" in (s.get("reasons") or ())),
        "may-continue": sum(1 for s in child_sources if "may-continue" in (s.get("reasons") or ())),
    }

    read_partial_reasons = {
        "conflicting-usage", "missing-reference", "too-many-models", "too-many-passes",
        "malformed-record", "partial-tail", "event-conflict",
    }
    capture_status = "ok" if req["status"] == "ok" and not (reasons & read_partial_reasons) else "partial"

    return {
        "capture": capture_status,
        "reasons": sorted(reasons),
        "stage": req["stage"],
        "harness": req["harness"],
        "window": req["window"],
        "observed_through_ms": req["observed_through_ms"],
        "totals": totals,
        "by_model": by_model,
        "by_phase": by_phase,
        "by_pass": by_pass,
        "children": children,
        "cli_reported": list(req.get("cli_reported") or ()),
        "windows": list(req["windows"]),
    }


HELP = """Usage: gstack-extend-telemetry metrics <operation>
Operations: begin, end, decision, pass, correction, read.
Producers take exactly one JSON object (v=1; a pass alone may send v=2, v=3 or v=4) on stdin (16 KiB max) and print one
JSON result envelope; inspect its status, the launcher always exits 0.
metrics <operation> --help shows that operation's fields. metrics read takes
--session-id <extend-UUID> [--event-id <UUID> | --usage] and never writes.
Detailed capture inherits provenance and GSTACK_EXTEND_WORKFLOW_METRICS=off disables
it. Wall durations are utc-wall and clock-sensitive; qualified elapsed is unavailable.
See docs/telemetry.md#workflow-metrics."""

OP_HELP = {
    "begin": "begin: v, stage, session_id, event_id, step_id, parent_step_id, kind=run|phase|voice|wait|fix; "
             "kind=run needs phase=run and a full context and binds to the exact legacy start handoff; "
             "kind=wait needs wait_category; other kinds need a controlled phase.",
    "end": "end: v, stage, session_id, event_id, step_id, outcome=completed|failed|paused|cancelled; "
           "optional candidate context override.",
    "decision": "decision: v, stage, session_id, event_id, step_id, phase, decision=RUN|REUSE|N/A, "
                "reason (controlled). One per visited phase; begin/end only around executed work.",
    "pass": "pass: v=1|2|3|4, stage, session_id, event_id, pass_id, scope=local|greptile, "
            "state=started|attempt|voice-complete|completed with that state's fields; a completed attempt "
            "carries findings (empty means zero); voice-complete selects one attempt or records N/A. "
            "v=2 (pass only) adds found_by (at most 8 unique parts: specialist:<name>, red-team, "
            "native-adversarial, core, qa, greptile, outside:challenge, outside:structured) and "
            "attribution_reason (null when found_by is nonempty, else not-reported|unlisted-part|unsupported) "
            "to every finding; v=1 findings carry neither. v=3 (pass only) is v=2 and lets an attempt carry delegate "
            "(provider, model, outcome=credited|fell-back, fallback_reason, replay, wall_ms and four token counts, "
            "null when unknown): credited needs a completed attempt and no reason, fell-back needs a failed one. "
            "v=4 adds finding_key (fk1 followed by a colon and 16 lowercase hex digits, or null) and "
            "finding_class (controlled class, or null when the key is null) to every finding.",
    "correction": "correction: v, stage, session_id, event_id, correction_kind=retry|fallback|parent|finding|fix-cycle "
                  "plus the explicit referenced IDs for that kind; corrections append, never rewrite.",
    "read": "read: --session-id <extend-UUID> [--event-id <UUID> | --usage]. Observation-free named-run summary "
            "(16 KiB max), per-run token usage projection (--usage), or one event's digest/timestamp for reconciliation. Receipt text is at most 2 KiB.",
}


def read_op(args):
    session_id, event_id, want_usage = None, None, False
    items = list(args)
    while items:
        flag = items.pop(0)
        if flag == "--session-id" and items and session_id is None:
            session_id = items.pop(0)
        elif flag == "--event-id" and items and event_id is None:
            event_id = items.pop(0)
        elif flag == "--usage" and not want_usage:
            want_usage = True
        else:
            raise Fail("unavailable", "invalid-input", field="argv", cause="unexpected-argv")
    if session_id is None or not SESSION_RE.fullmatch(session_id):
        raise Fail("unavailable", "invalid-input", field="session_id", expected="extend-uuid")
    if want_usage and event_id is not None:
        raise Fail("unavailable", "invalid-input", field="argv", cause="usage-with-event-id")
    if event_id is not None and not UUID_RE.fullmatch(event_id):
        raise Fail("unavailable", "invalid-input", field="event_id", expected="uuid")
    paths = run_paths(session_id)
    fd = _open_ledger_read(paths)
    if fd is None:
        raise Fail("unavailable", "capture-missing", cause="no-run-file")
    try:
        data, overflow = _read_snapshot(fd)
    finally:
        os.close(fd)
    records, malformed, partial_tail = parse_ledger(data, overflow)
    if want_usage:
        usage_data = summarize_usage(records, malformed, partial_tail, overflow)
        if partial_tail:
            status, reason = "partial", "partial-tail"
        elif malformed or overflow or "missing-reference" in usage_data["reasons"] or "conflicting-usage" in usage_data["reasons"]:
            status, reason = "partial", "malformed-record"
        elif "event-conflict" in usage_data["reasons"]:
            status, reason = "partial", "event-conflict"
        else:
            status, reason = "ok", None
        return status, reason, usage_data
    summary = summarize(records, malformed, partial_tail, overflow)
    valid_snapshot = not malformed and not partial_tail and not overflow
    if event_id is not None:
        match = next((r for r in records if r["event_id"] == event_id), None)
        if match is not None:
            summary["event"] = {"status": "match", "request_digest": match["request_digest"],
                                "captured_at_ms": match["captured_at_ms"]}
        elif valid_snapshot:
            summary["event"] = {"status": "absent", "request_digest": None, "captured_at_ms": None}
        else:
            summary["event"] = {"status": "unknown", "request_digest": None, "captured_at_ms": None}
    # Broken references and event conflicts make the read partial too (S4), not only bad bytes.
    if summary["capture"] == "ok":
        status, reason = "ok", None
    elif partial_tail:
        status, reason = "partial", "partial-tail"
    elif malformed or "event-conflict" not in summary["unknown_reasons"]:
        status, reason = "partial", "malformed-record"
    else:
        status, reason = "partial", "event-conflict"
    summary["receipt_text"] = receipt_text(summary)
    return status, reason, summary


def main(args):
    if not args or args[0] in ("-h", "--help"):
        print(HELP)
        return
    op = args[0]
    if op in OP_HELP and len(args) == 2 and args[1] in ("-h", "--help"):
        print(OP_HELP[op] + "\nSee docs/telemetry.md#workflow-metrics.")
        return
    if op not in OPS:
        fail = Fail("unavailable", "invalid-input", field="operation", expected="|".join(OPS))
        emit(fail.status, fail.reason, None, None, None, "unknown", fail)
        return
    sources = []
    session_id = event_id = None
    try:
        disabled, sources = metrics_disabled()
        if disabled:
            fail = Fail("disabled", "capture-disabled")
            emit("disabled", "capture-disabled", None, None, {"capture": "disabled"}, op, fail, sources)
            return
        if op == "read":
            if len(args) < 2:
                raise Fail("unavailable", "invalid-input", field="argv", cause="unexpected-argv")
            sid = args[args.index("--session-id") + 1] if "--session-id" in args and args.index("--session-id") + 1 < len(args) else None
            session_id = sid if sid and SESSION_RE.fullmatch(sid) else None
            status, reason, data = read_op(args[1:])
            fail = Fail(status, reason) if reason else None
            emit(status, reason, sid, None, data, op, fail, sources)
            return
        if len(args) != 1:
            raise Fail("unavailable", "invalid-input", field="argv", cause="unexpected-argv")
        req = validate_request(op, parse_request(read_stdin()))
        session_id, event_id = req["session_id"], req["event_id"]
        status, data = mutate(op, req)
        emit(status, None, session_id, event_id, data, op, None, sources)
    except Fail as fail:
        emit(fail.status, fail.reason, session_id, event_id, None, op, fail, sources)
    except (ValueError, TypeError) as error:
        fail = Fail("unavailable", "invalid-input", cause=type(error).__name__.lower())
        emit(fail.status, fail.reason, session_id, event_id, None, op, fail, sources)
    except (ImportError, OSError) as error:
        fail = Fail("unavailable", "io-error", cause=type(error).__name__.lower())
        emit(fail.status, fail.reason, session_id, event_id, None, op, fail, sources)
    except Exception as error:  # unexpected: sanitized trace only (basename, line, class)
        fail = Fail("unavailable", "io-error", cause="unexpected", side_effects="unknown")
        frames = traceback.extract_tb(error.__traceback__)
        if frames:
            last = frames[-1]
            fail.trace = {"file": Path(last.filename).name, "line": last.lineno,
                          "exception_class": type(error).__name__}
        emit(fail.status, fail.reason, session_id, event_id, None, op, fail, sources)
