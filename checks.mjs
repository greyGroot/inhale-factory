import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { runProcess } from './process.mjs';

const probe = fileURLToPath(new URL('./probe.mjs', import.meta.url));
const MAX_CASES_PER_GROUP = 30;
const PROBE_OUTPUT_LIMIT_BYTES = 64 * 1024;
export const MAX_CHECK_TIMEOUT_MS = 30_000;

export function validateCases({ public: publicCases, holdout }) {
  const groups = [publicCases, holdout];
  if (groups.some((group) => !Array.isArray(group) || !group.length || group.length > MAX_CASES_PER_GROUP)) {
    throw new Error(`Expected 1–${MAX_CASES_PER_GROUP} cases in each of the public and holdout groups`);
  }
  const allCases = groups.flat();
  const ids = new Set();
  const inputs = new Set();
  for (const test of allCases) {
    const idIsValid = /^[a-z][a-z0-9-]{1,63}$/.test(test?.id ?? '');
    const [expectation, extraField] = Object.keys(test?.expected ?? {});
    const expectsError = expectation === 'error' && typeof test.expected.error === 'string';
    const expectationIsValid = extraField === undefined && (expectation === 'value' || expectsError);
    if (!idIsValid || !Array.isArray(test.args) || !expectationIsValid) {
      throw new Error('Each case needs an id, args array, and one expected value or error');
    }
    for (const value of test.args) {
      if (value && Object.hasOwn(value, '$number') &&
          (Object.keys(value).length !== 1 || !['NaN', 'Infinity', '-Infinity'].includes(value.$number))) {
        throw new Error('Invalid special number in case arguments');
      }
    }
    const input = JSON.stringify(test.args);
    if (ids.has(test.id) || inputs.has(input)) throw new Error('Case ids and inputs must be unique across both groups');
    ids.add(test.id);
    inputs.add(input);
  }
  return { public: publicCases, holdout };
}

export async function checkGroup({ candidate, exportName, name, cases, timeoutMs, stopFile }) {
  const execution = await runProcess(process.execPath, ['--permission', `--allow-fs-read=${probe}`,
    `--allow-fs-read=${candidate}`, probe, candidate, exportName], {
    input: JSON.stringify(cases.map((test) => test.args)), timeoutMs, stopFile, env: {}, maxOutputBytes: PROBE_OUTPUT_LIMIT_BYTES,
  });
  const group = { name, status: execution.status, passed: null, total: cases.length, ms: execution.ms, failed: [] };
  if (execution.status !== 'completed') return group;

  let actual;
  try { actual = JSON.parse(execution.stdout); } catch {}
  if (execution.exitCode !== 0 || !Array.isArray(actual) || actual.length !== cases.length) {
    return { ...group, status: 'invalid-result' };
  }
  const failed = cases.flatMap((test, index) => isDeepStrictEqual(test.expected, actual[index]) ? [] : [test.id]);
  return { ...group, passed: cases.length - failed.length, failed };
}

export async function checkCandidate({ candidate, exportName, cases, timeoutMs, stopFile }) {
  const groups = [];
  for (const name of ['public', 'holdout']) {
    const group = await checkGroup({ candidate, exportName, name, cases: cases[name], timeoutMs, stopFile });
    groups.push(group);
    if (group.status !== 'completed') return { verdict: 'NOT_EARNED', groups, reason: group.status };
    if (group.passed !== group.total) return { verdict: 'REJECTED', groups, reason: `${name}-mismatch` };
  }
  return { verdict: 'ACCEPTED', groups };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [candidate, exportName, casesFile] = process.argv.slice(2);
  const result = await checkGroup({ candidate: resolve(candidate), exportName, name: 'public',
    cases: JSON.parse(readFileSync(casesFile, 'utf8')), timeoutMs: MAX_CHECK_TIMEOUT_MS });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = Number(result.passed !== result.total);
}
