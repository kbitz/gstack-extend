import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createFakeGitHub, type FakeGitHubSerializedState } from '../fake-github.ts';

function readStdinAll(): string {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function saveStateAtomic(stateFile: string, state: FakeGitHubSerializedState): void {
  mkdirSync(dirname(stateFile), { recursive: true });
  const tmpFile = `${stateFile}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tmpFile, stateFile);
}

const args = process.argv.slice(2);
const stateFile = process.env.FAKE_GH_STATE_FILE;

const fake = stateFile && existsSync(stateFile)
  ? createFakeGitHub({ initialState: JSON.parse(readFileSync(stateFile, 'utf8')) as FakeGitHubSerializedState })
  : createFakeGitHub();

const inputIdx = args.indexOf('--input');
const usesStdin = inputIdx !== -1 && args[inputIdx + 1] === '-';
const input = usesStdin ? readStdinAll() : undefined;

const result = fake.ghRunner(args, { input });

if (stateFile) {
  saveStateAtomic(stateFile, fake.exportState());
}

const pauseOnMutation = process.env.FAKE_GH_PAUSE_ON_MUTATION;
if (pauseOnMutation && usesStdin && input) {
  let queryText = '';
  try {
    const parsed = JSON.parse(input) as { query?: unknown };
    if (typeof parsed.query === 'string') queryText = parsed.query;
  } catch {
    queryText = '';
  }
  const mutationPattern = new RegExp(`\\b${pauseOnMutation.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  if (mutationPattern.test(queryText)) {
    const readyMarker = process.env.FAKE_GH_READY_MARKER;
    if (readyMarker) {
      mkdirSync(dirname(readyMarker), { recursive: true });
      const tmpMarker = `${readyMarker}.tmp.${process.pid}`;
      writeFileSync(tmpMarker, `paused:${pauseOnMutation}:${process.pid}\n`, 'utf8');
      renameSync(tmpMarker, readyMarker);
    }
    // Wait until killed by SIGTERM/SIGKILL (no stdout emitted before kill).
    setInterval(() => {}, 60_000);
  } else {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.exitCode ?? (result.ok ? 0 : 1));
  }
} else {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode ?? (result.ok ? 0 : 1));
}
