# BREATH-01 · Calculate breathing practice timing

Requirement version is **v1**. Serhii Rumiantsev approved and froze this contract on 2026-12-27. The verified `greyGroot/inhale` base is `dfd80b81d550df646077d780e14aef39b8c6e64d`.

Add `calculateBreathingTiming(requestedMinutes: number, secondsPerUnit: number)` in `src/features/breathing/domain/calculate-breathing-timing.ts`. This pure TypeScript function provides the values for a future settings preview. The ticket covers the initial practice calculation only and excludes preparation, the add-minute action, and app integration.

- Accept whole requested minutes from 1 through 30 and seconds per unit from 1 through 10 in half-second steps, endpoints included. Throw `RangeError` for inputs outside that contract, including non-finite values and values of other types.
- Return `{ phaseSeconds, cycleSeconds, cycleCount, practiceSeconds }`. `phaseSeconds` is a four-number tuple in order: inhale, hold after inhale, exhale, hold after exhale. Apply the 1:2:1:2 ratio and sum the phases for `cycleSeconds`.
- Use the smallest positive whole cycle count that reaches the requested practice time. A duration that already fits whole cycles stays exact.
- Public example: `calculateBreathingTiming(5, 3)` returns `{ phaseSeconds: [3, 6, 3, 6], cycleSeconds: 18, cycleCount: 17, practiceSeconds: 306 }`.
- Acceptance requires agreement with the public and independent holdout cases, using exact comparison for result values and checking the error type for invalid inputs. The controller reports the verdict for the tested candidate, and the owner decides release.

In the target repository, `docs/features/mindful-breathing/product-decisions.md` and `docs/features/mindful-breathing/ux-flows.md` establish rhythm and rounding. `docs/adr/0005-organize-features-with-clean-architecture.md` establishes the pure domain boundary. The approved settings form's whole-minute step is visible in `prototype-glass/app.js`.
