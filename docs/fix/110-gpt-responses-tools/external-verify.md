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
