# Decisions — fix/nan-larger-models-2026-11-17

Decision log for this unit. The frozen decisions live in the unit doc's
`## Log`; this file carries the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-01 | The ledger lives in `docs/fix/nan-larger-models-2026-11-17/` (topic directory) instead of an issue directory. | An `issue-<n>-…` directory (rejected: no issue exists for this change); no ledger at all (rejected: `/aw-local-apply` §5 requires the planning ledgers before the first line of code). | `/aw-local-apply` S1–S6; repo precedent (`docs/fix/issue-35-…`, `docs/fix/issue-40-…`) for the ledger shape only |
| D-02 | Ship as PATCH `1.5.6`. | MINOR `1.6.0` (rejected: the version policy aligns MAJOR.MINOR with the verified pi release line, which is 1.5.1; MINOR is reserved for a pi minor realign); no bump (rejected: AGENTS.md requires a bump in the same PR, and CI publishes only on a version change, so S3's "necesitamos lanzar una nueva versión" would not happen). | AGENTS.md version policy + S3 |
| D-03 | `gemma4` keeps models.dev's 32,768 max output; the docs' 65,536 is not adopted. | Take docs/pi's 65,536 (rejected: https://nan.builders/docs/opencode states `limit.output` is "a client-side budget rather than a server cap", and models.dev's vendor limit is 32,768 — raising it risks a hard 400 on every request, the issue #20 failure mode). | PE-008, out-of-scope note in the SPEC |
| D-04 | `xhigh`/`max` are declared in `reasoningEffortValues` where the docs document them, but no identity `thinkingLevelMap` entries are added. | Add `{ xhigh: "xhigh", max: "max" }` so pi-ai's `getSupportedThinkingLevels` exposes those levels (rejected for this change: it changes every model's picker, not just the new ones; recorded as a follow-up). | S3 scope; `getSupportedThinkingLevels` in pi-ai 1.5.1 only offers `xhigh`/`max` when the map declares them |
| D-05 | No live gateway probe. | Probe `qwen4-max`/`hy4-flash` reasoning behaviour (rejected: the docs state every value this change encodes, and AGENTS.md gates live probes on permission + a token budget). | AGENTS.md "Live NaN API during diagnosis" |
| D-06 | Pin catalog `cost` to 0 in the generator (`NAN_CATALOG_COST`) instead of adopting the USD prices models.dev started publishing for provider `nan` on 2026-11-17. | Adopt models.dev's numbers (rejected: it changes a user-visible accounting surface nobody asked about, and it would make pi present a derived estimate as real money for a credit-based gateway); add five per-model `cost: 0` overrides (rejected: five copies of one decision). | Differential check vs base `d8c9339`; NaN bills credits (1 credit ≈ 0.026 €), `/nan-usage` is the real consumption surface |
| D-07 | Add identity `xhigh`/`max` entries for the eight models whose docs declare the full ladder (owner instruction, 2026-11-17: "Metelo dentro de pr #42"). | Leave the picker at `high` (rejected: the owner asked for it, and on `qwen3.6`/`gemma4` the documented 32,768-token cap becomes unreachable); add them for every reasoning model including `hy4`/`hy4-flash`/`qwen3.8-max` (rejected: their docs document only the off switch, so advertising deeper levels would invent capability); map `mimo`'s `xhigh` to `"max"` (rejected as equivalent noise — the gateway normalizes it and identity keeps the catalog honest about what is sent). | Frozen pi-ai behaviour (opt-in levels), docs/models 2026-11-17 ladders, owner instruction |

## Path protection records

`test/larger-models-2026-11-17.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/larger-models-2026-11-17.test.ts | P1 | 2026-11-17 | execute-phase | The unit's acceptance suite: S1, S3, S5 and S6 freeze the two new ids and the documented limits, S3 freezes the wire contract (reasoning_effort / max_completion_tokens). It was written before the implementation and failed 25 of 28 cases on the unmodified tree, which is the RED receipt.
approval | test/larger-models-2026-11-17.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S4 ("Utiliza el comando /aw-local-apply para aplicar los cambios") plus S3 ("verifiques ... que los parámetros de contexto y demás, estén bien") authorize applying this change, which mandates its acceptance suite.
justification | test/generated-catalog.test.ts | P1 | 2026-11-17 | execute-phase | Its catalog-set and per-model pins encode the pre-change values (11 ids, hy4 32,768, glm5.3 text+image with off=low, kimi/qwen3.8-max/deepseek-v4-pro 32,768). S1/S3/S5/S6 change exactly those values, so the pins move to the documented ones; no assertion is dropped, relaxed or skipped, and the structural guards (provenance notes, no-fabrication) stay untouched.
approval | test/generated-catalog.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S1+S6 (the NaN docs are the parameters to apply), S3 ("que los parámetros de contexto y demás, estén bien"), S4 (apply it); the pinned values cannot be corrected without moving their assertions.
justification | test/fetch-models.test.ts | P1 | 2026-11-17 | execute-phase | Pins the merge output for glm5.3 (text+image, off=low) and the flat 32,768 maxTokens for the four 2026-11-10 larger models. S1/S3/S6 replace both with the documented values; the placeholder, non-chat and live-merge invariants in the same file stay untouched.
approval | test/fetch-models.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S1+S3+S6 (documented parameters must be correct) and S4 (apply it).
justification | test/issue-16-thinking-level-map.test.ts | P1 | 2026-11-17 | execute-phase | Two pins move: `deepseek-v4-flash reasoningEffortValues === ["none"]` becomes the documented ladder (the measured `none`-only suppression is unchanged and still proven by the same suite's wire test), and the "non-adjustable model sends no reasoning_effort" case is re-pointed from qwen3.8-flash — which the 2026-11-17 docs make switchable off — to kimi-k3.1-pro, which the docs keep out of the contract. The off-map and wire assertions that make up issue #16 are untouched.
approval | test/issue-16-thinking-level-map.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S3+S6: qwen3.8-flash documents `none` as its off switch, so leaving it as the non-adjustable example would freeze a stale claim.
justification | test/issue-19-stale-catalog-overlay.test.ts | P1 | 2026-11-17 | execute-phase | The stale-store overlay test asserts what the generated catalog supplies for glm5.3 (input text+image, off=low). S6 changes glm5.3 to text-only with off=minimal, so the assertion moves with it; the overlay invariant (store decides ids, catalog decides capabilities) is what the test proves and it is unchanged.
approval | test/issue-19-stale-catalog-overlay.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S1+S3+S6 and S4.
justification | test/issue-34-max-completion-tokens.test.ts | P1 | 2026-11-17 | execute-phase | Its "every other catalog model keeps max_tokens" control hard-coded scope = one model; S6 documents `qwen3.8-max` with the same max_tokens-bounds-only-the-answer behaviour, so the control now names the documented set {qwen3.8-flash, qwen3.8-max} and still fails on any third model. The #34 tripwire assertions are untouched.
approval | test/issue-34-max-completion-tokens.test.ts | P1 | 2026-11-17 | human-owner | Owner instruction S1+S3+S6 (docs/models, 2026-11-17) and S4. The docs state qwen3.8-max's max_tokens bounds only the visible answer, which is the issue #34 quota failure mode.
```
