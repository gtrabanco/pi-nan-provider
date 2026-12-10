# External verify — issue #65

2026-12-08 (full verdict; no prior `EXTERNAL VERIFY` receipt existed for this unit)

Note on binding: verification started at head `12a691b`; three docs-only commits
(`67dab32`, `32c8133`, `38748a5` — session-close entries appending to
`docs/LOGS.md`, no `src/`/`test/`/`AGENTS.md` change, unit ledgers untouched)
landed mid-run. Every command below was re-run against the final bound head
`38748a5`; `git diff 12a691b..38748a5 --stat` = `docs/LOGS.md | 58 +` only, so
the verified code bytes are identical.

```text
EXTERNAL VERIFY — base: ccc0793 · head: 38748a5
Blockers: 0
Advisories: 3 —
  1. src/provider-factory.ts:373 — `const overlayMap = …;	const midConvoSink = …`
     jammed onto one line (plus a stray double blank line before the
     `createNanCompatibleProvider` doc comment). Formatting defect introduced by
     the change; no behavior impact (both statements still execute in order).
     Smallest action: split back into two lines.
  2. src/fetch-models.ts:688 (`isCatalogCurrent` fast path in `applyOverlay`) —
     cross-provider live-caps window: if `liveCapabilities` is already populated
     when a provider is created in the same module instance, that provider's
     first reads serve snapshot limits instead of the endpoint limits (base
     served the endpoint values through the read-time overlay). Harness
     reproducer (both trees in mktemp scratch, injected fetch, no network):
     `setLiveCapabilities([{id:"glm5.3",contextWindow:300000,maxTokens:111000}])`
     → `createNanCompatibleProvider` → first read: head glm5.3 =
     1,048,576/131,072 (snapshot), base = 300,000/111,000 (endpoint); converges
     after the provider's own successful refresh. Why advisory: unreachable in
     documented host flows — pi's extension loader re-imports the module fresh
     on every reload/session switch (`dist/core/extensions/loader.js`
     `moduleCache: false` + generation-bumped `extensionCache`), and all
     providers of one load are created before any `fetchModels` runs, so caps are
     always empty at provider creation; the input is harness-only, transient by
     construction, and only observable when endpoint caps differ from the
     snapshot. Change-caused (base side proven), stability check quiet on all
     other scenarios.
  3. docs/fix/issue-65-served-set-pipeline/planning-evidence.md:9 (PE-005) —
     states the pre-change chain order as `applyOverlay →
     applyMidConvoSystemSetting → policy`; base code was `applyOverlay → policy
     → applyMidConvoSystemSetting` (`midConvo(policy(applyOverlay(…)))`,
     origin/main `src/provider-factory.ts`). No behavioral consequence: the strip
     touches only `headers` and the kill-switch only `compat`, so the two stages
     commute — confirmed by an independent composer-vs-true-base-chain probe
     (6 gate/env/live-caps variants, all `equal: true`). Ledger prose
     misdescription only; smallest action: correct the row order.
Sibling sweep: clean — no surviving comment/doc asserts per-model resolution or
  the old chain as current truth (`midConvo(policy(…))` survives only as the
  acceptance test's reference implementation; the new composer doc marks the old
  behavior as "used to"; AGENTS.md #19/#58 bullets and the README read-time
  overlay rows remain accurate at head; AGENTS.md and docs/LOGS.md diffs are
  pure additions — no removed/rewritten sentence, no lost qualifier, no flipped
  modality; removed src comments' substance survives in the composer doc and
  attribution.ts).
Completeness: S1–S17 resolved (S13 superseded by S15 — recorded disposition in
  SPEC; S16 discharged via issue #73 — recorded; S17 fact). Obligations O1–O10
  all `verified`, every validator re-run green here: unit suite 24 pass/0 fail/
  63 expect; `bun test` → 720 pass/0 fail/3934 expect/52 files (base archive at
  ccc0793: 696/0/3871/51, head's suite RED there — `SyntaxError: Export named
  'createServedSetComposer' not found`); `bun run typecheck` exit 0;
  `rg -c "withLiveCaps|applyLiveCapabilities" src/provider-factory.ts` no output
  (exit 1); `rg -n 'if \(!all\) return \[\]' src/provider-factory.ts` → line 229;
  version `1.8.3`, no `package.json`/`CHANGELOG.md`/`README*` in
  `git diff --name-only origin/main...HEAD`; O6 suites 55 pass/0 fail/380 expect
  and `live-model-capabilities` 15 pass/0 fail/37 expect. Independent probes
  beyond the shipped tests: base-vs-head lifecycle differential (fresh read,
  stale restore of 4 entry kinds incl. image/non-chat drop/uncatalogued, network
  refresh with differing caps, gate off, env 0/1/unset, caps raise/reset —
  byte-identical content except advisory 2), composer-vs-true-base-chain over a
  mixed set (6 variants, all equal), resolution counts 1/1 then 2/2 over a
  16-model set, identity `getModels()` across healthy reads (base false / head
  true — the requested S10 change).
Spot check: bun test test/issue-65-served-set-pipeline.test.ts → match (24 pass /
  0 fail / 63 expect, identical to the SPEC Evidence row; full `bun test` and
  typecheck also reproduced their reported numbers exactly)
Verdict: VERIFIED
```
