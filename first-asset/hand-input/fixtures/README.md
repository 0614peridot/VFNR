# fixtures

Recorded `HandFrame[]` from real devices, used to tune `src/core/config.ts` and as test data.

Record in the demo with remote DevTools: `recordHands(3)`, then save the logged JSON here as
`<gesture>-<device>.json`, for example `pinch-quest3.json`, `point-androidxr.json`, `palmup-quest3.json`.

Empty for now — tests use the synthetic hands in `tests/fake-hand.ts` until real recordings exist.
