# External verify — issue #101 (consume `/v1/models` capability rows)

- base: `1f3dfba` (`origin/main` @ 1.9.4), head: `370db01` (branch `feat/101-live-capability-rows`)
- verifier run: 2026-12-11 (UTC), strictly read-only against the live tree (the only
  live-tree touch was the receipt's own `bun run generate-models` idempotency loop,
  restored with `git checkout` — `fetchedAt` alone differed from HEAD; tree clean after)

```
EXTERNAL VERIFY — base: 1f3dfba · head: 370db01
Blockers: 0
Advisories: 2
  1. AGENTS.md:402 — the 2026-12-04 verified-facts bullet inside the block this change
     edited still asserts "the endpoint always wins over the snapshot for those two
     limits — no pin exists", which MEASURED_PINS (src/fetch-models.ts:290) now
     contradicts. Not counted as a blocker: the same file's #101 bullet
     (AGENTS.md:428, "`mimo-v2.6-flash` is the one measured pin") states the new truth
     explicitly 26 lines below, and AGENTS.md is the repo's historical release record.
     Smallest action: one clause in the 2026-12-04 bullet pointing at the #101 pin.
  2. README.md:123 / README.es.md:123 (Features table, row 2) — still describes the
     live fetch as "`mode`, `max_input_tokens`, `max_output_tokens`" only. Nothing it
     says is now false (those fields do override the snapshot), but the capability-row
     consumption is documented only in the new row 88 block; row 2 undersells it.
     Smallest action: extend row 2's field list or cross-reference row 88.
Known: 2
  1. suite wall time — bun test measured 6.7–7.3 s foreground on this host at load
     ~9 (11.1 s at the verify window's peak). Already owned: issue-99 external-verify
     advisory A4 (2026-12-11) records the ≤5 s budget as host-load bound; not
     change-caused, not re-reported as a defect.
  2. `minimal` has no thinkingLevelMap entry on glm5.3-flash and mimo-v2.6-flash,
     whose 2026-12-11 acceptance ladders now publish `minimal`. Already owned:
     issue-99 external-verify advisory A1 + its scope decision (2026-12-11) — the fold
     covered only the seven #99 models and left pre-existing entries to their own
     units' provenance. This change did not create the gap; it only widened the
     ladders that expose it. Owner: a separate decision (#73/#16 provenance).
Sibling sweep: clean apart from advisories 1–2 — no surviving surface asserts the
  pre-#101 behaviour; the parseLiveRow header comment, README/AGENTS/CHANGELOG and
  the #73-family records all carry the new truth.
Completeness: S1–S9 implemented; S10–S12 out-of-scope frozen and pinned (O11 group
  green); S13 acceptance criteria reproduced below; D-101-01…07 respected — no open ids.
Spot check: bun test ./test/issue-99-seven-new-models.test.ts
  ./test/issue-58-mid-convo-system.test.ts → 62 pass / 0 fail (receipt O11: exit 0)
  → match. Also re-run O1's corpus: 40 pass / 0 fail. Gates agree with receipt O12
  (980 pass / 0 fail / 69 files; typecheck clean; version 1.10.0; badges 1+1;
  heading parity diff empty).
Verdict: VERIFIED
```

Verifier probes beyond the shipped corpus (writer-independence; all run in-process
via `listLiveModels` with an injected fetch, no network, removed after the run):

- Tri-state: `glm5.3-flash.supports_none_reasoning_effort: false` survives as
  `false`; `gpt-6.1-terra` (no `supports_*`) and `kimi-k3.1-pro` (`null`) carry no
  key; an ill-typed row (`supports_vision: "yes"`, `supports_reasoning: 1`,
  `reasoning_effort_levels: "none"`) yields no keys.
- `context_window` fallback (O2b): a row with only `context_window: 777777` parses it.
- `NON_CHAT_MODES` covers the six observed modes; synthetic
  `brand-new-image-model` / `brand-new-video-model` rows land in `nonChat`,
  never in the chat registry.
- mimo pin: merge (`mergeLiveWithGenerated`) and read-time overlay
  (`setLiveCapabilities` + `applyLiveCapabilities`) both serve 1,048,576 against the
  wire's 1,050,000; `MEASURED_PINS` confined to that one cell. (Note: the probe also
  confirmed `applyLiveCapabilities` requires both limits numeric before applying —
  pre-existing at base, unchanged.)
- Placeholders from the wire: a synthetic uncatalogued chat row yields
  `reasoning: true`, `input: ["text","image"]`, `name` from `display_name`, the
  wire window, `{ off: "none", xhigh, max }`; a `supports_none_reasoning_effort:
  false` row yields `off: "minimal"` with no opt-in entries; a ladder without the
  flag yields no map; a silent row stays reasoning-false/text-only/no-map.
- `supports_audio_input` parsed on mimo but projected nowhere into `input`.
- Snapshot: no model id added or removed vs base; the only capability movement is
  the three S7/S8 ladders/notes + the measured cells; `bun run generate-models`
  twice → file identical except `fetchedAt`.
- No AI stamp in the diff; tree clean at close.

---

# External verify (delta) — issue #101 addendum 2026-12-14 (`function_calling_endpoints` + precedence, release 1.10.2)

- base: `37319d9` (`origin/main` @ 1.10.1), head: `a9272c2` (branch
  `feat/101-function-calling-endpoints`)
- verifier run: 2026-12-14 (UTC), strictly read-only against the live tree (writer-independence
  probes ran from `/tmp` scratch against the checked-out tree via injected fetches only, no
  network; the sole live-tree touch was the receipt's own `bun run generate-models` idempotency
  loop, restored with `git checkout` — `fetchedAt` alone differed from HEAD; tree clean after)
- scope: delta verdict. Corrections since the 2026-12-11 receipt landed inside this same branch's
  addendum (O18–O24, S14–S16), so the VERIFIED verdict below covers the full unit as extended;
  the 2026-12-11 phase-A receipt's advisories are re-audited in Known 1 and Advisories 1

```
EXTERNAL VERIFY — base: 37319d9 · head: a9272c2
Blockers: 0
Advisories: 1
  1. AGENTS.md:575 — inside the verified-facts block this change edited, the older
     "Larger models" bullet still reads "`qwen3.8-max` gets `maxTokensField:
     `max_completion_tokens`" (2026-12-11 P8 wording), while the same file's #101
     addendum bullet (AGENTS.md:489) records the retirement explicitly. The stale
     clause sits ~86 lines above the bullet that corrects it; nothing executable
     reads AGENTS.md, so it is an advisory by the F-class rule (the sibling
     asserting the old truth is one the change itself touched and partially
     updated, not one the change missed). Smallest action: one clause in the
     Larger-models bullet marking the override retired with a pointer to the #101
     addendum bullet.
Known: 2
  1. (carried from the 2026-12-11 receipt, advisory 1 there) — AGENTS.md's
     2026-12-04 bullet asserting "no pin exists vs the endpoint-wins rule": the
     receipt's smallest action (one clause pointing at the #101 pin) is still
     unapplied. Still an advisory for the same reason: the #101 bullet 26 lines
     below states the new truth explicitly.
  2. suite wall time on a loaded host — budget already owned: issue-99 external-verify
     advisory A4 (2026-12-11). This run measured 3.71 s foreground at low load, inside
     budget; record kept for the next loaded-host run.
Sibling sweep: clean apart from Advisories 1 and Known 1 — no surviving surface
  asserts the old truth. terra is `responses-only` and the Claude trio
  `structuredOutput: false` everywhere current (manual-overrides, model-facts,
  generated catalog, README EN/ES, AGENTS.md, CHANGELOG); `max_completion_tokens`
  survives only (a) as the sanitizer mechanism retained for a `models.json`
  opt-in (intended, O19/O21), (b) in dated historical records (CHANGELOG 1.5.3–
  1.9.5 entries, docs/LOGS.md session fragments) whose falsity today is stated by
  the same records' newer entries, and (c) the `openai-tools-reasoning-only`
  union value, now unused by any model but pinned by issue-47's data-shape test
  as part of the closed value set — silence, not an assertion.
Completeness: S1–S13 resolved (phase-A receipt) + S14–S16 resolved here:
  C10–C14 reproduced this run — endpoints tri-state (28 rows / 21 with the field,
  absent/empty/ill-typed carry no key, mixed list keeps string members);
  tools-less serving (payload drops tools+tool_choice only for rows excluding
  `/v1/chat/completions`, silent rows keep tools, wrap holds on a tool history);
  precedence ladder (null/absent inert on both merge and read paths; `false`
  wins on limits/reasoning/input/mid-convo/ladder; identity kept when nothing
  differs; mimo pin still beats the wire); qwen3.8-max on classic `max_tokens`
  with the opt-in mechanism proven live in the corpus; facts cells moved with
  dated provenance (`live-models` 2026-12-14, `nan-73-answers` for the #73 item 4
  answer). Out-of-scope surface (S10–S12, frozen group) still green. All 24
  obligation rows `verified`, every validator re-run green here; PE-101-01…18
  anchors hold (PE-101-16 re-proven on pi-ai 1.10.0: no tools-unsupported flag).
Spot check: bun test ./test/issue-99-seven-new-models.test.ts
  ./test/issue-58-mid-convo-system.test.ts → 62 pass / 0 fail (receipt O20/O21:
  62 pass) → match. Full gates: 1063 pass / 0 fail / 74 files, 3.71 s;
  typecheck clean; generate-models idempotent (only fetchedAt); heading parity
  diff empty; version 1.10.2 with badges 1+1.
Verdict: VERIFIED
```

Verifier probes beyond the shipped corpus (writer-independence; all from `/tmp`
scratch via injected fetch, no network, removed after the run):

- S15's own validation hook, run verbatim from the comment's wording: the merge
  ignores a `null` wire cell while adopting a `false` wire cell for the same
  field, without touching the catalog value — pass on both `supports_vision`
  (merge path) and `thinkingLevelMap` (read path, silent row deep-equals the
  catalog on every S15 surface).
- D-101-14's discussed scope: a payload with a full tool history (assistant
  toolCall + toolResult messages) to a `/v1/responses`-only row loses
  `tools`/`tool_choice` and keeps the history — no history rewrite, exactly as
  the decision states.
- D-101-17's delta reproduced from wording: fed the 2026-12-14 fixture, glm5.4's
  served `off` moves `low` → `minimal` with the wire's
  `supports_none_reasoning_effort: false` while `xhigh`/`max` identity entries
  widen the map and `minimal` keeps its card-applied `low` — 4 movement count
  confirmed (glm5.4, gpt-6-astra, gpt-6.1-sol, Claude trio).
- Sanitizer discipline: `dropTools` absent or `false` never touches
  `tools`/`tool_choice`; with `true` only those two keys are deleted (stream/
  `max_tokens`/everything else untouched). The pre-existing empty-`tools: []`
  delete is a separate branch (unchanged base behavior — advisory-class at
  worst, not change-caused).
- Read-path identity: a silent row returns the caller's object (issue #65
  allocation-free guarantee preserved through the new `applyWireCapabilities`
  copy-on-write).
- `resolveCatalog` over the frozen 2026-12-14 fixture: 21 chat models served,
  7 non-chat ids, none escaping.
- Claude trio keeps tools (`["/v1/chat/completions","/v1/messages"]` includes
  the route pi speaks); non-chat rows answer from their own row but cannot land
  on a chat model (`applyLiveCapabilities`' mode guard).
- No AI stamp in the delta diff; tree clean at close.

### Advisory folded 2026-12-14 (post-receipt)

Advisory 1 (AGENTS.md:575, stale "`qwen3.8-max` gets `maxTokensField`"
clause): folded — the Larger-models bullet now reads "`qwen3.8-max` carried
`maxTokensField: "max_completion_tokens"` … **retired in package 1.10.2** on
NaN's 2026-12-14 answer … (issue #101 addendum, S16; see the 2026-12-14
addendum bullet above)". Gates re-run green after the edit: 1063 pass / 0 fail
/ 74 files (3.97 s), typecheck clean. Known 1 (the 2026-12-04 bullet, owned by
the 2026-12-11 receipt) is left to its owning surface.
