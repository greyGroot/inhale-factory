# inhale-factory

This Node.js factory runs the Fwdays BREATH-01 exercise against [Inhale](https://github.com/greyGroot/inhale). It checks a pure TypeScript breathing calculator against a frozen requirement, using the same public and holdout cases on a known-defective fixture and the submitted candidate. [Frozen task card](domain/task.md) · [Evidence and limitations](docs/breath-01-evidence.md)

## Reproduce the saved verdicts

Use Node.js 24 or later. From the root of a factory checkout that contains `evidence/breath-01`, run the following command. Replay needs no npm install, model account, or Inhale checkout.

```sh
node factory.mjs replay --store evidence/breath-01 \
  --from 3ccb3deb-087e-46bb-9891-dae52f99e18c
```

Expect `REPRODUCED`. Open the printed `index.html` for the new report. The fixture is rejected after passing 10/10 public and 11/15 holdout cases. The candidate is accepted after passing 10/10 public and 15/15 holdout cases. Replay writes a new directory under `evidence/breath-01`. [Evidence index and function example](evidence/breath-01/README.md)

## Check the runner

```sh
npm ci
npm run test:runner
```

## Start a live run

1. Clone Inhale beside the factory and confirm the frozen base is available locally.

   ```sh
   git clone https://github.com/greyGroot/inhale.git ../inhale
   git -C ../inhale cat-file -e 'dfd80b81d550df646077d780e14aef39b8c6e64d^{commit}'
   ```

2. Install and authenticate `agy`, `claude`, and `codex` for the roles in [factory.config.json](factory.config.json). Use `FACTORY_AGY_BIN`, `FACTORY_CLAUDE_BIN`, or `FACTORY_CODEX_BIN` to set executable paths. To use another role configuration, pass `--config /path/to/config.json` consistently across the run commands.
3. Run `node factory.mjs prepare`. Ask Serhii Rumiantsev to review the public and holdout JSON files in the printed directory. Use the preparation UUID in both commands below. Record approval only after Serhii approves those exact cases.

   ```sh
   node factory.mjs approve --prepared PREPARATION_ID --by 'Serhii Rumiantsev'
   node factory.mjs run --prepared PREPARATION_ID --target ../inhale
   ```

4. Open the printed `index.html` or the adjacent `run.json`. The controller checks the fixture, then gives Claude the task card and public checker in a child worktree at the frozen base. It evaluates up to two candidate snapshots and requests a fresh Codex review after a pass. The worktrees provide logical separation. Keep new holdout cases in the ignored factory run store until both artifacts have been checked.

Create an empty `STOP` file in the factory root to request cancellation. After the run exits, remove `STOP` before starting again. The default store is `runs/`. Replay a live run with `node factory.mjs replay --from LIVE_RUN_ID`. The owner decides release. [Orchestration and limits](docs/orchestration.md)

## Use an agent to operate the factory

Give a coordinator agent the [operator prompt](prompts/operator.md). For a workshop review, ask it to replay the published run.
