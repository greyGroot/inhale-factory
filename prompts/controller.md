# Controller · deterministic Node and Vitest

Given the frozen card, reviewed public and holdout cases, and a candidate, check STOP and enforce the configured timeout and two-attempt limit. Run the same independent checks for the defective fixture and the builder candidate. Compare returned values and error types with the expected results. For live runs, launch each model with its assigned prompt and inputs.

Write JSON and HTML evidence with candidate and contract fingerprints, the base commit, check results, verdict, and model cost when known. Emit `ACCEPTED` only after all required checks pass, `REJECTED` for a demonstrated contract mismatch, or `NOT_EARNED` when a stop, limit, or execution failure prevents a decision. Leave release at `WAIT_FOR_HUMAN`.
