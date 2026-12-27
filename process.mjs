import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const DEFAULT_OUTPUT_LIMIT_BYTES = 1024 * 1024;
const STOP_CHECK_INTERVAL_MS = 100;
const TERMINATION_GRACE_MS = 750;

export function stopRequested(stopFile) {
  return stopFile !== undefined && existsSync(stopFile);
}

export async function runProcess(command, args, { cwd, input = '', env = process.env,
  timeoutMs, stopFile, maxOutputBytes = DEFAULT_OUTPUT_LIMIT_BYTES } = {}) {
  const started = Date.now();
  const outcome = (status, exitCode, stdout = '', stderr = '') => ({
    status, exitCode, stdout, stderr, ms: Date.now() - started,
  });
  if (stopRequested(stopFile)) return outcome('stopped', null);

  return new Promise((done) => {
    const separateProcessGroup = process.platform !== 'win32';
    const child = spawn(command, args, {
      cwd, env, shell: false, detached: separateProcessGroup, windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const stdout = [];
    const stderr = [];
    let status;
    let size = 0;
    let killTimer;

    function signal(name) {
      if (!child.pid) return;
      try {
        if (separateProcessGroup) process.kill(-child.pid, name);
        else child.kill(name);
      } catch (error) {
        if (error.code !== 'ESRCH') child.kill(name);
      }
    }

    function stop(reason) {
      if (status) return;
      status = reason;
      signal('SIGTERM');
      killTimer = setTimeout(() => signal('SIGKILL'), TERMINATION_GRACE_MS);
    }

    function capture(chunks, data) {
      size += data.length;
      if (size <= maxOutputBytes) chunks.push(data);
      else stop('output-limit');
    }

    const timeout = setTimeout(() => stop('timeout'), timeoutMs);
    const watch = stopFile && setInterval(() => {
      if (stopRequested(stopFile)) stop('stopped');
    }, STOP_CHECK_INTERVAL_MS);
    child.stdout.on('data', (data) => capture(stdout, data));
    child.stderr.on('data', (data) => capture(stderr, data));
    child.stdin.on('error', () => {});
    child.on('error', (error) => { status ??= error.code === 'ENOENT' ? 'unavailable' : 'failed'; });
    child.on('close', (code) => {
      if (killTimer) signal('SIGKILL');
      clearTimeout(timeout);
      clearTimeout(killTimer);
      clearInterval(watch);
      done(outcome(status ?? (stopRequested(stopFile) ? 'stopped' : 'completed'), code,
        Buffer.concat(stdout).toString('utf8'), Buffer.concat(stderr).toString('utf8')));
    });
    child.stdin.end(input);
  });
}
