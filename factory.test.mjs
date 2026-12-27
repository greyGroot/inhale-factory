import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { runProcess } from './process.mjs';

const directories = [];
const temporary = () => {
  const directory = mkdtempSync(join(tmpdir(), 'inhale-runner-test-'));
  directories.push(directory);
  return directory;
};

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

test('reports an active STOP and a process timeout separately', async () => {
  const stopFile = join(temporary(), 'STOP');
  const command = ['-e', 'setInterval(() => {}, 5000)'];
  const active = runProcess(process.execPath, command, { timeoutMs: 5000, stopFile });
  const stopTimer = setTimeout(() => writeFileSync(stopFile, ''), 150);
  try {
    expect((await active).status).toBe('stopped');
    expect((await runProcess(process.execPath, command, { timeoutMs: 50 })).status).toBe('timeout');
  } finally {
    clearTimeout(stopTimer);
  }
});

const cases = {
  public: [{ id: 'starter-example', args: [5, 3], expected: { value: {
    phaseSeconds: [3, 6, 3, 6], cycleSeconds: 18, cycleCount: 17, practiceSeconds: 306,
  } } }],
  holdout: [{ id: 'exact-fit', args: [1, 2], expected: { value: {
    phaseSeconds: [2, 4, 2, 4], cycleSeconds: 12, cycleCount: 5, practiceSeconds: 60,
  } } }],
};

function arrange() {
  const workspace = temporary();
  const factory = join(workspace, 'factory');
  const target = join(workspace, 'target');
  mkdirSync(factory);
  mkdirSync(target);
  for (const name of ['factory.mjs', 'process.mjs', 'checks.mjs', 'probe.mjs', 'adapters.mjs', 'factory.config.json', 'prompts']) {
    cpSync(name, join(factory, name), { recursive: true });
  }
  mkdirSync(join(factory, 'domain'));
  for (const name of ['manifest.json', 'known-defect.ts', 'task.md']) cpSync(join('domain', name), join(factory, 'domain', name));
  const git = (...args) => execFileSync('git', args, { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init');
  writeFileSync(join(target, '.gitignore'), '.worktrees/\n');
  git('add', '.gitignore');
  git('-c', 'user.name=Local Test', '-c', 'user.email=local@example.invalid', 'commit', '-m', 'Base');
  const head = git('rev-parse', 'HEAD').trim();
  const manifestPath = join(factory, 'domain', 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath));
  const cardPath = join(factory, 'domain', 'task.md');
  writeFileSync(cardPath, readFileSync(cardPath, 'utf8').replace(manifest.baseCommit, head));
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, baseCommit: head }));
  const fake = join(workspace, 'fake-agent');
  const defective = readFileSync(join(factory, 'domain', 'known-defect.ts'), 'utf8');
  writeFileSync(fake, `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fake 1.0'); process.exit(0); }
if (args.includes('exec')) {
  const evidence = JSON.parse(fs.readFileSync('evidence.json', 'utf8'));
  fs.writeFileSync(args[args.indexOf('-o') + 1], 'Reviewed ' + evidence.sha256);
} else if (args.includes('--restricted')) {
  const destination = ${JSON.stringify(manifest.targetFile)};
  const first = !fs.existsSync(destination);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const defective = ${JSON.stringify(defective)};
  fs.writeFileSync(destination, first || process.env.BREATH_TEST_STAY_DEFECTIVE
    ? defective : defective.replace('Math.floor(requestedMinutes * 60 / cycleSeconds) + 1', 'Math.ceil(requestedMinutes * 60 / cycleSeconds)'));
  console.log(JSON.stringify({ result: 'candidate written', modelUsage: { 'test-model': {} } }));
} else console.log(JSON.stringify({ response: ${JSON.stringify(JSON.stringify(cases))} }));
`, { mode: 0o700 });
  return { factory, target, env: { ...process.env, FACTORY_AGY_BIN: fake, FACTORY_CLAUDE_BIN: fake, FACTORY_CODEX_BIN: fake } };
}

test('requires approval, retries a contract mismatch, replays snapshots, and stops after two failures', async () => {
  const { factory, target, env } = arrange();
  const store = join(factory, 'runs');
  const invoke = (childEnv, ...args) => runProcess(process.execPath, ['factory.mjs', ...args], {
    cwd: factory, env: childEnv, timeoutMs: 20_000,
  });
  const reports = () => readdirSync(store).map((name) => JSON.parse(readFileSync(join(store, name, 'run.json'))));

  expect((await invoke(env, 'prepare')).exitCode).toBe(0);
  const prepared = reports()[0];
  expect(prepared.verdict).toBe('AWAITING_APPROVAL');
  const runArgs = ['run', '--prepared', prepared.id, '--target', target];
  const approvalArgs = ['approve', '--prepared', prepared.id, '--by', 'Serhii Rumiantsev'];
  expect((await invoke(env, ...runArgs)).exitCode).toBe(1);
  expect(reports().find((report) => report.mode === 'run').candidates).toEqual([]);

  const displayedPath = join(factory, 'domain', 'cases', prepared.id, 'public.json');
  const displayedCases = readFileSync(displayedPath, 'utf8');
  writeFileSync(displayedPath, displayedCases.replace('306', '307'));
  expect((await invoke(env, ...approvalArgs)).stderr).toContain('Case files shown for review differ');
  writeFileSync(displayedPath, displayedCases);
  expect((await invoke(env, ...approvalArgs)).exitCode).toBe(0);

  const approvalPath = join(store, prepared.id, 'approval.json');
  const approval = readFileSync(approvalPath, 'utf8');
  writeFileSync(approvalPath, approval.replace(prepared.cases.holdout, '0'.repeat(64)));
  expect((await invoke(env, ...runArgs)).stderr).toContain('Case approval no longer matches the frozen inputs');
  writeFileSync(approvalPath, approval);

  const live = await invoke(env, ...runArgs);
  expect(live.exitCode, live.stderr || live.stdout).toBe(0);
  const accepted = reports().find((report) => report.verdict === 'ACCEPTED');
  expect(accepted.candidates.map(({ verdict }) => verdict)).toEqual(['REJECTED', 'REJECTED', 'ACCEPTED']);
  expect(accepted.candidates[0].groups[1].failed).toEqual(['exact-fit']);
  expect(accepted.review.status).toBe('recorded');
  expect(accepted.stages.filter((stage) => stage.role === 'builder')).toHaveLength(2);
  const evidence = JSON.parse(readFileSync(join(store, accepted.id, 'attempt-2.json')));
  expect(evidence.sha256).toBe(accepted.candidates[2].sha256);
  expect(evidence.configSha256).toBe(accepted.configSha256);
  expect(readFileSync(join(store, accepted.id, 'index.html'), 'utf8').trimEnd().split('\n')).toHaveLength(15);

  const replay = await invoke({ ...env, FACTORY_CLAUDE_BIN: '/missing' }, 'replay', '--from', accepted.id);
  expect(replay.exitCode, replay.stderr || replay.stdout).toBe(0);
  expect(reports().find((report) => report.mode === 'replay').stages.every((stage) => !stage.role)).toBe(true);

  const exhausted = await invoke({ ...env, BREATH_TEST_STAY_DEFECTIVE: 'yes' }, ...runArgs);
  expect(exhausted.exitCode, exhausted.stderr || exhausted.stdout).toBe(1);
  const rejected = reports().find((report) => report.verdict === 'REJECTED');
  expect(rejected.stages.filter((stage) => stage.role === 'builder')).toHaveLength(2);
  expect(rejected.stages.some((stage) => stage.role === 'reviewer')).toBe(false);
  expect(rejected.proposals).toHaveLength(1);
}, 30_000);
