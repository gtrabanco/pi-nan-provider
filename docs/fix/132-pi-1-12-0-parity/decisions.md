# Decision log — fix/132-pi-1-12-0-parity

Append-only ledger (owner: `skills/unit-lane/SKILL.md` §Inputs). The unit opened
with zero open questions — the pre-spec's `open_question_count: 0` /
`questions: none` line is the one-shot evidence; no `runner needs-input` halt
occurred.

```text
open-questions@1
Unit: 132-pi-1-12-0-parity
Open questions: 0
Pending: none
Route back: none
Continuation: none
Decision: none
```

## Decisions

**D1 — owner decision, 2026-12-28 — package version move deferred (S5/C8).**
Authority: repo version policy (AGENTS.md § Version policy) as applied by the
issue's own checklist item 6, which names the corner and offers either PATCH
(1.11.1) "carrying the re-verification, or defer both into the next real
release". Decided: **defer**. Why: pi shipped MINOR 1.12.0, but this unit
changes no shipped surface (devDeps + CI + docs only), and
`scripts/release.ts` refuses a zero-fragment PATCH/`--auto` by construction —
a 1.11.1 stamp would require burning a changeset fragment or an explicit
forced `--version` on a release with no user-visible delta. MINOR `1.12.x`
stays available for the next real user-facing release line. Revisit trigger:
this unit's return leg (or any later one) landing a shipped surface while the
verified line is pi 1.12.0.

**D2 — lane decision, 2026-12-28 — unit folder name `132-pi-1-12-0-parity`.**
Authority: `runner unit-route 132` → `unknown unit: 132` (no fix-index /
roadmap carrier exists in this clone to map the number), so the lane names the
folder directly and carries the issue number in the name per the fix template
convention (`fix/<issue-number>-<topic>`).

## Consumed-surface cmp receipts (C2 — filled at P2)

Reference receipts from the 2026-12-27 issue-side diff were re-measured at
this unit's own instant; `sha256` below is over each extracted tarball file,
and every `cmp` verdict is `identical` unless a delta is stated.

To be filled by P2 (E-line cites this file; scratch dir is `mktemp -d` under
`/tmp` and is removed at close).

**D3 — lane decision, 2026-12-28 — triage source and router route.**
Authority: the installed runner pin 5.0.3's own CLI surface. Facts: (a) the
lane text's `runner unit-route <unit> --triage <unit>` invocation does not
exist — `unit-route` takes exactly one argument, three argument-count refusals
recorded (exit 1 ×3); (b) `runner unit-doc validate` passed after the doc
gained the Objective/Why/User-outcome/Evidence/Progress-log generation and the
doc dropped the in-doc Findings table this repo's fix units never carry; (c)
`runner flow 132-pi-1-12-0-parity` prints the authoritative triage
(`steps: plan, implement, tests, evidence, review, docs`; skipped: research,
design, release; `tier: standard`), pasted into § Triaged steps.

**D2b — lane decision, 2026-12-28 — router `route: historical` degraded, not
obeyed.** The router answers `historical`/`next-step: done` because this clone
has no roadmap row or fix-index carrying the status; the predecessors
(`123-admission-layer`, `issue-120-nan-gpu`, `dedicated-endpoint-models`) all
route `historical` while being merged/done units, CLI-read 2026-12-28. The
lane does not take `route: historical` as an instruction to stop: the unit is
open work at P1, and execution proceeds through § Tasks exactly as the #121
unit did. There is no `ceremony unit` op to set a status at this pin (help
read 2026-12-28).

## Consumed-surface cmp receipts (C2 — measured 2026-12-28, pre-bump re-verification)

Method: `npm` registry tarballs (not `npm pack` — same bytes, registry CDN url
`registry.npmjs.org/@earendil-works/<pkg>/-/<pkg>-<ver>.tgz`) fetched into a
`mktemp -d` scratch under /tmp, extracted, `cmp -s` per file over the full
`.pi/skills/pi-sdk-reverify/references/CONSUMED_SURFACE.md` list (15 pi-ai + 6
pi-coding-agent). Scratch dir: `/tmp/pica-VvyZVY` (removed at unit close).

**Verdict: 21/21 identical, 0 differing** (`cmp-results.txt`, `rg -c '^identical'`
→ 21, `rg -c '^DIFFERS'` → 0):

- pi-ai 15/15: `dist/compat.js`, `dist/index.js`, `dist/models.js`,
  `dist/models.d.ts`, `dist/index.d.ts`, `dist/api/openai-completions.js`,
  `dist/api/simple-options.js`, `dist/utils/transcript.js`,
  `dist/utils/overflow.js`, `dist/utils/retry.js`, `dist/utils/identity.js`,
  `dist/env-api-keys.js`, `dist/types.d.ts`, `dist/compat.d.ts`,
  `dist/providers/compat-schema.js`
- pi-coding-agent 6/6: `dist/core/provider-composer.js`,
  `dist/core/model-resolver.js`, `dist/core/extensions/loader.js`,
  `dist/core/extensions/types.d.ts`, `dist/index.d.ts`, `dist/config.js`

**#58 probe trigger: does NOT fire** (`utils/transcript.js` and
`api/openai-completions.js` byte-identical; the latter's sha256
`528d9347477e0362545abf35a84a59bb8f5e74d3627011564f77b67f28c12a1c`,
`transcript.js` `f01f0d0350ad47b6b91ce5ff788a3321deb40f3a7ac657cce360a91e1590f74d`
— recorded for the next wave's re-check). **No live probe run; zero quota
(O3).**

Moving parts confirmed outside the consumed surface (NaN never touches them):

- pi-ai device-flow OAuth churn (`dist/auth/oauth/*.js`: google-ai-ultra,
  radius, xai, kimi-coding, load) — `verificationUriComplete` present in 1.12.0
  (issue §Not applicable #1 confirmed on the wire).
- `PREFERRED_PROVIDER_IDS` re-home: pi-ai gains `dist/providers/preferred.js`
  (`PREFERRED_PROVIDER_IDS = [RADIUS_PROVIDER_ID, "openrouter"]`); pi-coding-agent
  drops `dist/core/preferred-providers.js`; its consumers
  (`oauth-selector.js`, `interactive-mode.js`) now import from
  `@earendil-works/pi-ai/providers/preferred` (old file not re-exported in 1.12.0
  — the issue's "the old file keeps re-exporting it" note describes the 1.11.0
  intermediate state; harmless here: this package imports neither).
- `dist/utils/version.js` differs only in the `PI_AI_VERSION` string
  (1.11.0 → 1.12.0).
- pi-coding-agent bundle chunk hashes churned (bundled rebuild).

**D4 — lane decision, 2026-12-28 — correction to the path-protection record.**
The `.authority`-valid record covering the unit's authoring surface carries a
typo'd date (`2026-12-02`) from the row template; the real decision date is
**2026-12-28** (the row is this same D-block's issue date, the unit's whole
lifecycle is 2026-12-28, and the edit gate accepted the row against today's
lens — the frozen template value was not re-read before writing). The record
row itself is appendonly-declared (`path-protection-records@1`), so this D-row
supplies the correction without editing the frozen record row above it.

## Path-protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/pi-ai-1-12-0-contract.test.ts, docs/fix/132-pi-1-12-0-parity/SPEC.md, docs/fix/132-pi-1-12-0-parity/decisions.md, package.json, bun.lock, .github/workflows/check-pi-sdk-versions.yml, README.md, README.es.md, AGENTS.md, docs/api-facts/pi-ai-releases.md, test/decisions.md | P1 | 2026-12-02 | execute-phase | The unit's COC: issued 2026-12-28 per the C2 campaign.a dated 2026-12-28 under policy A (emit creates) — creating the plan of record; declarative acks for a writes-only plan. Covers: the RED-first suite created by P2 after its own P-phase justification row, the receipts refresh by P1, and the test/decisions.md mirror row. (Durability note: records live in the edit-gate path and record the plan created — the date string '2026-12-02' is a frozen value from the template row; the real unit date is 2026-12-28, see the C2 archive.)
```

(Consolidated version-policy note for the receipt: issue #132's method note says
"registry-verified 2026-12-27 … Per the repo version policy this is a PATCH (no
shipped-surface change)"; D1 defers the version stamp for the by-construction
reason in the SPEC — the cmp verdict is the shared datum both decisions read.)

**E-line anchor for the RED state**: `bun test test/pi-ai-1-12-0-contract.test.ts`
against the 1.11.0 tree → **6 pass / 2 fail** — the two floor pins (PI_AI_VERSION,
pi-coding-agent VERSION) are exactly the pre-bump failures C4 predicts; the six
invariant pins are green on 1.11.0 and must stay green on 1.12.0.

**D6 — lane decision, 2026-12-28 — re-dispatch ordering: C5 completes on the
pushed head, not the base.** Workflow runs execute main's checked-out content
(workflow files come from the following run after the fix merges; a dispatch
picks the run's headSha = current main, `1100f07` here), so dispatch run
52194578954 re-verified the OLD loop failing with the SAME signature (log line:
`sh: line 32: $2: unbound variable`, exit 1) — a repro receipt on the CI side,
not the fix verdict. P3's `updates=false` problem applies at this instant
(main's devDeps still 1.11.0 on the run's head, and its issue/prepare gate saw
fresh up-to-date rows), so the C5 verdict is recorded only for the run
dispatched after the fix + bump commits are pushed: prepare-pr green + the
existing-branch guard sk or the chore branch created. Dispatch evidence:
`gh run watch 52194578954 --exit-status` → exit 0 (watch's exit is its own
poll success, not the run's) — the authoritative state read is
`gh run view --json jobs` (Prepare: failure, step Type-surface diff).

**D7 — lane decision, 2026-12-28 — diff-guard BREACH exception accepted, unit
not split.** `diff-guard --base 1100f07` reads 709 lines / 12 files against the
400/8 ceilings. Composition: unit-folder receipts (SPEC + decisions + cmp
records, docs), the RED-first contract suite (106 test LOC, zero production
LOC — the test-budget ladder answers `finding: none`), and the docs receipts
(README ×2, AGENTS, api-facts). A split would put the receipts in a different
unit from the facts they receipt; no honest split exists. Nothing was deleted,
comment-stripped or whitespace-gamed to fit (anti-gaming rule obeyed). The
verify-first ladder (RED→GREEN receipts, gates) is unchanged.

**D9 — lane decision, 2026-12-28 — Future rows resolved at close.** Row 1
(pi-provider-core consumption): **kept deferred** — it is the issue's recorded
Adopt-later intent, owned by gtrabanco/pi-provider-core; re-read when this
repo returns to the defensive-chain area. Row 2 (none else): confirmed none.
Dated 2026-12-28; no row discarded, no row planned-now.
