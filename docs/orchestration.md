# BREATH-01 orchestration

## What the workshop code does

[Project Factory](https://github.com/koldovsky/project-factory#how-to-use-it) uses a host agent skill to dispatch roles and coded workflows and gates to check their work. Its [review workflow](https://github.com/koldovsky/project-factory/blob/master/.claude/workflows/review-gate.js) calls the host agent API for parallel reviewers.

The workshop’s [executable factory guide](https://koldovsky.github.io/2026-crash-course-software-factories/pfn.html) shows a Node program that launches local Codex CLI or Claude Code. The [adapter](https://github.com/koldovsky/project-factory-next/blob/main/src/adapters.mjs) passes arguments and a prompt to a bounded subprocess. The [runner](https://github.com/koldovsky/project-factory-next/blob/main/src/runner.mjs) checks the frozen controls, runs the builder, independently evaluates the candidate, records evidence, and decides whether to retry.

## Homework flow

1. `node factory.mjs prepare` calls `agy` with the test-author prompt and `gemini-helium-high`. It validates the returned case data and presents it for your approval. The approval records the task and case hashes.
2. `node factory.mjs run` reads the approved hashes, checks the known-defect fixture, and launches Claude Code with the builder prompt from the pinned `inhale` child worktree. The script supplies the public cases, snapshots the expected changed file, and runs the same checks on that snapshot. On a failed check, it can send only suite counts and a verdict back to the builder within the attempt limit.
3. After the candidate passes, the script launches a new GPT 6.2 Sol High `codex exec` session with the frozen card, exact candidate, and check evidence. It saves the review and leaves the release decision to you. The planning role has already produced the frozen BREATH-01 card.
4. `node factory.mjs replay` repeats the independent checks on the saved defective and accepted code without any model account. Both modes use the same acceptance code and write version-bound JSON and HTML evidence.

## Per-run role configuration

Use one `factory.config.json` by default. Pass `--config <file>` to use a different role assignment for an experiment. The `roles` entries identify a harness, provider model ID, effort, and prompt. Planning can use the same assignment for future cards. BREATH-01 already has a frozen card.

```json
{
  "limits": { "modelMs": 300000, "checkMs": 30000, "buildAttempts": 2 },
  "roles": {
    "planner": { "harness": "codex", "model": "gpt-6.2-sol", "effort": "high", "prompt": "prompts/planner.md" },
    "testAuthor": { "harness": "agy", "model": "gemini-helium-high", "effort": "high", "prompt": "prompts/test-author.md" },
    "builder": { "harness": "claude", "model": "claude-haiku-5-5", "effort": "high", "prompt": "prompts/builder.md" },
    "reviewer": { "harness": "codex", "model": "gpt-6.2-sol", "effort": "high", "prompt": "prompts/reviewer.md" }
  }
}
```

Use Strategy to select a small adapter by `harness`. Each adapter translates the role settings into CLI arguments and decodes the CLI result. One `adapters.mjs` can hold the three functions. Swapping a supported CLI or model changes JSON. Adding a new CLI adds one adapter. The runner depends on the adapter contract, which is the dependency inversion principle in this design.

Validate the configuration before dispatch. The runner assigns the working directory and runs the process with `shell: false`, bounded output, and a timeout. The controller owns STOP, retries, acceptance, and evidence. If execution prevents the controller from reaching a verdict, record `NOT_EARNED`.

For every `prepare`, `run`, and `replay`, save the effective configuration as JSON with its SHA-256. The JSON report records each launched role’s harness, requested model and effort, prompt SHA-256, and CLI version and reported model when available. Link a live run to the approved case hashes and the preparation report that produced those cases. Credentials stay in the CLI’s authentication storage.

## Stop and run limits

An empty `STOP` file blocks new stages and cancels the active local subprocess when the runner sees it. If STOP or a timeout prevents acceptance checks from finishing, report `NOT_EARNED` and record the reason. A completed check that demonstrates a mismatch earns `REJECTED`.

Allow 300 seconds per model call and 30 seconds per check group. Start the builder at most twice per run, including the first attempt. The defective fixture is a controller check. Test preparation and clean-context review each get one call. On exhaustion, save the evidence and give Serhii concrete next steps based on the recorded failure so he can decide whether to start a new run.

Use local stand-in commands to verify STOP, timeout, and retry exhaustion before the first live run.

## Local preflight

The installed `agy` lists `gemini-helium-high` and has non-interactive print mode with JSON output. The installed Codex CLI supports `exec`, model and effort flags, and structured output.

The official Claude Code 2.1.358 package ran from a temporary directory. `claude auth status` reported an active Claude login. A [non-interactive smoke test](https://code.claude.com/docs/en/headless) with `--model claude-haiku-5-5 --effort high` exited successfully, returned the exact requested text, and reported `claude-haiku-5-5`. For live runs, point the Claude adapter at a local executable or install `claude` on PATH.
