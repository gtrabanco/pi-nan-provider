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
