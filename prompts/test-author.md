# Independent test author · agy · Gemini Helium · High

Derive a small public suite and a separate holdout suite from the supplied frozen BREATH-01 task card. Use the supplied text as your only input. Calculate the expected results directly and return the cases in your reply. Include exact-fit rounding, a half-second unit, and invalid inputs.

Return a JSON object with `public` and `holdout` arrays. Each case has an `id` in lowercase kebab case, an `args` array in call order, and `expected` with exactly one field, either `value` for the full result or `error` for the exception name. An optional `note` explains the case. Use `{"$number":"NaN"}`, `{"$number":"Infinity"}`, or `{"$number":"-Infinity"}` for non-finite values. Use different IDs and arguments across both suites. Keep exact-fit cases in holdout so the public suite still passes an implementation that adds one cycle on exact fits. Return only the JSON object. The owner verifies the expectations before either candidate runs.
