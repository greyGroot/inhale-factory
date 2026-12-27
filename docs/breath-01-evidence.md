# BREATH-01 evidence

The owner approved preparation
`1e45bc4d-b3bb-42d3-aaa8-2393b532ffec` and its task and case hashes.

Live run `3ccb3deb-087e-46bb-9891-dae52f99e18c` rejected fixture
`32a4256c5ebe00bbacbd3c7a9273caff51b1ceeaefff738e8e443f4260901179`
and accepted candidate
`8f279f3e482776de06c0ed9d9ac983a6e8775677dd7899b5200edc2397b010d6`.
The fixture passed 10/10 public and 11/15 holdout cases. The candidate
passed 10/10 public and 15/15 holdout cases.

Replay `e237b560-dbde-45f7-8e9e-83889f99d3e3` reproduced those results
with the same artifact, case, and controller hashes as the live run.

Four controller file hashes differ between preparation and the live run.
The live and replay hashes match the clean checkout at commit
`bcec511d766b6665711697558ad42fa5fabfe615`. Three older hashes match an
earlier local checkpoint; the exact preparation version of factory.mjs has
not been located. Replay does not explain every intervening change.

The saved reviewer report identifies the accepted candidate SHA above.
Acceptance of checks is not release approval. The owner decides release.

## Tracked replay

Replay [`701c4acb-02f8-4075-9b59-f714fcac550d`](../evidence/breath-01/701c4acb-02f8-4075-9b59-f714fcac550d/run.json)
ran from the tracked live evidence packet. It records the same source and
case hashes, case counts, and verdicts as the live run. The earlier replay
`e237b560-dbde-45f7-8e9e-83889f99d3e3` ran from the original local store.

The [reproduction guide](../evidence/breath-01/README.md) links the
preparation report, owner approval, live reports, reviewer inputs, and
tracked replay. The exact preparation version of `factory.mjs` remains
unavailable. The confirmed model cost is unavailable.

## Original evidence hashes

The original live report recorded a local builder worktree path. The
original independent review used local links to its inputs.

| Original file | SHA-256 |
| --- | --- |
| Live `run.json` | `1aca111a0f0f8c52533a47b0315526f5a3a8a1e86f34e306656f1334d52c0cbb` |
| Live `review.md` | `5fb9e798278374db5dae0ffeb7bf4934a13536dba4f65424ea4cf76044229228` |

The public live report omits the local path. The public review uses relative
links. The run report’s review hash identifies the saved original listed above.

## What the paired check demonstrated

The [fixture](../evidence/breath-01/3ccb3deb-087e-46bb-9891-dae52f99e18c/fixture.ts)
used `floor(target / cycle) + 1`. That adds one cycle when the target is
an exact multiple of the cycle. The [fixture report](../evidence/breath-01/3ccb3deb-087e-46bb-9891-dae52f99e18c/fixture.json)
records four failed holdout cases.

| Case ID | Failed rule |
| --- | --- |
| `exact-fit-min-unit` | Keep the exact duration at the minimum unit. |
| `exact-fit-single-cycle` | Return one cycle for a one-cycle target. |
| `exact-fit-half-second` | Keep the exact duration with a fractional unit. |
| `exact-fit-max-endpoints` | Keep the exact duration at the upper bounds. |

The live controller requires `holdout-mismatch` to proceed past the
fixture check. The four IDs above are observed results. The controller
does not enforce this exact list. The builder and controller use separate
worktrees for logical separation. The worktree boundary provides no OS
access control for the holdout files. See [the fixture gate](../factory.mjs#L289)
and [the acceptance report](../evidence/breath-01/3ccb3deb-087e-46bb-9891-dae52f99e18c/attempt-1.json).

Both artifact reports and the saved replay record the same SHA-256 values
for the case files and controller files.

| Shared input | SHA-256 |
| --- | --- |
| `public.json` | `83c5a9e46de67b73d725da406d21ae31dafd86799378d78adb4a9c0847348d97` |
| `holdout.json` | `1a8a1429004ef2b86bae2ff110e81b03b3e02a1d91a05f3acef2f691eb68b208` |
| `factory.mjs` | `6ca4ba71be519eddab931a390b3f2f8c70a621244d9a4631eda68c62279384b5` |
| `adapters.mjs` | `38dbf7a3684153534558135be423d5eb2449c67b587bec0af23e52ee06e379ac` |
| `checks.mjs` | `06e8a61edd783efb94b054481aea49b80e27b281c7012ffb11348f04e07f1745` |
| `probe.mjs` | `96be4f124ea226a7b2b31c130369d4d0791cbf31248dfc1000d269caebc157a7` |
| `process.mjs` | `fd6da1386b99fe915820aea40e78b4e4893abe256f012b820154d9551c0d0d61` |

The [preparation report](../evidence/breath-01/1e45bc4d-b3bb-42d3-aaa8-2393b532ffec/run.json)
records different hashes for `factory.mjs`, `adapters.mjs`, `checks.mjs`,
and `process.mjs`. The recorded live and replay controller hashes match.
Replay verifies the contract, manifest, cases, artifact hashes, and verdicts.
Controller hash equality is a comparison of the reports.

## Reproduce the saved checks

From the factory root with Node.js 24 or newer, run:

```sh
node factory.mjs replay --store evidence/breath-01 \
  --from 3ccb3deb-087e-46bb-9891-dae52f99e18c
```

The controller creates a new run and prints `REPRODUCED` and the new
`index.html` path. The [saved replay dashboard](../evidence/breath-01/701c4acb-02f8-4075-9b59-f714fcac550d/index.html)
belongs to the tracked run `701c4acb-02f8-4075-9b59-f714fcac550d`. A later
check from a local clone of the publication export also reproduced both
verdicts. The release flag remains `WAIT_FOR_HUMAN`.
