import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runProcess } from './process.mjs';

const VERSION_PROBE_TIMEOUT_MS = 5_000;
const VERSION_TEXT_LIMIT = 120;

function decodeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function printResult(stdout) {
  const result = decodeJson(stdout) ?? stdout.split('\n').map(decodeJson).findLast((item) => item && typeof item === 'object');
  const models = Object.keys(result?.modelUsage ?? {});
  return {
    message: result?.result ?? result?.response ?? result?.text ?? (result?.public && result?.holdout ? result : ''),
    reportedModels: models.length ? models : typeof result?.model === 'string' ? [result.model] : [],
    costUsd: null,
    reportedCostUsd: Number.isFinite(result?.total_cost_usd) ? result.total_cost_usd : null,
    providerStatus: typeof result?.status === 'string' ? result.status : null,
    outputFields: Object.keys(result ?? {}),
    failed: result?.is_error === true || Boolean(result?.error) ||
      (typeof result?.status === 'string' && !['success', 'completed', 'ok'].includes(result.status.toLowerCase())),
  };
}

export const adapters = {
  codex: {
    command: 'codex',
    invoke({ model, effort, prompt, writable, output }) {
      return {
        args: ['exec', '--model', model, '--effort', effort, '--sandbox', writable ? 'workspace-write' : 'read-only',
          '--ephemeral', '--no-read-memories', '--skip-git-repo-check', '--json', '-o', output, '-'],
        input: prompt,
      };
    },
    result(stdout, output) {
      const events = stdout.split('\n').map(decodeJson);
      const models = events.map((event) => event?.model).filter((model) => typeof model === 'string');
      let message = '';
      try { message = readFileSync(output, 'utf8'); } catch {}
      return { message, reportedModels: [...new Set(models)], costUsd: null };
    },
  },
  claude: {
    command: 'claude',
    invoke({ model, effort, prompt, writable }) {
      return {
        args: ['--print', '--model', model, '--effort', effort, '--output-format', 'json', '--input-format', 'text',
          '--restricted', '--strict-mcp-config', '--tools', writable ? 'Read,Edit,Write,Glob,Grep' : '',
          '--permission-mode', 'acceptEdits', '--no-session-persistence'],
        input: prompt,
      };
    },
    result: printResult,
  },
  agy: {
    command: 'agy',
    invoke({ model, effort, prompt, writable }) {
      return {
        args: ['--model', model, '--effort', effort, '--mode', writable ? 'accept-edits' : 'plan',
          '--sandbox', '--output-format', 'json', '--print', prompt],
      };
    },
    result: printResult,
  },
};

export async function launchRole(role, prompt, { cwd, directory, timeoutMs, stopFile, writable = false }) {
  const adapter = adapters[role.harness];
  const command = process.env[`FACTORY_${role.harness.toUpperCase()}_BIN`] ?? adapter.command;
  const output = join(directory, 'message.txt');
  const invocation = adapter.invoke({ ...role, prompt, writable, output });
  const versionResult = await runProcess(command, ['--version'], { cwd, timeoutMs: VERSION_PROBE_TIMEOUT_MS, stopFile });
  const versionText = versionResult.stdout.trim();
  const versionAvailable = versionResult.status === 'completed' && versionResult.exitCode === 0;
  const cliVersion = versionAvailable && versionText.length < VERSION_TEXT_LIMIT ? versionText : null;
  const result = await runProcess(command, invocation.args, { cwd, input: invocation.input, timeoutMs, stopFile });
  const completed = result.status === 'completed';
  const succeeded = completed && result.exitCode === 0;
  const decoded = succeeded
    ? adapter.result(result.stdout, output) : { message: '', reportedModels: [], costUsd: null };
  return {
    status: completed && (!succeeded || decoded.failed) ? 'failed' : result.status,
    exitCode: result.exitCode,
    ms: result.ms,
    cliVersion,
    reportedModels: decoded.reportedModels,
    costUsd: decoded.costUsd,
    reportedCostUsd: decoded.reportedCostUsd ?? null,
    providerStatus: decoded.providerStatus ?? null,
    outputFields: decoded.outputFields ?? [],
    stdoutBytes: Buffer.byteLength(result.stdout),
    message: decoded.message,
  };
}
