# Decisions — qwen4-35b-a3b (December 2026 catalog model)

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-Q4-01 | The model enters as a **manual-only entry** (`MANUAL_ONLY_MODEL_IDS` + `MANUAL_OVERRIDES`), not through models.dev. | Wait for models.dev provider `nan` to publish it. | The docs (2026-12-04) and the live `GET /v1/models` (2026-12-04) both list it; models.dev provider `nan` does not. Without an entry the live merge would hand it the 128K/4K placeholder and pi would compact at ~100K of a 262K window. |
| D-Q4-02 | `contextWindow` 262,144 and `maxTokens` 65,536. | Adopt the 1M/262K values some third-party models.dev rows publish. | The NaN card says "262K token context" and "Max answer 65,536 tokens", and the reasoning section says the answer is capped at 65,536 tokens including reasoning. Those rows describe other deployments of the open-weight model. |
| D-Q4-03 | `supportsMidConvoSystemMessages` stays on the **catalog default (true)**. | Pin `false` until a large-scale probe runs. | The 2026-12-04 live probe (issue #58 §2 battery, 8 calls: ~3k-char and ~90k-char heads) answered 200 in place with cached prompt tokens 512/624 (small) and 17,152/17,318 (large) against COLLAPSE's 256/624 and 17,152/17,318 — accepted and never worse. |
| D-Q4-04 | Version **1.8.2** (PATCH). | MINOR. | The version policy reserves MINOR for tracking pi's release line; catalog additions ship as PATCH (same as 1.5.6). |
| D-Q4-05 | Only the chain-of-thought off switch is declared: `reasoningEffortValues: ["none"]`, `thinkingLevelMap: { off: "none" }`. | Declare the full `none`…`max` ladder. | The docs keep this model out of the effort table ("not in the table below yet") and document only that `reasoning_effort: none` turns reasoning off, so no steering level has a source. |

## Path-protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-58-mid-convo-system.test.ts | P1 | 2026-12-04 | execute-phase | New catalog model qwen4-35b-a3b: the ON list gains the id, the catalog count moves 13 -> 14 and the note-provenance check gets a per-id probe-date map (its own probe ran 2026-12-04). Every existing assertion is preserved; none relaxed, skipped or deleted.
justification | test/larger-models-2026-11-17.test.ts | P1 | 2026-12-04 | execute-phase | New live-merge assertion for qwen4-35b-a3b: the id resolves to its documented 262,144/65,536 entry with the off map and the ON compat flag instead of the 128K/4K placeholder. The existing qwen4-max/hy4-flash case is untouched.
```
