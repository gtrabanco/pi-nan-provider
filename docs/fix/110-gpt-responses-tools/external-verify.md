# External verify — issue #110 (`gpt-6.1-terra` effort-conditional chat tools + `/v1/responses` twins, release 1.10.3)

- base: `7b6e8b9` (`origin/main` @ 1.10.2), head: `86416d2` (branch
  `feat/110-gpt-tools-responses`)
- verifier run: 2026-12-15 (UTC), strictly read-only against the live tree; no commit,
  push, branch or forge mutation. The sole live-tree touch was C3's declared
  `bun run generate-models` idempotence loop (two consecutive runs; each delta was exactly
  the header `generated` stamp + `fetchedAt` line), after which the committed bytes were
  restored with `git checkout` — tree clean after, probe scripts in `/tmp` removed
- scope: full verdict, once — no prior `EXTERNAL VERIFY` receipt existed for this unit and
  no corrections landed since its receipts

```
EXTERNAL VERIFY — base: 7b6e8b9 · head: 86416d2
Blockers: 0
Advisories: 1
  1. src/provider-factory.ts:408 — `createProvider<"openai-completions" | "openai-responses">({ … })`
     carries a stray `// …` comment line inside the call's argument list (leftover of the
     diff move); cosmetic, zero runtime effect, `typecheck` clean. Smallest action: delete
     the line in the implementer's next batch. (Derives from the diff only; not a defect
     that reproduces, so it is an advisory, not a blocker.)
     APPLIED 2026-12-15: the line is deleted (one-line correction batch); full gate green
     after — `bun test` 1099 pass / 0 fail / 75 files, `bun run typecheck` exit 0;
     sibling sweep for the same comment class across `src/` + `scripts/` found zero other
     markers (the remaining bare `//` lines in the factory are prose paragraph separators).
Known: 0
  — nothing in this diff re-reports a recorded defect; the #101 delta receipt's
  `openai-tools-reasoning-only` "unused value" note (2026-12-14, advisory context) is now
  put into official use by terra's cell, superseded by PE-003, not re-opened. PE-007
  (the `/v1/responses` unmeasured surface) is honestly recorded in SPEC/notes/AGENTS
  with the maintainer as owner — standing, owned by the record, not recounted.
Sibling sweep: clean
  — no surviving mention of the removed `modelMustDropTools` boolean (0 hits); the kept
  `chatCompletionsToolsFor` survives only where the #101 suite pins it by contract
  (test/issue-101-tool-endpoints-precedence.test.ts, unchanged subject). terra's
  condition, the twins and the unmeasured cells are stated consistently across
  manual-overrides, model-facts, generated catalog, README.md, README.es.md (heading
  parity diff exit 0, badges 1.10.3 = package.json), CHANGELOG 1.10.3 and AGENTS.md.
Completeness: S1, S2, S3, S4 (evidence citation), S5 resolved — P1–P6 evidence rows hold;
  O1–O10 all `verified`, every named validator re-run green here (bun test 1099 pass /
  0 fail / 7257 expect / 75 files, 4.33 s; typecheck exit 0; unit-doc validate exit 0;
  targeted suites: issue-110 20/20, #101 + #47 + #8 + extension-load + pi-ai-1-5-1
  161 pass / 0 fail). No S# left without a task or disposition; no obligation row
  planned/in-progress/blank.
Spot check: bun test test/issue-110-gpt-tools-responses.test.ts → 20 pass / 0 fail
  (receipt's 20/20) → match. Full-gate replication also matched the receipt's figures.
Verdict: VERIFIED
```

Verifier probes beyond the shipped corpus (writer-independence, derived from the verbatim
S1/S2/C1/C4/C5 wording, run from `/tmp` scratch against the checked-out tree, no network,
removed after the run):

- S1 effort grid on hand-built terra payloads through `sanitizeOpenAICompatPayload` with
  `dropToolsUnlessEffortNone`: `none` keeps both `tools` and `tool_choice`;
  `low`/`medium`/`high`/`xhigh`/`max` drop both; field absent drops (C1's conservative
  reading). Empty-`tools`-array deletion still applies on the kept path (the #4 empty-tools
  contract survives the conditional).
- S2 policy grid through `chatCompletionsToolPolicyFor` with a live-capability batch:
  terra `drop-unless-effort-none`; sol/astra `drop`; glm5.4 (both endpoints) `keep`;
  uncatalogued responses-only id `drop`; ill-typed (`null`) and absent endpoint cells
  `keep` (tri-state survives).
- S2/S5 catalog: exactly the four twin ids, `api: "openai-responses"`, limits /
  `thinkingLevelMap` / `input` / `reasoning` byte-copied from their base entries;
  exactly one `toolsRequireEffortNone` pin (`gpt-6.1-terra`) and none on any twin.
- #110 loader contract (injected host): factory bound from the compat root export;
  `resolveSpecifier` failure, empty anchor resolution and a missing lazy export all raise
  `PiAiStreamingApiResolutionError` (the "missing lazy export" probe legitimately falls
  through to the `compat.js` candidate, which does export the factory — the loud case is a
  candidate that exports nothing anywhere); a candidate URL escaping the resolved package
  root is refused loudly. `openai-responses.lazy.js` exists on the pinned pi-ai 1.10.0.
- C5 availability: `mergeLiveWithGenerated` appends all four twins for live base ids
  (runtime `api` carried through to the served model, `thinkingLevelMap.off === "none"`
  preserved, `matched` includes them) and a twin disappears exactly when its base id is
  retired. Sanitizer is a structural no-op on a responses-shaped payload (no `messages`
  array) on the keep path, and `dropTools: true` still clears `tools`/`tool_choice`
  for models whose policy is the unconditional drop.

Dated note for the next run: the #59-style battery on the NaN gateway's `/v1/responses`
route (mid-convo system, stream-cut marker, usage/cache reporting, error shapes) remains
the standing owned gap (PE-007, maintainer); it bites nobody until the twins' compat is
refined, so it advances nothing in this unit today.

---

# Delta external verify — issue #110 correction batch (PR #114 + follow-up)

- date: 2026-12-15 (UTC), strictly read-only against the live tree; no commit, push,
  branch or forge mutation. The only live-tree write is this receipt append; the
  pre-existing untracked `docs/fix/112-responses-reasoning-status/external-verify.md`
  was left untouched. Generator idempotence was checked on a `git archive HEAD` copy
  in `mktemp -d` (scratch removed).
- base: `b206376` (`origin/main`, post-#112) · head: `74d62d5` (branch
  `fix/110-twin-model-id-and-cached-tool-pins`; code delta identical to `0dc20fc`,
  `74d62d5` is a log-only `docs/LOGS.md` commit that landed during the run)
- scope: delta verdict — corrections landed since the prior VERIFIED receipt
  (head `86416d2`), so the correction batch (commits `ecdbabc`, `797cd3f`, `0dc20fc`:
  `twinBaseId` rewrite, cached-catalog tool pins, openai-responses api guard,
  O11–O14 / PE-012) was re-verified against base/head and its ledgers; no prior
  blockers existed to re-check.

```
EXTERNAL VERIFY — base: b206376 · head: 74d62d5
Blockers: 2
  1. docs/fix/110-gpt-responses-tools/planning-obligations.md:12 (O3, status `verified`) +
     src/fetch-models.ts:707 — O3's stated outcome "a row silent on endpoints keeps tools"
     no longer reproduces. Reproducer: `resetLiveCapabilities()`, then
     `setLiveCapabilities([{ id: "gpt-6.1-terra", mode: "chat" }, { id: "gpt-6.1-sol", mode: "chat" },
     { id: "gpt-6-astra", mode: "chat" }])`, then `chatCompletionsToolPolicyFor(id)` →
     head: `drop-unless-effort-none` / `drop` / `drop`; base `b206376` (same probe on a
     `git archive origin/main` copy in mktemp): `keep` / `keep` / `keep`. Realistic input:
     the committed `test/fixtures/nan-models-wire-2026-12-11.json` carries those rows with
     no `function_calling_endpoints`; `chatCompletionsToolPolicyFor` now routes every
     `!endpoints` case (no row AND present-but-silent row) through
     `catalogFallbackToolPolicy`, while O12 scopes the fallback to "no live `/v1/models`
     row loaded". Smallest action: either scope the fallback to `!liveCapabilities.has(modelId)`
     (keep O3's silent-row contract) or, if the broader fallback is intended, record a dated
     supersession of O3 and flip its status/evidence.
  2. Sibling sweep old truth after the same fallback rewrite (all were true at base, false at
     head for the pinned ids): src/fetch-models.ts:648-649 (`keep — the row lists
     /v1/chat/completions, or publishes no list at all (unmeasured, the #101 fallback):
     tools go out untouched`); src/provider-factory.ts:159-160 (`A row that published no
     list is unmeasured, so tools stay.`); AGENTS.md:489 (`a row that publishes no list is
     unmeasured and keeps its tools`); test/issue-110-gpt-tools-responses.test.ts:189
     (title says `a silent row keeps tools` but the body probes only glm5.4/deepseek-v4-flash
     full rows, never a silent row). Smallest action: update those surfaces after deciding
     blocker 1 (and add a real silent-row assertion).
Advisories: 1
  1. docs/fix/110-gpt-responses-tools/decisions.md:21-42 — the correction batch changes the
     protected test file test/issue-101-tool-endpoints-precedence.test.ts (stale-cache probe
     moved to the unpinned deepseek-v4-flash) and test/issue-110-gpt-tools-responses.test.ts
     without adding a dated path-protection record for that move; only the SPEC evidence row
     mentions it. Why advisory: record/process gap, no runtime defect; `unit-doc validate`
     exits 0. Smallest action: append the dated path-protection row.
Known: 0 — PE-007 (unmeasured `/v1/responses` surface) stays recorded/owned (maintainer),
  not recounted; no new defect is owned by an existing receipt, issue, allowlist or fix row.
Sibling sweep: not clean — src/fetch-models.ts:648-649, src/provider-factory.ts:159-160,
  AGENTS.md:489, test/issue-110-gpt-tools-responses.test.ts:189 still assert the pre-#114
  "publishes no list → keeps tools" truth for pinned ids (blocker 2). Everything else clean:
  no surviving `modelMustDropTools`; CHANGELOG 1.10.2 entry is historical release text; README
  #101/#110 rows agree with the pinned policy (they are silent on the twin-id rewrite, not
  contradictory); twin notes/catalog carry twinBaseId for all four twins.
Completeness: S1–S5 resolved; O1–O2 and O4–O14 reproduce/none pending; O3 is `verified` but
  its stated silent-row outcome no longer reproduces (blocker 1). `unit-doc 110-gpt-responses-tools
  validate --json` → {"ok": true, "violations": []}.
Spot check: `bun test` → 1108 pass / 0 fail / 7316 expect / 76 files in 4.31 s (receipt's
  1108/0/7316/76) → match; `bun run typecheck` → exit 0 → match; `bun run generate-models`
  twice in a `mktemp -d` archive copy → exit 0 both, differs from committed file and from
  itself only in the generated/fetchedAt timestamp lines → match. Independent probes from
  O11/O12/O14 wording (rewrite before caller onPayload, no input mutation, non-twins
  byte-identical; cached pins terra/sol/astra + unmeasured keep; openai-responses guard on a
  patched live row) all passed except the O3 silent-row clause above.
Verdict: NEEDS-DECISION (2 open blockers)
```

2026-12-15 — delta verdict after PR #114 correction batch; next run re-checks only the
blockers above (O3 silent-row scope + the stale old-truth surfaces) and the delta diff.
