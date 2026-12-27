import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { adapters, launchRole } from './adapters.mjs';
import { checkCandidate, MAX_CHECK_TIMEOUT_MS, validateCases } from './checks.mjs';
import { runProcess, stopRequested } from './process.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const roleNames = ['planner', 'testAuthor', 'builder', 'reviewer'];
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
const hashFile = (path) => digest(readFileSync(path));
const positiveAtMost = (value, ceiling) => Number.isInteger(value) && value > 0 && value <= ceiling;
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const rolesFile = 'factory.config.json';
const controllerFiles = ['factory.mjs', 'adapters.mjs', 'checks.mjs', 'probe.mjs', 'process.mjs'];
const maxRunLimits = { modelMs: 300_000, checkMs: MAX_CHECK_TIMEOUT_MS, buildAttempts: 2 };
const BUILDER_INPUT_DIR = '.worktrees/breath-01-input';
const GIT_DIFF_FOUND_CHANGES = 1;
const CANDIDATE_LIMIT_BYTES = 128 * 1024;

function loadConfig(path) {
  const { limits, roles } = readJson(path);
  const effectiveLimits = {};
  for (const [name, maximum] of Object.entries(maxRunLimits)) {
    const value = limits?.[name];
    if (!positiveAtMost(value, maximum)) throw new Error(`${name} must be a positive integer at most ${maximum}`);
    effectiveLimits[name] = value;
  }
  const effectiveRoles = {};
  for (const name of roleNames) {
    const { harness, model, effort, prompt } = roles?.[name] ?? {};
    if (!Object.hasOwn(adapters, harness) || typeof model !== 'string' || !/^[a-zA-Z0-9._:/-]+$/.test(model) ||
        !['low', 'medium', 'high', 'xhigh', 'max'].includes(effort) || !/^prompts\/[a-z0-9-]+\.md$/.test(prompt)) {
      throw new Error(`Invalid config for role ${name}`);
    }
    effectiveRoles[name] = { harness, model, effort, prompt };
  }
  return { limits: effectiveLimits, roles: effectiveRoles };
}

function loadContract() {
  const directory = join(root, 'domain');
  const card = readFileSync(join(directory, 'task.md'), 'utf8');
  const manifest = readJson(join(directory, 'manifest.json'));
  if (!/^[A-Z0-9-]+$/.test(manifest.id) || typeof manifest.owner !== 'string' || !manifest.owner ||
      !/^[a-f0-9]{40}$/.test(manifest.baseCommit) || !/^[a-z0-9-]+\.(?:ts|mjs)$/.test(manifest.defectFile) ||
      !/^(?:[a-z0-9-]+\/)+[a-z0-9-]+\.(?:ts|mjs)$/.test(manifest.targetFile) ||
      !/^[a-zA-Z_$][\w$]*$/.test(manifest.exportName) ||
      ![manifest.id, manifest.owner, manifest.baseCommit, manifest.targetFile, manifest.exportName].every((value) => card.includes(value))) {
    throw new Error('Domain manifest must match the task card');
  }
  return { ...manifest, card, sha256: digest(card), manifestSha256: hashFile(join(directory, 'manifest.json')) };
}

function runPath(store, id) {
  if (!idPattern.test(id ?? '')) throw new Error('Supply a run ID printed by the factory');
  return join(store, id);
}

function startRun(mode, store, config, contract) {
  const id = randomUUID();
  const dir = runPath(store, id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeJson(join(dir, rolesFile), config);
  writeFileSync(join(dir, 'task.md'), contract.card, { flag: 'wx' });
  return { dir, report: {
    id, mode, task: contract.id, baseCommit: contract.baseCommit, started: new Date().toISOString(),
    contractSha256: contract.sha256, manifestSha256: contract.manifestSha256,
    controllerSha256: Object.fromEntries(controllerFiles.map((name) => [name, hashFile(join(root, name))])),
    configSha256: hashFile(join(dir, rolesFile)), stages: [], candidates: [], release: 'WAIT_FOR_HUMAN',
  } };
}

function proposals(reason) {
  if (reason === 'stopped') return ['Inspect saved evidence, then remove STOP when ready for a new run.'];
  if (reason === 'timeout') return ['Inspect the timed-out stage and fix its setup or simplify the task before retrying.'];
  if (reason === 'unavailable') return ['Check that the selected CLI is installed, authenticated, and on PATH or configured by FACTORY_<HARNESS>_BIN.'];
  if (reason === 'fixture-did-not-prove-rejection') return ['Check that the holdout set catches the fixture and that the public set passes it.'];
  if (reason === 'unexpected-builder-changes') return ['Review the worktree diff and check that the builder changed only the file named in the task.'];
  if (reason === 'review-unavailable') return ['Run a fresh reviewer against the accepted snapshot and verify its fingerprint.'];
  if (reason?.endsWith('-mismatch')) return ['Review the failing suite counts and patch. Keep the approved cases fixed when starting a new run.'];
  return ['Inspect the failed stage and its configuration, then decide whether to start a new run.'];
}

function finish(run, verdict, reason) {
  run.report.verdict = verdict;
  run.report.finished = new Date().toISOString();
  if (reason) Object.assign(run.report, { reason, proposals: proposals(reason) });
  writeJson(join(run.dir, 'run.json'), run.report);
  writeFileSync(join(run.dir, 'index.html'), reportHtml(run.report), { flag: 'wx' });
  console.log(`${verdict} ${run.report.id} ${join(run.dir, 'index.html')}`);
  return verdict;
}

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function reportHtml(report) {
  const candidates = report.candidates.map(({ name, path, evidence, sha256, verdict, groups }) =>
    `<tr><td>${escape(name)}</td><td><a href="${escape(evidence)}">${escape(sha256.slice(0, 12))}</a> · <a href="${escape(path)}">source</a></td><td>${groups.map((group) => `${escape(group.name)} ${group.passed ?? '?'}/${group.total} (${group.ms} ms)`).join(' · ')}</td><td class="${escape(verdict)}">${escape(verdict)}</td></tr>`).join('');
  const stages = report.stages.map((stage) => `<li>${escape(stage.role ?? stage.name)} · ${escape(stage.status)} · ${stage.ms} ms · ${escape(stage.model ?? '')}</li>`).join('');
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escape(report.task)} · Factory run</title>
<style>body{background:#0a111a;color:#eef5ff;font:16px/1.5 system-ui;width:min(900px,92%);margin:5vh auto}a,.ACCEPTED{color:#50e5ab}.REJECTED{color:#ff8292}.NOT_EARNED{color:#ffca73}table{width:100%;text-align:left;border-collapse:collapse}th,td{padding:10px;border-bottom:1px solid #304050}code{overflow-wrap:anywhere}</style>
<main><h1>${escape(report.task)} · ${escape(report.mode)}</h1>
<p class="${escape(report.verdict)}">${escape(report.verdict)} · ${escape(report.release)}</p>
<p><a href="run.json">Run evidence</a> · <a href="factory.config.json">Effective configuration</a></p>
<table><thead><tr><th>Candidate</th><th>SHA-256</th><th>Checks</th><th>Verdict</th></tr></thead><tbody>${candidates}</tbody></table>
<ul>${stages}</ul>
${report.review?.path ? '<p><a href="review.md">Independent review</a></p>' : ''}
${report.stages.some((stage) => stage.role && stage.costUsd === null) ? '<p>Model cost unavailable.</p>' : ''}
<p>${escape(report.reason)}</p>
<ul>${(report.proposals ?? []).map((item) => `<li>${escape(item)}</li>`).join('')}</ul>
</main></html>\n`;
}

function storeCases(directory, cases) {
  const paths = { public: join(directory, 'public.json'), holdout: join(directory, 'holdout.json') };
  for (const name of Object.keys(paths)) writeJson(paths[name], cases[name]);
  return { public: hashFile(paths.public), holdout: hashFile(paths.holdout) };
}

function readCases(directory) {
  const publicBytes = readFileSync(join(directory, 'public.json'));
  const holdoutBytes = readFileSync(join(directory, 'holdout.json'));
  return { values: validateCases({ public: JSON.parse(publicBytes), holdout: JSON.parse(holdoutBytes) }),
    hashes: { public: digest(publicBytes), holdout: digest(holdoutBytes) } };
}

function matchesFrozenInputs(report, contract, caseHashes) {
  const { contractSha256, manifestSha256, cases } = report;
  const expected = { contractSha256: contract.sha256, manifestSha256: contract.manifestSha256, cases: caseHashes };
  return isDeepStrictEqual({ contractSha256, manifestSha256, cases }, expected);
}

function validatePrepared(store, prepared, contract) {
  const directory = runPath(store, prepared);
  const reportBytes = readFileSync(join(directory, 'run.json'));
  const report = JSON.parse(reportBytes);
  const cases = readCases(directory);
  const readyForApproval = report.mode === 'prepare' && report.verdict === 'AWAITING_APPROVAL';
  if (!readyForApproval || !matchesFrozenInputs(report, contract, cases.hashes)) {
    throw new Error('Prepared cases or contract have changed');
  }
  const draft = join(root, 'domain', 'cases', prepared);
  if (existsSync(draft) && !isDeepStrictEqual(readCases(draft).hashes, cases.hashes)) {
    throw new Error('Case files shown for review differ from the prepared run');
  }
  return { directory, cases, reportSha256: digest(reportBytes) };
}

function approvalScope(contract, preparedId, preparation) {
  return { by: contract.owner, prepared: preparedId, reportSha256: preparation.reportSha256,
    contractSha256: contract.sha256, cases: preparation.cases.hashes };
}

function requireApprovedPreparation(ctx, preparedId) {
  const preparation = validatePrepared(ctx.store, preparedId, ctx.contract);
  const { at, ...recordedScope } = readJson(join(preparation.directory, 'approval.json'));
  if (!isDeepStrictEqual(recordedScope, approvalScope(ctx.contract, preparedId, preparation))) {
    throw new Error('Case approval no longer matches the frozen inputs');
  }
  return preparation;
}

async function modelStep(ctx, run, name, context, cwd, writable = false) {
  const role = ctx.config.roles[name];
  const prompt = `${readFileSync(join(root, role.prompt), 'utf8')}\n\n${context}`;
  const directory = join(run.dir, `process-${run.report.stages.length + 1}`);
  mkdirSync(directory);
  const { message, ...result } = await launchRole(role, prompt, {
    cwd, directory, writable, timeoutMs: ctx.config.limits.modelMs, stopFile: ctx.stopFile,
  });
  run.report.stages.push({ role: name, ...role, started: new Date(Date.now() - result.ms).toISOString(),
    promptSha256: digest(prompt), ...result });
  return { message, ...result };
}

async function prepare(ctx, run) {
  const cwd = join(run.dir, 'test-author');
  mkdirSync(cwd);
  const response = await modelStep(ctx, run, 'testAuthor', `Frozen task card\n\n${ctx.contract.card}`, cwd);
  if (response.status !== 'completed') return finish(run, 'NOT_EARNED', response.status);
  const text = typeof response.message === 'string' ? response.message.trim() : JSON.stringify(response.message);
  const cases = validateCases(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')));
  run.report.cases = storeCases(run.dir, cases);
  const draft = join(root, 'domain', 'cases', run.report.id);
  mkdirSync(draft, { recursive: true, mode: 0o700 });
  for (const name of ['public.json', 'holdout.json']) copyFileSync(join(run.dir, name), join(draft, name));
  console.log(`Cases for approval: ${draft}`);
  return finish(run, 'AWAITING_APPROVAL');
}

function approve(ctx, options) {
  if (options.by !== ctx.contract.owner) throw new Error(`Record the owner explicitly with --by "${ctx.contract.owner}"`);
  const preparation = validatePrepared(ctx.store, options.prepared, ctx.contract);
  const scope = approvalScope(ctx.contract, options.prepared, preparation);
  writeJson(join(preparation.directory, 'approval.json'), { ...scope, at: new Date().toISOString() });
  console.log(`Approved ${options.prepared}`);
}

async function git(ctx, directory, args, { acceptedExitCodes = [0] } = {}) {
  const result = await runProcess('git', args, { cwd: directory, timeoutMs: ctx.config.limits.checkMs, stopFile: ctx.stopFile });
  if (result.status !== 'completed') throw new Error(`Git ${args[0]}: ${result.status}`, { cause: result.status });
  if (!acceptedExitCodes.includes(result.exitCode)) throw new Error(`Git ${args[0]}: ${result.stderr.trim() || `exit ${result.exitCode}`}`);
  return result.stdout;
}

function snapshot(ctx, run, name, source) {
  const info = lstatSync(source);
  if (!info.isFile() || info.size > CANDIDATE_LIMIT_BYTES) throw new Error('Candidate must be a regular file within 128 KiB');
  const path = `${name}${ctx.contract.targetFile.endsWith('.ts') ? '.ts' : '.mjs'}`;
  const destination = join(run.dir, path);
  writeFileSync(destination, readFileSync(source), { flag: 'wx' });
  return { name, path, sha256: hashFile(destination) };
}

async function evaluate(ctx, run, artifact, cases) {
  const candidate = join(run.dir, artifact.path);
  const result = await checkCandidate({ candidate, exportName: ctx.contract.exportName,
    cases, timeoutMs: ctx.config.limits.checkMs, stopFile: ctx.stopFile });
  if (hashFile(candidate) !== artifact.sha256) throw new Error('Candidate snapshot changed during evaluation');
  const evidence = `${artifact.name}.json`;
  const evaluation = { ...artifact, ...result, evidence };
  writeJson(join(run.dir, evidence), { runId: run.report.id, task: run.report.task, baseCommit: run.report.baseCommit,
    contractSha256: run.report.contractSha256, configSha256: run.report.configSha256,
    controllerSha256: run.report.controllerSha256, cases: run.report.cases, checked: new Date().toISOString(),
    release: run.report.release, ...evaluation });
  run.report.candidates.push(evaluation);
  for (const group of result.groups) run.report.stages.push({ ...group, name: `${artifact.name}/${group.name}` });
  return evaluation;
}

async function makeBuilderWorktree(ctx, run, target, cases) {
  const directory = join(resolve(target), '.worktrees', `${ctx.contract.id.toLowerCase()}-${run.report.id}`);
  await git(ctx, resolve(target), ['worktree', 'add', '--detach', directory, ctx.contract.baseCommit]);
  const inputs = join(directory, BUILDER_INPUT_DIR);
  mkdirSync(inputs, { recursive: true });
  writeFileSync(join(inputs, 'task.md'), ctx.contract.card);
  writeJson(join(inputs, 'public.json'), cases.public);
  for (const file of ['checks.mjs', 'probe.mjs', 'process.mjs']) copyFileSync(join(root, file), join(inputs, file));
  run.report.builderWorktree = directory;
  return directory;
}

async function evaluateSubmission(ctx, run, directory, attempt, cases) {
  const source = join(directory, ctx.contract.targetFile);
  const head = (await git(ctx, directory, ['rev-parse', 'HEAD'])).trim();
  const changed = (await git(ctx, directory, ['status', '--porcelain=v1', '--untracked-files=all'])).trim();
  if (head !== ctx.contract.baseCommit || changed !== `?? ${ctx.contract.targetFile}`) {
    return { verdict: 'NOT_EARNED', reason: 'unexpected-builder-changes', groups: [] };
  }
  const artifact = snapshot(ctx, run, `attempt-${attempt}`, source);
  const patch = await git(ctx, directory, ['diff', '--no-index', '--', '/dev/null', ctx.contract.targetFile], {
    acceptedExitCodes: [0, GIT_DIFF_FOUND_CHANGES],
  });
  if (hashFile(source) !== artifact.sha256) throw new Error('Candidate changed while capturing its patch');
  artifact.patch = `attempt-${attempt}.diff`;
  writeFileSync(join(run.dir, artifact.patch), patch, { flag: 'wx' });
  artifact.patchSha256 = digest(patch);
  return evaluate(ctx, run, artifact, cases);
}

async function review(ctx, run, accepted) {
  const cwd = join(run.dir, 'review-input');
  mkdirSync(cwd);
  for (const file of ['task.md', accepted.path, accepted.patch]) copyFileSync(join(run.dir, file), join(cwd, file));
  writeJson(join(cwd, 'evidence.json'), { contractSha256: ctx.contract.sha256, baseCommit: ctx.contract.baseCommit, ...accepted });
  const response = await modelStep(ctx, run, 'reviewer',
    `Review task.md, ${accepted.path}, ${accepted.patch}, and evidence.json in this directory.`, cwd);
  if (response.status !== 'completed' || typeof response.message !== 'string' || !response.message.includes(accepted.sha256)) {
    run.report.review = { status: response.status === 'completed' ? 'unverified' : response.status };
    return 'review-unavailable';
  }
  writeFileSync(join(run.dir, 'review.md'), response.message, { flag: 'wx' });
  run.report.review = { status: 'recorded', path: 'review.md', sha256: hashFile(join(run.dir, 'review.md')) };
}

async function live(ctx, run, options) {
  if (!options.target) throw new Error('Specify the inhale checkout with --target');
  const prepared = requireApprovedPreparation(ctx, options.prepared);
  run.report.prepared = { id: options.prepared, sha256: prepared.reportSha256 };
  const cases = prepared.cases.values;
  run.report.cases = storeCases(run.dir, cases);
  const fixture = snapshot(ctx, run, 'fixture', join(root, 'domain', ctx.contract.defectFile));
  const defective = await evaluate(ctx, run, fixture, cases);
  if (defective.verdict === 'NOT_EARNED') return finish(run, 'NOT_EARNED', defective.reason);
  if (defective.reason !== 'holdout-mismatch') return finish(run, 'NOT_EARNED', 'fixture-did-not-prove-rejection');

  const directory = await makeBuilderWorktree(ctx, run, options.target, cases);
  const publicCommand = `node ${BUILDER_INPUT_DIR}/checks.mjs ${ctx.contract.targetFile} ${ctx.contract.exportName} ${BUILDER_INPUT_DIR}/public.json`;
  let last = { verdict: 'NOT_EARNED', reason: 'builder-unavailable' };
  for (let attempt = 1; attempt <= ctx.config.limits.buildAttempts; attempt++) {
    const previous = last.groups?.map(({ name, passed, total }) => `${name} ${passed ?? '?'}/${total}`).join(', ');
    const response = await modelStep(ctx, run, 'builder', `Read ${BUILDER_INPUT_DIR}/task.md and public.json in that same directory.\nPublic check: ${publicCommand}${previous ? `\nPrevious verdict: ${last.verdict}. ${previous}` : ''}`, directory, true);
    if (response.status !== 'completed') return finish(run, 'NOT_EARNED', response.status);
    last = await evaluateSubmission(ctx, run, directory, attempt, cases);
    if (last.verdict === 'ACCEPTED') return finish(run, 'ACCEPTED', await review(ctx, run, last));
    if (last.verdict === 'NOT_EARNED') return finish(run, last.verdict, last.reason);
  }
  return finish(run, last.verdict, last.reason);
}

async function replay(ctx, run, source) {
  const directory = runPath(ctx.store, source);
  const original = readJson(join(directory, 'run.json'));
  const cases = readCases(directory);
  if (!matchesFrozenInputs(original, ctx.contract, cases.hashes)) {
    throw new Error('Replay inputs differ from the recorded evidence');
  }
  run.report.sourceRun = source;
  run.report.cases = storeCases(run.dir, cases.values);
  const versions = [original.candidates.find((item) => item.name === 'fixture'),
    original.candidates.find((item) => item.verdict === 'ACCEPTED')];
  if (versions.some((item) => !item || item.path !== basename(item.path))) throw new Error('Replay requires both candidate snapshots');
  for (const version of versions) {
    const file = join(directory, version.path);
    if (hashFile(file) !== version.sha256) throw new Error('Replay candidate SHA-256 differs');
    const artifact = snapshot(ctx, run, version.name, file);
    const result = await evaluate(ctx, run, artifact, cases.values);
    if (result.verdict !== version.verdict) return finish(run, 'NOT_EARNED', result.reason ?? 'replay-mismatch');
  }
  return finish(run, 'REPRODUCED');
}

async function main() {
  const { positionals: [mode], values } = parseArgs({ allowPositionals: true, options: {
    config: { type: 'string' }, store: { type: 'string' }, prepared: { type: 'string' }, by: { type: 'string' },
    target: { type: 'string' }, from: { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help || !['prepare', 'approve', 'run', 'replay'].includes(mode)) {
    console.log('node factory.mjs prepare | approve --prepared ID --by NAME | run --prepared ID --target PATH | replay --from ID [--config FILE] [--store PATH]');
    return values.help ? 0 : 1;
  }
  const ctx = { config: loadConfig(resolve(values.config ?? join(root, rolesFile))),
    contract: loadContract(), store: resolve(values.store ?? join(root, 'runs')), stopFile: join(root, 'STOP') };
  if (mode === 'approve') {
    approve(ctx, values);
    return 0;
  }
  const run = startRun(mode, ctx.store, ctx.config, ctx.contract);
  let verdict;
  try {
    if (stopRequested(ctx.stopFile)) verdict = finish(run, 'NOT_EARNED', 'stopped');
    else if (mode === 'prepare') verdict = await prepare(ctx, run);
    else if (mode === 'run') verdict = await live(ctx, run, values);
    else verdict = await replay(ctx, run, values.from);
  } catch (error) {
    run.report.error = error.message;
    const reason = typeof error.cause === 'string' ? error.cause : stopRequested(ctx.stopFile) ? 'stopped' : 'execution-error';
    verdict = finish(run, 'NOT_EARNED', reason);
    console.error(error.message);
  }
  return ['ACCEPTED', 'AWAITING_APPROVAL', 'REPRODUCED'].includes(verdict) ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
