# AGENTS.md

This repository runs the Fwdays BREATH-01 exercise against `greyGroot/inhale`. Use [the frozen task card](domain/task.md) for the product contract and base commit. Serhii Rumiantsev approves requirement changes and release.

- Use the prompts in `prompts/` with Codex for planning and fresh review, Claude Code for building, and `agy` for test authoring. The [orchestration design](docs/orchestration.md) describes how the Node runner launches roles and where the owner approves cases and release. Give the builder only the task card and public check materials.
- Review and freeze the controller’s public and holdout cases before the paired runs. Keep the holdout cases in the factory workspace until both runs finish, then publish them for reproduction. Separate worktrees provide logical separation.
- Keep the controller runnable with Node and Vitest alone. Run identical checks on the defective fixture and submitted candidate, record their exact fingerprints and verdicts, and mark unknown model costs as unavailable.
