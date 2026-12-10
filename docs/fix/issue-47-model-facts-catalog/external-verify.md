# Issue #47 — external verification receipts

## 2026-11-23

EXTERNAL VERIFY — base: 3005c3ed607bf530a8ab5657791f5ef9f7067295 · head: 8b28deaacb7c96dbcbf43fff5e38f08813a7f18d
Blockers: 0
Advisories: 4 — (1) src/model-facts-core.ts:143 comment says "NaN does not publish" rate limits, but https://nan.builders/docs/models has a "Rate limits" section (60 rpm/key, per-model concurrency 7/10 or 5; fetched 2026-11-23) — comment-only, the S18/C15 rule (field stays out) holds; smallest action: reword to "excluded by decision (S18)". (2) docs/fix/issue-47-model-facts-catalog/planning-evidence.md:5 (PE-001) quotes "Tool calling (function calling)" for deepseek-v4-flash, whose card bullet reads only "Tool calling" — value openai-tools still correct (not XML); evidence wording only. (3) docs/fix/issue-47-model-facts-catalog/planning-evidence.md:10 (PE-006) says the Billing row reads "credits" for the other seven, but gemma4 and qwen3.6 cards carry no Billing row — credit-standard is still supported by "Paid from your credits like every other chat model" plus exactly six "credits · larger model" rows; evidence wording only. (4) src/model-facts-core.ts:75 NAN_FACT_SOURCES is not runtime-frozen (NAN_MODEL_FACTS_META freezes the top level only), so a consumer can rewrite the citation table — outside O2's enumeration and README's record-scoped "deep-frozen" claim; smallest action: Object.freeze(NAN_FACT_SOURCES).
Sibling sweep: clean — the only lines the change removed are the two `version-1.6.0` badges and `package.json` "version"; no surviving `version-1.6.0` badge, no surviving prose asserting the facts live only in README, no `model-facts.json` mention anywhere.
Completeness: S1–S23 resolved (C1–C20; S21 research disposition, S22 owner answer A dated 2026-11-23, S23 scope-note disposition, all in SPEC.md); O1–O14 all `verified` with validators re-run green here.
Spot check: `bun test test/issue-47-model-facts.test.ts` → 52 pass / 0 fail / 822 expect → match (also `bun test` → 529 pass / 0 fail / 3007 expect / 41 files and `bun run typecheck` → exit 0, both matching the Evidence rows; base `3005c3e` scratch copy → 477 pass / 0 fail / 2185 expect / 40 files, typecheck exit 0)
Verdict: VERIFIED

Verification notes (auditable trail):

- Declared commands re-run on head: `bun test` → 529 pass / 0 fail / 3007 expect / 41 files;
  `bun run typecheck` → exit 0; `bun test test/issue-47-model-facts.test.ts` → 52 pass / 0 fail /
  822 expect; `bash -c '! rg -q "model-facts.json" package.json scripts src'` → exit 0;
  C20 rg pair → exit 0; README heading-level diff → exit 0; badges and `package.json` both 1.6.1.
- Base side proved in `mktemp -d` scratch (tree extracted with `git archive 3005c3e`, node_modules
  symlinked): 477 pass / 0 fail / 2185 expect / 40 files, typecheck exit 0 — the delta is exactly
  the 52 new tests in one new file; no base test touched (file-set diff of the change: 12 files,
  only `test/issue-47-model-facts.test.ts` added under `test/`).
- 48 independent probes derived from the S# wording (not the change's own corpus), run read-only
  against the package entry with `fetch` stubbed to throw: export surface (S19), 13 keys = catalog
  ids, deep-freeze + mutation attempts (S20), forbidden policy/Model-plumbing keys (S4/S18),
  carried cells == generated catalog one-for-one (S7/S8/S9), full value matrix for toolCalling (S10),
  maxTokensSemantics (S11), thinkingBudget (S12), coldCeilingTokens + NAN_ENDPOINT_FACTS (S13),
  cacheMode (S14), billingClass (S15), parallelToolCalls (S16), structuredOutput (S17),
  provenance closed-set + citation resolution + unmeasured-sourced-none (S5), no non-chat id (C17),
  no network during import (S6), JSON round-trip (S20), README example values — all 48 passed.
- External doc ground truth fetched directly (curl, no gateway probe): docs models page —
  "Tool calling (XML format)" on exactly qwen3.8-flash/gemma4/qwen3.6 (3 hits), "credits · larger
  model" exactly 6 hits on the six declared ids, capping section names qwen3.6/gemma4/qwen3.8-flash
  as the hard-cap trio and "not honoured on this model" sits in the qwen3.8-max reasoning paragraph,
  structured-output prose ("use qwen3.6 or gemma4", "the GLM models accept json_object") sits inside
  the deepseek-v4-flash card as the `docs-cross-model` citation says, kimi/deepseek-v4-pro/hy4/mimo/
  qwen3.8-flash/qwen3.8-max cards carry no structured-output bullet; model-guide rates table
  "The 11 models" publishes input+cache rates for exactly the eleven `automatic` ids (qwen3.6 and
  gema4 absent), and `prompt_cache_key` appears in neither page (no opt-in documented).
- Mutation paths: the change's only mutating command (`bun run generate-models`, modified by this
  unit) was run **only** in `mktemp -d` scratch — exit 0 with `model-facts catalog validated
  (13 models)`, regenerated diff vs the committed catalog = `fetchedAt` + models.dev renamed
  `extras.family` values only (no capability value), committed catalog untouched; O11 guard repro in
  scratch: one declaration key renamed → exit 1 naming both sides (`hy4-flash: catalog model has no
  facts declaration…` / `hy4-flash-removed-for-guard-check: declared … but absent from the catalog`),
  catalog byte-identical before/after. Live tree `git status` clean throughout; nothing committed,
  pushed, branched, or edited outside this receipt.
