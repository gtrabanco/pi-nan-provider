---
name: model-catalog-facts
description: >
  Rules for changing this repository's NaN model catalog: where capability data
  may come from (live measurement, dated manual-overrides notes, the wire row —
  never inference), how MANUAL_OVERRIDES and LARGER_MODELS entries are made with
  provenance, the new-model checklist including the mid-conversation-system
  decision tree, tri-state live capability semantics, and the catalog
  regeneration gate. Use when adding, editing, re-verifying or removing a model,
  touching scripts/manual-overrides.ts, scripts/generate-models.ts, the model
  facts surface, or when a live-wire value diverges from the snapshot.
---

# Model catalog facts (NaN chat catalog)

The catalog is data, not code opinion. Every value in a served model entry must
trace to a source; an unsourced cell is a published lie to every pi session.
This page concentrates the catalog rules that the API-facts record spreads over
its per-issue files.

Three rules bound the page:

- **Measured, never remembered.** A limit, capability or auth flow enters only
  from a live measurement, a dated note in `scripts/manual-overrides.ts`, or the
  wire row of `GET /v1/models`. Absence of a measurement is never a value.
- **The wire beats the snapshot at serve time** (2026-12-14 precedence
  contract): a present, well-typed live value overrides `MANUAL_OVERRIDES`;
  `null`/absent cells never compete; `MEASURED_PINS` apply last; user config
  (`models.json`, env) composes above everything.
- **Regenerate, never hand-edit.** `scripts/models.generated.ts` is build
  output. Change `scripts/manual-overrides.ts`, then `bun run generate-models`.

## 1. Authority chain

Full chain, history and counterexample measurements:
`docs/api-facts/model-catalog-authority.md` (companiones:
`docs/api-facts/model-facts-surface.md`, decisions in
`docs/features/live-model-capabilities/decisions.md`). Summary:

1. a **live measurement** (the gateway's measured behaviour always wins);
2. the NaN model docs page (nan.builders → Docs → Models; the live page is
   the record) as captured in a `scripts/manual-overrides.ts` note, with its
   check date;
3. the live `GET /v1/models` numbers (`max_input_tokens`,
   `max_output_tokens`, and since issue #101 the full capability row),
   applied at runtime over the snapshot.

models.dev is **not** in the chain (removed 2026-12-04, maintainer decision):
hand-updated, lags NaN launches, unavailable exactly when a model had to ship.

## 2. Editing the catalog

- Every context-window, max-token, modality, cost and compat value carries a
  provenance note (URL + check date) in `scripts/manual-overrides.ts`.
  The build **fails** instead of guessing when a field is missing.
- Fixes and additions go through `MANUAL_OVERRIDES` / `LARGER_MODELS` /
  `MANUAL_ONLY_MODEL_IDS` / `PROVIDER_REMOVED_MODEL_IDS`, one entry per id,
  then `bun run generate-models` (which regenerates the catalog and validates
  the model-facts declarations in the same pass).
- The README EN/ES mirrors must be updated in the same PR as the catalog data
  (see AGENTS.md, "README (EN/ES)").

## 3. New-model checklist (issues #58/#59)

When adding a chat model, check
`compat.supportsMidConvoSystemMessages` against upstream pi-ai
(`@earendil-works/pi-ai`, `dist/providers/data/*.json`):

1. **Upstream has it `true`**: adopt in the same PR; carry upstream provenance
   (URL/date) in the `MANUAL_OVERRIDES` note. No probe.
2. **Upstream ships an explicit `false` (or documents removing the flag) for a
   KNOWN backend match**: respect upstream — do not probe without asking.
3. **No upstream entry**: default to filing an issue for the NaN team to run
   the probe (pattern: issue #59) and keep the flag OFF. A live probe is
   allowed only with maintainer approval for the quota (the reduced 4-call
   battery of issue #58 §2, ≤ ~1.5k prompt tokens).
4. **Never assume.** Absence of upstream adoption only means nobody measured it.
5. **Integrate like the others** through `MANUAL_OVERRIDES` with provenance,
   and keep the declaration pins in `test/issue-58-mid-convo-system.test.ts`
   honest for the id (ON ids are absent from its OFF set).

Before probing (or trusting a past probe) re-verify the pi-ai mechanism:
`resolveTranscript` still calls `collapseSystemMessages` when the flag is
falsy, and the completions paths still pick the tool mode from the two compat
keys, with `getCompat` honoring the per-model override. If the mechanism or
keys changed upstream, re-derive the probe first — never run the old battery
blind. The full probe battery and its decision table live in
`docs/api-facts/pi-ai-releases.md`.

## 4. Live rows are tri-state (issue #101)

`src/fetch-models.ts` reads the `supports_*` flags with tri-state semantics:
`true` and `false` are measurements and both are adopted at serve time;
`null`, absent or ill-typed is **unmeasured** and the key is simply omitted —
never coerced to `false`. Known counterexamples pinned by tests: a vendor can
publish `null` for something it supports, and silence (`absent`) once carried
no negative for `hy4`'s `none` reasoning effort.

Also expected from the row: `context_window` answers when
`max_input_tokens` is absent, `mode` classifies non-chat ids (embedding,
rerank, TTS/STT, image/video generation land in `NON_CHAT_MODELS` — never a
chat catalog entry), `reasoning_effort_levels` feeds the ladder, and
`function_calling_endpoints` omits `/v1/chat/completions` → the id is served
tools-less. A fresh NaN launch is usable with no package release.

When a limit "looks wrong": **measure first, then decide** — the one such pin
to survive that discipline is `mimo-v2.6-flash`'s `context_window` clamp to
2^20 (four boundary probes, retries answered 200 with truncated tails).

## 5. Re-verification triggers

Re-verify an adopted fact when its assumptions change: the gateway cache or
chat-template policy, pi-ai's transcript/completions mechanism, the probing
assumptions of issue #59 §5, or ~3-month staleness on a live-derived override.
The release-frequency pass is `.pi/skills/pi-sdk-reverify` (its receipts land
in `docs/api-facts/pi-ai-releases.md`).

## 6. Verification gates

```bash
bun test               # full suite, also regenerates nothing: keep it that way
bun run generate-models  # after touching scripts/manual-overrides.ts or the generator
bun run typecheck
```

Probes against the live gateway cost the maintainer's quota: ask first with an
approximate token cost (AGENTS.md, "Live NaN API during diagnosis"). Tests
never hit the network (`test/network-guard.ts`).
