import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

export const LANE_MAP_FLAGS = ['--head', '--merge-base', '--tip', '--lanes'] as const;
type LaneMapFlag = typeof LANE_MAP_FLAGS[number];
type CopyName = 'head' | 'merge-base' | 'tip';
export type LaneMapPaths = Record<CopyName | 'lanes', string>;

export const LANE_MAP_KEYS = [
  'cause', 'addedKeys', 'addedTests', 'nonTest', 'nonDependencyKeysDiffering', 'platformLanes',
] as const;
export const LANE_MAP_CAUSES = [
  "''", 'base moved', 'copy head', 'copy merge-base', 'copy tip',
  'keys <n>', 'non-test <n>', 'lanes', 'platform <lane>',
] as const;

const laneIdPattern = String.raw`[A-Za-z0-9_.-]+\.ya?ml/[A-Za-z0-9_-]+`;
const laneId = new RegExp(`^${laneIdPattern}$`);
export const LANE_MAP_CAUSE_RE = new RegExp(`^(?:${LANE_MAP_CAUSES.map((cause) =>
  cause === "''" ? '' : cause.replace('<n>', '[1-9][0-9]*').replace('<lane>', laneIdPattern)
).join('|')})$`);

export const LANE_MAP_USAGE = `bin/review-state lane-map ${LANE_MAP_FLAGS.map((flag) => `${flag} FILE`).join(' ')}`;

export function laneMapHelp(): string {
  const files = LANE_MAP_FLAGS.map((flag) => {
    const saved = flag === '--lanes' ? 'the saved gstack-pregate lanes --json stdout' : 'the saved copy';
    return `  ${flag} FILE: absolute path of ${saved}; an absent file means an absent copy`;
  }).join('\n');
  return `review-state lane-map — compare saved pregate lane maps

Usage:
  ${LANE_MAP_USAGE}

${files}

Result keys: ${LANE_MAP_KEYS.join(', ')}
Causes: ${LANE_MAP_CAUSES.join(', ')} ('' means no decline)
Exit codes: 0 result (including every decline) · 2 usage · 5 internal-error
Stateless: no run-state directory, lock or writes.

Example: bin/review-state lane-map --head /tmp/head.json --merge-base /tmp/base.json --tip /tmp/tip.json --lanes /tmp/lanes.json
Docs: docs/review-run-state-calls.md#lane-map-comparison
`;
}

export type LaneMapArgumentError =
  | { kind: 'unknown'; argument: string }
  | { kind: 'required' | 'valueless' | 'duplicate' | 'equals' | 'absolute'; flag: LaneMapFlag };

export function parseLaneMapArgs(args: readonly string[]): { paths: LaneMapPaths } | { error: LaneMapArgumentError } {
  const values = new Map<LaneMapFlag, string>();
  for (let i = 0; i < args.length; i++) {
    const argument = args[i]!;
    const flag = LANE_MAP_FLAGS.find((candidate) => argument === candidate || argument.startsWith(`${candidate}=`));
    if (!flag) return { error: { kind: 'unknown', argument } };
    if (argument !== flag) return { error: { kind: 'equals', flag } };
    const value = args[++i];
    if (value === undefined) return { error: { kind: 'valueless', flag } };
    if (values.has(flag)) return { error: { kind: 'duplicate', flag } };
    if (!value.startsWith('/')) return { error: { kind: 'absolute', flag } };
    values.set(flag, value);
  }
  for (const flag of LANE_MAP_FLAGS) {
    if (!values.has(flag)) return { error: { kind: 'required', flag } };
  }
  return { paths: {
    head: values.get('--head')!,
    'merge-base': values.get('--merge-base')!,
    tip: values.get('--tip')!,
    lanes: values.get('--lanes')!,
  } };
}

export function laneMapSourceHash(): string {
  try {
    return createHash('sha256').update(readFileSync(import.meta.path)).digest('hex');
  } catch (error) {
    const code = isObject(error) && typeof error.code === 'string' ? error.code : 'unknown';
    return `unavailable (${code})`;
  }
}

export function isReadDecline(error: unknown): boolean {
  return error instanceof SyntaxError || (isObject(error) && typeof error.code === 'string' && Boolean(error.syscall));
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (isReadDecline(error)) return null;
    throw error;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
const isLiteralRepoPath = (path: string) => !/[\\*?[\]{}\s\p{Cc}]/u.test(path)
  && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
const testFile = /^(?:[^/]+\.(?:test|spec)\.(?:js|jsx|ts|tsx|mjs|cjs|mts|cts)|test_[^/]*\.py|[^/]+(?:_test\.(?:py|go|rb)|_spec\.rb|\.bats))$/;

type Policy = Record<string, unknown> & { local?: string[]; dependencies?: Record<string, string[]> };

function isPolicy(value: unknown): value is Policy {
  return isObject(value)
    && (!Object.hasOwn(value, 'local') || isStringList(value.local))
    && (!Object.hasOwn(value, 'dependencies') || (
      isObject(value.dependencies) && Object.values(value.dependencies).every(isStringList)
    ));
}

type Lane = { id: string; tier: string; runsTests: boolean; manual: boolean; testFiles: string[] };

function isLane(lane: unknown): lane is Lane {
  return isObject(lane)
    && typeof lane.id === 'string' && laneId.test(lane.id)
    && typeof lane.tier === 'string' && ['unit', 'serial', 'e2e', 'platform'].includes(lane.tier)
    && typeof lane.runsTests === 'boolean' && typeof lane.manual === 'boolean'
    && isStringList(lane.testFiles) && lane.testFiles.every(isLiteralRepoPath);
}

type LaneMapResult = { cause: string } & Record<Exclude<typeof LANE_MAP_KEYS[number], 'cause'>, string[]>;

function compare(paths: LaneMapPaths, result: LaneMapResult): string {
  const head = readJson(paths.head);
  const mergeBase = readJson(paths['merge-base']);
  const tip = readJson(paths.tip);
  if (isPolicy(tip) && isPolicy(mergeBase) && !isDeepStrictEqual(tip, mergeBase)) return 'base moved';
  if (!isPolicy(head)) return 'copy head';
  if (!isPolicy(mergeBase)) return 'copy merge-base';
  if (!isPolicy(tip)) return 'copy tip';

  const policyKeys = new Set([...Object.keys(head), ...Object.keys(mergeBase)]);
  result.nonDependencyKeysDiffering = [...policyKeys].filter((key) => key !== 'dependencies'
    && (Object.hasOwn(head, key) !== Object.hasOwn(mergeBase, key)
      || !isDeepStrictEqual(head[key], mergeBase[key]))).sort();
  const before = new Map(Object.entries(mergeBase.dependencies ?? {}));
  const after = Object.entries(head.dependencies ?? {});
  result.addedKeys = after.map(([key]) => key).filter((key) => !before.has(key)).sort();
  result.addedTests = [...new Set(after.flatMap(([key, tests]) => {
    const previous = new Set(before.get(key));
    return tests.filter((test) => !previous.has(test));
  }))].sort();
  result.nonTest = result.addedTests.filter((test) => !isLiteralRepoPath(test) || !testFile.test(test.split('/').at(-1)!));
  if (result.nonDependencyKeysDiffering.length) return `keys ${result.nonDependencyKeysDiffering.length}`;
  if (result.nonTest.length) return `non-test ${result.nonTest.length}`;

  const lanes = readJson(paths.lanes);
  if (!Array.isArray(lanes) || !lanes.every(isLane)) return 'lanes';
  const added = new Set(result.addedTests);
  const local = new Set(tip.local);
  result.platformLanes = lanes.filter((lane) => added.size > 0 && lane.tier === 'platform'
    && lane.runsTests && !lane.manual && !local.has(lane.id)
    && (lane.testFiles.length === 0 || lane.testFiles.some((test) => added.has(test))))
    .map((lane) => lane.id).sort();
  return result.platformLanes.length ? `platform ${result.platformLanes[0]}` : '';
}

export function compareLaneMap(paths: LaneMapPaths): LaneMapResult {
  const result: LaneMapResult = {
    cause: '', addedKeys: [], addedTests: [], nonTest: [],
    nonDependencyKeysDiffering: [], platformLanes: [],
  };
  result.cause = compare(paths, result);
  return result;
}

export function runLaneMap(paths: LaneMapPaths): string {
  return `${JSON.stringify(compareLaneMap(paths))}\n`;
}
