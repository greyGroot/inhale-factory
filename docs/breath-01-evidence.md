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
