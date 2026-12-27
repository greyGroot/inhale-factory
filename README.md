# inhale-factory

BREATH-01 is a Fwdays exercise in producing and independently checking a breathing calculator. Use Node 24+. The runner uses the Node standard library. `npm ci` installs Vitest for checking the runner itself.

## Run the factory

```sh
node factory.mjs prepare
node factory.mjs approve --prepared PREPARATION_ID --by 'Serhii Rumiantsev'
node factory.mjs run --prepared PREPARATION_ID --target /path/to/inhale
node factory.mjs replay --from LIVE_RUN_ID
```

Review both case files before recording approval. `prepare` prints their location. `run` creates a child worktree at the frozen base, checks the known defect, and builds and checks up to two candidates. It saves the independent review when available. `replay` checks saved snapshots without calling a model.

Live runs use the installed and authenticated harnesses in `factory.config.json`. Pass `--config` to select a different run configuration. The optional `FACTORY_CLAUDE_BIN`, `FACTORY_CODEX_BIN`, and `FACTORY_AGY_BIN` environment variables select local CLI paths. Create an empty `STOP` file here to stop the active local process. Read `index.html` or `run.json` from the printed run directory.

The child worktree and the factory directory provide logical separation. Only the task card and public checker are staged for the builder. Holdout output stays in the factory’s ignored run directory until publication. Serhii reviews the evidence and decides release.
