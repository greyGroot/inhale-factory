# BREATH-01 reproduction

Run with Node.js 24 or newer from the repository root. The controller uses
the saved source and cases. It needs no model account or credentials.

```sh
node factory.mjs replay --store evidence/breath-01 \
  --from 3ccb3deb-087e-46bb-9891-dae52f99e18c
```

Expect exit code 0 and `REPRODUCED`. Open the `index.html` path printed by
the controller to see both verdicts. The command creates a new run directory
under `evidence/breath-01`.

Call the accepted function directly from the same directory.

```sh
node --input-type=module -e '
  import { calculateBreathingTiming } from "./evidence/breath-01/3ccb3deb-087e-46bb-9891-dae52f99e18c/attempt-1.ts";
  console.log(JSON.stringify(calculateBreathingTiming(1, 10)));
'
```

```json
{"phaseSeconds":[10,20,10,20],"cycleSeconds":60,"cycleCount":1,"practiceSeconds":60}
```

| Record | Files |
| --- | --- |
| Frozen inputs | [Task card](../../domain/task.md), [preparation report](1e45bc4d-b3bb-42d3-aaa8-2393b532ffec/run.json), [owner approval](1e45bc4d-b3bb-42d3-aaa8-2393b532ffec/approval.json) |
| Live run | [Run report](3ccb3deb-087e-46bb-9891-dae52f99e18c/run.json), [public cases](3ccb3deb-087e-46bb-9891-dae52f99e18c/public.json), [holdout cases](3ccb3deb-087e-46bb-9891-dae52f99e18c/holdout.json) |
| Rejected fixture | [Fixture report](3ccb3deb-087e-46bb-9891-dae52f99e18c/fixture.json), [source](3ccb3deb-087e-46bb-9891-dae52f99e18c/fixture.ts) |
| Accepted candidate | [Candidate report](3ccb3deb-087e-46bb-9891-dae52f99e18c/attempt-1.json), [source](3ccb3deb-087e-46bb-9891-dae52f99e18c/attempt-1.ts), [patch](3ccb3deb-087e-46bb-9891-dae52f99e18c/attempt-1.diff) |
| Independent review | [Review](3ccb3deb-087e-46bb-9891-dae52f99e18c/review.md), [input evidence](3ccb3deb-087e-46bb-9891-dae52f99e18c/review-input.json) |
| Saved model-free replay | [Replay report](701c4acb-02f8-4075-9b59-f714fcac550d/run.json), [dashboard](701c4acb-02f8-4075-9b59-f714fcac550d/index.html) |

The review input used the task card, candidate source and patch linked
above. The [evidence notes](../../docs/breath-01-evidence.md) record the
controller version gap, original report hashes, and release status.
