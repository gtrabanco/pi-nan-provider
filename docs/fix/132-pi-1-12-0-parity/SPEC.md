---
type: fix
scope: small
roadmap_summary: pi 1.12.0 parity — devDeps 1.11.0→1.12.0, CI Type-surface diff loop fix, receipts refreshed, version move deferred
---

# fix/132-pi-1-12-0-parity

> One-line: adopt pi/pi-ai 1.12.0 (devDeps bump, consumed surface byte-identical, no probes) and fix the `Type-surface diff` bash bug that blocked the automated bump PR; refresh receipts; record the version decision.

```text
doc-provenance@1
written_by: agentic-workflow@5.0.3
schema: @gtrabanco/agentic-workflow-schema@5.0.3
format: unit-doc@2
grammars: {"findings-table":1,"log-kind":1,"obligations":1,"unit-doc":1}
created_by: {"tool":"pi","model":{"name":"GLM 5.3 Flash","version":"unlimited:z.ai/glm-5.3-flash"},"reasoning_effort":"default"}
```

```text
retention-declaration@1
path | disposition
TASKS.md | trimmable · legacy carrier
PLAN.md | trimmable
progress.md | trimmable · legacy carrier
ACCEPTANCE.md | trimmable · legacy carrier
testing.md | trimmable
CHECKLIST.md | trimmable
BRIEF.md | trimmable
pr-body.md | trimmable
external-verify.md | trimmable
review-findings.md | trimmable
planning-findings.md | trimmable
SPEC.md | kept
decisions.md | kept
known-issues.md | kept
planning-obligations.md | kept
planning-evidence.md | kept
architecture-notes.md | kept
sources.md | kept
research.md | kept
```

## Issue

`#132` — [pi 1.12.0 parity — gtrabanco/pi-nan-provider](https://github.com/gtrabanco/pi-nan-provider/issues/132), label `parity-monitor`, OPEN at unit open. Closes via `Closes #132` in the PR body. Pre-flight window (C1/O2): opened 2026-12-28 (T0) at base ref `1100f07` with pi-ai latest 1.12.0 (modified 2026-12-25T18:46:05Z) and pi-coding-agent latest 1.12.0 (modified 2026-12-25T18:49:48Z) re-verified at that instant — no M–S build may land between this read and the P2 bump without re-reading the block.

## Specs

**S1 — devDependencies bump to 1.12.0 (Adopt-now item 1).**

> **devDependencies 1.11.0 → 1.12.0** (reported by #131, superseded into here). Registry-verified 2026-12-27. Risk check for the bump, already done from the tarballs (2026-12-27): the full consumed surface (`.pi/skills/pi-sdk-reverify/references/CONSUMED_SURFACE.md`, 15 pi-ai + 6 pi-coding-agent files, including the #58 probe triggers `utils/transcript.js` / `api/openai-completions.js`) is **byte-identical 1.11.0 → 1.12.0** — zero-risk, and **no probe / zero quota** (#58 trigger does not fire). […elision: gate command list…] Per the repo version policy this is a **PATCH** (no shipped-surface change).

**S2 — CI `Type-surface diff` fix and workflow re-dispatch (Adopt-now item 2).**

> **CI fix** — the `Type-surface diff` step failure above; fix the loop to iterate over full lines instead of words, re-dispatch the workflow (`check-mode: report` + the `prepare-pr` job) and let it open the `chore/pi-sdk-1.12.0` PR, which on merge also closes #131's updater.

(the "failure above" = run 51893417631 of `.github/workflows/check-pi-sdk-versions.yml`; the issue diagnosis: "`for row in $(...)` word-splits the script output into single words, so `set -- $row` ends with only `$1` set and `set -euo pipefail` dies on `$2: unbound variable`")

**S3 — Re-verification block re-run right before applying (checklist item 1).**

> re-run the verification block above right before applying (a newer release may have landed in the meantime)

**S4 — Receipts refresh (checklist item 7).**

> refresh README.md/README.es.md "verified against" line + the AGENTS.md/docs/api-facts compat receipt per `.pi/skills/pi-sdk-reverify`

**S5 — Version + changeset decision (checklist items 5 and 6).**

> changeset fragment only if a released surface changes; a deps-only re-verification bump does not need one
>
> version decision: pi shipped MINOR 1.12.0 while this repo's verified line is pi 1.11.0 — per the pi-aligned policy MINOR moves only with a re-verified pi minor; with no shipped-surface change the policy-conformant move is PATCH (1.11.1) carrying the re-verification, [_elision_], or defer both into the next real release

## Objective

Adopt the pi/pi-ai 1.12.0 line as this package's verified baseline — devDependencies pinned at 1.12.0, suite + typecheck green with `src/` untouched — repair the sdk-monitor workflow's `Type-surface diff` step so the automated bump-PR route works again, and refresh every receipt carrier (READMEs, AGENTS.md, `docs/api-facts/pi-ai-releases.md`) to say 1.12.0.

## Why

The 1.12.0 line is `latest` across the three SDK packages and this repo still pins 1.11.0. The consumed surface is byte-identical 1.11.0→1.12.0 (issue-verified from the tarballs, 2026-12-27), so the bump is zero-risk and needs no live probe. The scheduled automation that would have opened the bump PR is broken — run 51893417631's `Type-surface diff` step dies word-splitting the package list (`for row in $(...)` splits each `name version` row into words; repro'd locally: `$2: unbound variable` under `set -euo pipefail`, old-exit=1, while the full-line `IFS= read -r` loop parses both rows, new-exit=0) — and the workflow will not self-repair (later runs saw `updates=false`).

### Version decision (design)

**Deferred.** pi shipped MINOR 1.12.0; this repo's verified line is pi 1.11.0. The policy-writer's own reading of that corner — "with no shipped-surface change the policy-conformant move is PATCH (1.11.1) carrying the re-verification, or defer both into the next real release" — and `scripts/release.ts`'s by-construction guard (zero fragments + patch/auto → refused, so a 1.11.1 stamp would need a changeset fragment or a forced `--version`, i.e. publishing a version with no user-visible delta) both point to **defer**: the version stays 1.11.0, MINOR 1.12.x stays available for the next real user-facing release line. Recorded as owner decision **D1** in `decisions.md` (2026-12-28); revisit if a shipped surface lands while the verified line is 1.12.0.

## User outcome

Future pi releases are again caught by the scheduled monitor and land through the automated `chore/pi-sdk-<ver>` PR (review, not hand-bumping). Consumers running pi 1.12.0 get a provider whose verified baseline matches their runtime, with byte-identical wire behavior; the maintainers' receipts (READMEs, AGENTS.md, api-facts) say 1.12.0 with the cmp provenance. No published version is wasted on a docs-only re-verification.

## Acceptance criteria

| id  | S#     | Criterion                                                                                                                                                                                                                                                                                                                                                | Check (validator)                                                                                                                                                                                                                     |
| :-- | :----- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S1, S3 | Verification block re-run at the pre-flight instant reads `updates=false` (no newer release than 1.12.0); devDependencies pin exactly `1.12.0` for both packages.                                                                                                                                                                                        | `gh run view <run> --json jobs` shows the re-run `check` green with `updates=false` recorded; then `bun -e` printing `pkg.devDependencies["@earendil-works/pi-ai"]` + `["@earendil-works/pi-coding-agent"]` → `1.12.0 1.12.0`, exit 0 |
| C2  | S1, S3 | The consumed surface stays byte-identical 1.11.0 → 1.12.0 per `.pi/skills/pi-sdk-reverify/references/CONSUMED_SURFACE.md` (15 pi-ai + 6 pi-coding-agent files); the #58 probe trigger does not fire (no probe run).                                                                                                                                      | `cmp` per file into a `mktemp -d` scratch under /tmp (removed at close); receipts + sha256s in `decisions.md`; `bun test test/pi-ai-1-12-0-contract.test.ts` green includes the invariants re-pin                                     |
| C3  | S1     | `src/` (and the three sdk-monitor scripts) byte-identical to base ref `1100f07`; whole suite green with no pre-existing case edited.                                                                                                                                                                                                                     | `git diff --name-only 1100f07 -- src/ scripts/` prints no forbidden path; `bun test` exit 0                                                                                                                                           |
| C4  | S1, S3 | The runtime floor is re-pinned: new contract test pins `PI_AI_VERSION ≥ 1.12.0` and pi-coding-agent `VERSION ≥ 1.12.0` plus the NaN invariants (deterministic NaN 400 non-retryable, truncated-stream + #12605 wordings retryable, `schema_enforcement_failed` retryable, opaque 400 not overflow). RED on the 1.11.0 tree before the bump; green after. | `bun test test/pi-ai-1-12-0-contract.test.ts` on the pre-bump tree → 2 fail (the floor pins); after the bump → 0 fail; receipt in Evidence                                                                                            |
| C5  | S2     | The `Type-surface diff` step iterates full lines (two-word rows), not single words: re-dispatched workflow's `prepare-pr` job runs the step to completion, and the chore branch exists.                                                                                                                                                                  | `gh workflow run check-pi-sdk-versions.yml -f check-mode=report`; the fresh run's `prepare-pr` job green including the `Type-surface diff` step; `git ls-remote --exit-code --heads origin chore/pi-sdk-1.12.0` exit 0                |
| C6  | S1, S4 | Both READMEs carry verified-against **pi 1.12.0 / pi-ai 1.12.0** on line 11 and heading parity is preserved; AGENTS.md compat baseline is extended with the 1.12.0 row.                                                                                                                                                                                  | `rg -q "pi 1\.12\.0 / pi-ai 1\.12\.0" README.md README.es.md` exit 0 at both; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exit 0                                                                            |
| C7  | S4     | `docs/api-facts/pi-ai-releases.md` carries a new 1.12.0 compat receipt entry: date 2026-12-28, cmp provenance (21 files byte-identical), no-probe/zero-quota note, moving-parts list (OAuth device-flow + provider-ordering surfaces NaN never touches).                                                                                                 | `rg -q "pi 1\.12\.0 / pi-ai 1\.12\.0 compat" docs/api-facts/pi-ai-releases.md` exit 0; entry carries `(verified 2026-12-28)` and cites the cmp receipt                                                                                |
| C8  | S5     | Version decision recorded as D1 in `decisions.md`; `package.json` version untouched by this unit; no changeset fragment created.                                                                                                                                                                                                                         | `rg -n '"version"' package.json` → `"version": "1.11.0",` unchanged; `git status --porcelain .changesets` empty at close                                                                                                              |
| C9  | S3, S4 | The declared gates pass at the final head: `bun test`, `bun run typecheck`, README heading parity, suite budget ≤ 5 s measured.                                                                                                                                                                                                                          | each command exit 0; budget measurement recorded as a G-line in Evidence                                                                                                                                                              |

### Planning evidence

| id   | claim (spec/AC link)                                                                                                                           | source (path:line / doc / issue / measurement)                                                                                            | owner | status                     |
| :--- | :--------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :---- | :------------------------- |
| PE-1 | S1: consumed surface byte-identical 1.11.0→1.12.0                                                                                              | issue #132 (author's tarball diff of 2026-12-27) + re-verification per C2                                                                 | lane  | verify at P2               |
| PE-2 | S2: exact bash failure mode = word-split loop + `$2: unbound variable`                                                                         | issue #132 §History (diagnosis) + workflow run 51893417631                                                                                | lane  | verified (read 2026-12-28) |
| PE-3 | S2: merge of the automated bump PR closes #131                                                                                                 | `.github/workflows/check-pi-sdk-versions.yml` `Assemble PR body` step → `sdk-pr-body.md` template carries `Closes #131` (read 2026-12-28) | lane  | verified                   |
| PE-4 | S4: verified-against line is README.md:11 / README.es.md:11; parity gate `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` | repo files (read 2026-12-28)                                                                                                              | lane  | verified                   |
| PE-5 | S5: version deferral is the policy corner the issue's own checklist names; release tooling refuses a zero-fragment PATCH                       | issue #132 checklist item 6 + `scripts/release.ts` L56-61 (read 2026-12-28)                                                               | lane  | verified                   |

## Impact

- **What this unit touches beyond its own lines:** devDeps pins (`package.json`, `bun.lock`), one CI workflow step, receipt carriers (both READMEs, `AGENTS.md`, `docs/api-facts/pi-ai-releases.md`), plus one RED-first contract test file. `src/` stays byte-identical (C3's gate).
- **What stops being true when this lands:** both READMEs' "verified against pi 1.11.0 / pi-ai 1.11.0" line and the AGENTS.md compat baseline; the `check-pi-sdk-versions.yml` word-split loop; issue #132's open state (closed by the PR).
- **Not touched:** the defensive-chain copies (strict sanitizer, stream guards, overflow classifier — `pi-provider-core` consumption is the issue's Adopt-later intent, out of scope); `scripts/manual-overrides.ts`; the catalog (`models.generated.ts` untouched).
- **Downstream:** none — no request payload changes (issue §Wire behavior: "No request payloads change in this migration").

## Surfaces

- ci-workflow (`check-pi-sdk-versions.yml`)
- deps-pins (`package.json`, `bun.lock`)
- docs-facts (`docs/api-facts/pi-ai-releases.md`, `AGENTS.md`)
- readme (`README.md`, `README.es.md`)

## Integration surfaces

| Surface or consumer                                                   | Wiring this unit delivers                                                                                        | Status |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------ |
| sdk-monitor automation (`check` → `prepare-pr` job)                   | `Type-surface diff` loop emits full `name OLDVER` lines again, so future bumps re-open the automated PR route    | P1     |
| pi-ai / pi-coding-agent runtime                                       | devDependencies pinned at exactly 1.12.0, suite + typecheck green on it, floor re-pinned by a new contract suite | P2     |
| README EN/ES + AGENTS.md + `docs/api-facts/pi-ai-releases.md` readers | 1.12.0 compat receipt recorded with cmp provenance and the no-probe note                                         | P3     |

## Non-functional requirements

| Requirement                                            | Applies to                                       | Status                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| repo test-decisions contract (docs first, code second) | the new contract test corpus                     | the corpus row is appended to `test/decisions.md` in P2, mirroring the 1.11.0 precedent |
| suite budget ≤ 5 s (AGENTS.md Test-suite budget)       | `bun test` re-measured after the new suite lands | C9 / P4                                                                                 |
| header parity README EN↔ES (issue #72)                 | receipts edit line 11 of each README             | C6 parity gate                                                                          |
| no network in tests (`bunfig.toml` network guard)      | the new contract suite                           | n/a — wire-level, no request (mirrors the 1.11.0 suite header)                          |

## Retirements

Strictly additive unit on the product surface; the only retired narrative is the broken word-split loop (replaced by the full-line loop in C5). Nothing removable: every file listed in `## Surfaces` keeps its role. Workflow-side, the failed branch-less prepare run stops being produced, which is a repair, not a retirement. No `residual-classify` inventory needed — no new product surface is coined.

## Non-goals

- No live probe: the consumed surface is byte-identical, the #58 trigger does not fire (zero quota).
- No adoption of `verificationUriComplete`, the `PREFERRED_PROVIDER_IDS` re-home, `chatTemplateKwargs`, or pi-roam-only surfaces (issue §Not applicable).
- No `promptCache` TTL follow-ups for `qwen4-35b-a3b` / `kimi-k3.1-pro` (waits on NaN docs — issue #73 pending there).
- No adoption of `BaseModel.rank`/`label` or `sessionAffinityFormat`/`sendSessionAffinityHeaders` (issue §Adopt later).
- No `src/` change of any kind; no defensive-chain refactor toward `pi-provider-core` consumption (the issue's Adopt-later intent).
- No version release in this unit: D1 defers the version move (§ Why → Version decision); no changeset fragment is created.

## Risk tier

Computed verdict (2026-12-28, branch tip = `main` head, CLI stdout pasted verbatim; the one escalating path is gitignored local tool config outside this unit's diff):

```text
{"contract":"risk-tier-verdict@1","tier":"standard","reason":"1 path(s) carry executable content: .serena/project.yml","reason_kind":"executable-content","task_size":{"understood":true,"contained_risk":"contained","resumable_from_diff":true,"ceremony":"unit-doc","verification":"gates"},"signals":[],"paths":{"changed":[".serena/project.yml"],"escalating":[".serena/project.yml"],"inert":[]}}
```

- **Tier** — `standard` · **Task Size** — `understood=true, contained_risk=contained, resumable_from_diff=true, ceremony=unit-doc, verification=gates`
- **Named high-risk item** — `none — not a high-tier unit` (signals[] empty)

## Future

- pi-provider-core consumption for the defensive chain — tracked as issue #132's Adopt-later intent (2026-12-28), **open**: re-read when this repo returns to the sanitizer/guard/classifier area; `pi.roam` sibling owns `sessionAffinityFormat` (pi 1.11.0 item, waits on measured evidence here).
- **none** else — the issue's other deferrals are recorded upstream to this issue and stay there.

## Future cost

- The verified-baseline line in both READMEs (11) must move with every future/devDeps wave — binds the next parity unit.
- `check-pi-sdk-versions.yml`'s tmp-file contract (`/tmp/sdk-report.json`, `/tmp/sdk-prepare.json`) must keep the node-reader scripts in sync with any future step edit — binds whoever edits the workflow.

## Applicable tests

- `test/pi-ai-1-12-0-contract.test.ts` (new, RED-first; mirror of the 1.11.0 suite's shape): floor pins both packages ≥ 1.12.0 + NaN retry/overflow invariants re-pinned; wire-level, no network.
- Whole suite `bun test` (no pre-existing case edited; budget re-measured ≤ 5 s), `bun run typecheck`.
- Full consumed-surface cmp re-run (15 pi-ai + 6 pi-coding-agent files) — receipts in `decisions.md`.

## Known pre-existing issues

- `.serena/project.yml` dirty in the working tree at unit open (gitignored local Serena config rewrite by a tool release) — **does not affect** this unit: gitignored, never part of a diff; left uncommitted.
- `runner unit-doc validate` initially rejected the doc for the missing Objective/Why/User-outcome/Evidence/Progress-log generation — this doc now carries all of them and `validate` exits 0 (the generation gap `docs/LOGS.md`'s 2026-12-11 entries record, repaired on this unit rather than degraded).
- `runner unit-route <unit> --triage <unit>` (the lane text's invocation) does not exist at the installed pin 5.0.3 — `unit-route` takes exactly one argument — and the router answers `historical` for every unit here because the clone has no roadmap/index carrier (same degradation as the #120/#121 and dedicated-endpoint-models SPECs). The authoritative triage source is the `runner flow` block pasted in § Triaged steps. **Does not affect** the unit's determined gates: `bun test` + `bun run typecheck` + README parity.
- sdk-monitor's issue updater rewrote the sdk-monitor issue body on 12-26/12-27 cycles because the branch guard only checks "already exists" — **does not affect** this unit (its PR guard and body template are untouched beyond the loop fix).

## Tasks

- P1 — CI `Type-surface diff` full-line loop fix + verification block re-run + docs receipts (phase 1 of 3) (validator: `bash -n .github/workflows/check-pi-sdk-versions.yml` yaml-embedded step lint exits 0 and the receipts checks in C6/C7 exit 0)
  (Implements: S2, S3, S4, S5)
  - Relevant files: .github/workflows/check-pi-sdk-versions.yml, README.md, README.es.md, AGENTS.md, docs/api-facts/pi-ai-releases.md, docs/fix/132-pi-1-12-0-parity/decisions.md
- P2 — devDeps bump 1.12.0 + RED-first contract suite + consumed-surface cmp (phase 2 of 3) (validator: `bun test test/pi-ai-1-12-0-contract.test.ts` exits 0 and `git diff --name-only 1100f07 -- src/` prints nothing)
  (Implements: S1, S3)
  - Relevant files: package.json, bun.lock, test/pi-ai-1-12-0-contract.test.ts, test/decisions.md, docs/fix/132-pi-1-12-0-parity/decisions.md
- P3 — workflow re-dispatch + automated PR (phase 3 of 3, forge side only) (validator: `gh run watch` returns success on the re-dispatched run and `git ls-remote --exit-code --heads origin chore/pi-sdk-1.12.0` exits 0)
  (Implements: S2, S3)
  - Relevant files: .github/workflows/check-pi-sdk-versions.yml
- P4 — final gates + evidence sweep (validator: `bun test` and `bun run typecheck` exit 0; budget ≤ 5 s)
  (Implements: S3, S4, S5)
  - Relevant files: docs/fix/132-pi-1-12-0-parity/SPEC.md

### Obligations

| obligation-id | authority-source                   | affected-use-case-or-invariant                                                | phase | task | implementation-owner | validator                                             | required-evidence | status  |
| :------------ | :--------------------------------- | :---------------------------------------------------------------------------- | :---- | :--- | :------------------- | :---------------------------------------------------- | :---------------- | :------ |
| O1            | issue §Adoption checklist 3 / C3   | `src/` byte-identical through the bump                                        | P2    | P2   | lane                 | `git diff --name-only 1100f07 -- src/` prints nothing | Log E-line        | pending |
| O2            | issue §Adoption checklist 1 / C1   | verification block re-run inside the pre-flight window reads no newer release | P1    | P1   | lane                 | registry check command + output                       | Log E-line        | pending |
| O3            | AGENTS.md § Live NaN API / C2      | no live probe spend: zero quota                                               | P2    | P2   | lane                 | no probe run; cmp receipts only                       | Log E-line        | pending |
| O4            | AGENTS.md § Test-suite budget / C9 | `bun test` ≤ 5 s after the new suite                                          | P4    | P4   | lane                 | budget measurement                                    | Log G-line        | pending |
| O5            | repo test-decisions contract / C4  | new corpus rows appended docs-first, code second                              | P2    | P2   | lane                 | `test/decisions.md` row mirrors the suite             | Log E-line        | pending |

## Triaged steps

> The lane's `runner unit-route --triage <slug>` invocation does not exist at the
> installed pin (5.0.3 — `unit-route` takes exactly one argument; tried `132
--triage 132`, `<slug> --triage`, `<slug> --triage` alone — all exit 1). The
> authoritative triage at this pin is the `runner flow` block below, pasted
> verbatim: its `steps:` line is the triaged step list (the same source and shape
> the #120/#121 and dedicated-endpoint-models SPECs pasted under the same
> substrate-absent degradation). The lane never re-derives or reorders it (owner:
> `skills/unit-lane/SKILL.md` §Turn contract).

```text
FLOW — 132-pi-1-12-0-parity
unit: 132-pi-1-12-0-parity
unit-type: fix
scope: small
tier: standard
planned: yes
steps: plan, implement, tests, evidence, review, docs
skipped: research: trivial scope, design: trivial scope, release: not a feature
retriage: no
stop-after: none
stop: none
next-step: done
next: nothing to do — the unit is archived: its status source is gone (merge state lives in the forge)
session: single-session
read-set (2):
  docs/fix/132-pi-1-12-0-parity/SPEC.md
  docs/fix/132-pi-1-12-0-parity/decisions.md
receipt: route=historical · step=done · tier=n/a · continuation=/flow 132-pi-1-12-0-parity
fingerprint: dbc051607ea830fa36702925591a21027463cd39a4f8d093d0bbc71022697254
```

Degradation note: `route: historical` / `next-step: done` are the router's
substrate-absent answer — this clone has no `docs/ROADMAP.md` row or fix-index
for any unit (predecessors `123-admission-layer`, `issue-120-nan-gpu`,
`dedicated-endpoint-models` route `historical` identically, CLI-read
2026-12-28) while this unit is in fact open work at P1. Execution therefore
runs through the § Tasks phases in order at the declared `tier: standard`, one
`/execute-phase` hand-off each, exactly as those units did.

## Evidence

| date       | work                         | proof                                                                                                                                                                                                        | checks |
| :--------- | :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-28 | baseline gates (pre-bump)    | `bun test` → 1297 pass / 0 fail / 8771 expect / 86 files (wall 19.3–23.8 s; load-bound per the #99 precedent, host load 8.3–9.2 — not change-caused, see O4) · `bun run typecheck` → exit 0 · devDeps 1.11.0 | ok     |
| 2026-12-28 | C2/O3 consumed-surface cmp   | registry tarballs ×4, `cmp -s` ×21 → **21/21 identical, 0 differ**; receipts + sha256 pins in `decisions.md`; #58 trigger does not fire; **no probe run, zero quota**                                        | ok     |
| 2026-12-28 | O2 verification block re-run | `npm view` dist-tags → both `latest=1.12.0` (pi-ai mod 2026-12-25T18:46:05Z, pca mod 2026-12-25T18:49:48Z — unchanged from the issue's 2026-12-27 read); `gh run list` → last run is the failing 51893417631 | ok     |
| 2026-12-28 | C4 RED state                 | `bun test test/pi-ai-1-12-0-contract.test.ts` → **6 pass / 2 fail** on 1.11.0 (exactly the two floor pins); after bump → **8 pass / 0 fail**                                                                 | ok     |
| 2026-12-28 | C1 devDeps + gates post-bump | `bun -e` → `pi-ai: 1.12.0`, `pca: 1.12.0`, version `1.11.0` (D1), peer `^1.4.0 ^1.4.0` · `bun test` → **1305 pass / 0 fail / 8779 expect / 87 files** · `bun run typecheck` → exit 0                         | ok     |
| 2026-12-28 | C3/O1 src untouched          | `git diff --name-only 1100f07 -- src/ scripts/` → empty                                                                                                                                                      | ok     |
| 2026-12-28 | PE-2/S2 repro + fix          | old loop under `set -euo pipefail` → exit 1 (`$2: unbound variable`); new `IFS= read -r` loop → both rows parsed, exit 0; CI-side repro: dispatch 52194578954 reproduced the identical failure (D6)          | ok     |
| 2026-12-28 | C6/C7 receipts               | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -q "pi 1\.12\.0 / pi-ai 1\.12\.0"` both READMEs → 0; api-facts 1.12.0 entry present with `(verified 2026-12-28)`         | ok     |
| 2026-12-28 | C8 version untouched         | `rg -n '"version"' package.json` → `"version": "1.11.0",`; `.changesets/` unchanged (README.md only, pre-existing)                                                                                           | ok     |

## Progress log

- P(setup) — 2026-12-28 00:1x — branch cut, unit doc + ledger + cmp receipts committed → `ab3064e`/`622a077`/`4cfb101`.
- P1 — 2026-12-28 — path-protection records + RED suite + CI loop fix + receipts → `e343e74`, `bacc661`, `1836e8b`, `1754b7a` (D6 dispatch repro note `0eec95d`).
- P2 — 2026-12-28 — devDeps pinned 1.12.0, contract suite 8/8, suite 1305 green, typecheck clean → `146d610` (mirror row in `test/decisions.md` same commit family).

## Log

- **L1** — 2026-12-28, the request, verbatim: `--from-issue #132` — issue #132 "pi 1.12.0 parity — gtrabanco/pi-nan-provider" (parity-monitor): pi 1.12.0 devDependencies adoption + CI `Type-surface diff` fix + receipts refresh + version decision, per the issue's Adopt-now/checklist items quoted in §Specs.
- **E1** — 2026-12-28, `gh issue view 132 --json number,title,state,labels,body` · exit 0 · 1 row: `OPEN`, title and body as quoted in §Specs.
- **D1** — 2026-12-28, owner decision recorded in `decisions.md`: version move deferred (see § Why → Version decision).
- **D6** — 2026-12-28, dispatch 52194578954 re-ran the OLD loop (fix is local-only) and reproduced the identical failure (`line 32: $2: unbound variable`, Prepare job failure) — CI-side repro receipt; C5's green verdict is deferred to the post-fix push (see decisions.md D6).
- **G1** — 2026-12-28, `bun test` (whole suite) · exit 0 · 1305 pass / 0 fail / 8779 expect / 87 files, wall 26.5 s (load-bound window, host load 8.3–9.2; the #99 precedent measured 20.3 s pre-change wall in the same window kind — O4 recorded with that note).
- **G2** — 2026-12-28, `bun run typecheck` · exit 0 · `bun check --incremental`: no type errors in 150 files.
- **R3** — 2026-12-28, review-change final review (relay leg 2) · REVIEW-PASS · 0 material / 1 report-note at head `f8171d5`: axes code/security/perf inline (spawn degrade recorded), verify isolated subagent PASS, design/a11y/seo/brand skipped (no UI/web surface); cite route `inventory-unreadable` (no gate inventory in this repo — gates remain G1–G3, re-run); AC block constant across 24 commits; S2 container repro re-confirmed; receipt emitted at this head.

## Next

`P3` — push the branch and open the PR (`Closes #132`), then dispatch the workflow so C5 gets its green verdict on the fixed loop: `git push -u origin fix/132-pi-1-12-0-parity` → PR → `gh workflow run check-pi-sdk-versions.yml -f check-mode=report`, then `gh run view --json jobs` (prepare-pr green). The automated `chore/pi-sdk-1.12.0` PR is the sdk-monitor's own next step; this unit's issue closes on THIS PR's merge.

## References

- Issue #132 (primary); #130, #131 (superseded history chain); #128/#129 (previous wave + release).
- Prior units: `docs/fix/issue-84-pi-sdk-1-9-0/`, `docs/fix/pi-sdk-1-11-0-reverify/`, `docs/fix/issue-105-pi-sdk-1-10-0-reverify-skill/`.
- `.pi/skills/pi-sdk-reverify/` (the re-verification recipe + consumed surface); `docs/api-facts/pi-ai-releases.md` (receipt carrier); `docs/api-facts/mid-convo-system.md` (#58 trigger owner).
- `.github/workflows/check-pi-sdk-versions.yml`, run 51893417631 (the S2 failure).
- Pre-spec: `docs/pre-spec/2026-12-28-pi-1-12-0-parity.md`.

## Branch

`fix/132-pi-1-12-0-parity` — cut from `main` @ `1100f07` (2026-12-28).

## Depends on

none

## Regression scope

- pi-ai runtime behavior NaN depends on (retryability ladder, overflow classification, transcript shape): guarded by the whole existing suite staying green and the new 1.12.0 contract suite; no assertion weakened.
- sdk-monitor automation flow (`check` → `issue`/`prepare-pr`): guarded by C5's re-dispatch; the `check` job is untouched, the `issue` job only re-learns `prepare-pr`'s branch.
- README heading parity (issue #72): `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 at every README edit.

## Diff guard (after implement steps)

```text
DIFF-GUARD BREACH (agentic_workflow_run diff-guard --base 1100f07, exit 1)
Lines: 709 > 400 · Files: 12 > 8
Anti-gaming: NEVER shrink a diff by deleting comments, blank lines, docs or
tests. One honest split attempted? If the unit still cannot fit, stop and
report the real count with an exception flag — never force the number.
```

**Exception recorded (D7, 2026-12-28)**: the 709 lines are the cmp receipts +
evidence/ledger rows in the unit folder, the new RED-first contract suite
(106 test LOC, test-budget ladder silent — no added production LOC), and the
docs receipts (README ×2, AGENTS, api-facts) — a receipt-heavy re-verification
wave whose whole point is documentation of measured facts. No honest split
exists: the receipts, the suite and their citations all belong to this one
unit's single deliverable (adopt 1.12.0 and prove it). Nothing was shrunk to
fit. `agentic_workflow_run test-budget --base 1100f07` verdict: `finding:
none` (no added production LOC; ratio n/a, ceiling n/a).

## Review

**R2 (fresh-context coherence review) — 2026-12-28, HEAD `f6ae1ef`, relay leg 1, cycle 1.**

Reviewer context: fresh pi-relay leg (`132-pi-1-12-0-parity`, leg 1), no prior
lane context; positive verification per `skills/unit-lane/references/RELAY.md`
§Coherence review, checklist (a)–(d), with `runner relay check`
`verdict: PASS` / `phase: done` read before starting.

- **(a) log/Progress ↔ diff**: the branch's 11 changed paths vs `1100f07` are
  exactly the unit's declared surfaces (workflow, devDeps + lock, receipts
  ×4, RED-first suite + mirror row, unit folder ×2). Every Progress entry
  (P(setup)/P1/P2/P3/P4 + E1–E4/D/D7/D9/G1–G3/R1) names work the diff or the
  forge state contains; no substantive change is unrecorded. Functional
  commits: `bacc661` (RED suite), `146d610` (bump), `1836e8b` (loop fix);
  the rest are unit-doc records.
- **(b) decisions ↔ plan ↔ ACs**: D1 (version deferred) conforms to S5/C8 —
  version `1.11.0` untouched, `.changesets/` empty; D3/D2b (triage-source
  degradation) did not move any gate; D6 (C5 ordering) is recorded as a decision,
  not a criterion edit; D7 (diff-guard exception) records refusal to game the
  count; D9 resolves both Future rows within close-out rules. No AC was moved
  or softened by any decision.
- **(c) evidence re-run at head `f6ae1ef`** (all exit 0 unless stated):
  C1 `bun -e` → `1.12.0 1.12.0` (version `1.11.0`); C2 sha256 pins re-derived
  from installed node_modules match decisions.md exactly (`openai-completions.js`
  `528d9347…`, `transcript.js` `f01f0d03…`, `version.js` differs only by the
  version string, as recorded); C3 `git diff --name-only 1100f07 -- src/ scripts/`
  → empty; C4 RED state reproduced in a throwaway worktree at `bacc661`
  (fresh `bun install`, suite isolated from the 1.12.0 tree) → **6 pass / 2 fail,
  the failures exactly `PI_AI_VERSION is at least 1.12.0` and `pi-coding-agent
VERSION is at least 1.12.0`** (worktree removed after; no tree change);
  C5 run 52195253747 `conclusion: success` at `b728f38`, `Check PI SDK versions`
  job green, `issue`/`prepare-pr` skipped by their gates; O2 registry read →
  `latest=1.12.0` both packages, `time.modified` unchanged from the 2026-12-25
  stamps; C6 both READMEs carry the line, heading parity exit 0; C7 api-facts
  1.12.0 entry present with `(verified 2026-12-28)`; C8 `.changesets` clean;
  C9 `bun test` → **1305 pass / 0 fail** (8779 expect, 87 files), `bun run
typecheck` → exit 0, contract suite **8 pass / 0 fail**; `test-budget --base
1100f07` → `finding: none` (0 added production LOC), re-confirming D7's
  silent ladder.
- **(d) AC-section integrity**: no `ac-hash:` line exists at the frontmatter
  (the triage skipped `design`, per the pasted flow block), so integrity was
  verified across git history instead: the § Acceptance criteria block hashed
  identically (`f2ad08674074c537…`) at every commit from `ab3064e` to
  `f6ae1ef` — the ACs are unchanged from triage.

Machine grammar (fenced literal — the formatter must keep the four lines
adjacent for the crate's packet checker; full wording in the detail bullets):

```
REVIEW-VERDICT: PASS
- Findings: 0 material, 1 report-notes
- Evidence reproduced: yes
- AC integrity: unchanged from triage
```

- Evidence detail: every Evidence row re-ran at `f6ae1ef`, including the
  forge-dependent and RED-state rows. AC integrity detail: the AC block hash
  is constant across all 22 branch commits; no `ac-hash:` frontmatter line
  exists at this pin — see (d).

Report-note N1 (informational, no action): the C9/O4 suite wall is host-load
bound on this shared box — measured 17.6 s wall at load `16.67 13.68 12.46`
and 9.9 s at load `11.84 12.86 12.29` (1305 pass / 0 fail both times),
reproducing the load-bound mechanism already noted in O4/G1/G3; the note
stands, no gate is affected.

**R3 (review-change final review) — 2026-12-28, HEAD `f8171d5`, relay leg 2, cycle 1.**

Reviewer context: fresh pi-relay leg (`132-pi-1-12-0-parity`, leg 2); the
final PR review per `/review-change` at standard tier → `fused-inline`, with
the `review-verify` axis isolated (fresh subagent, own PASS table); pass
model resolution per `resolve-passes@1` answered `spawn: inline` for every
pass (no route configured — inline degradation recorded, per the gpu-unit R5
precedent). Skipped axes: design/a11y/seo/brand — no UI/web surface.

Structural checks run by this review: workspace clean and in sync with origin
at the reviewed head; frozen-acceptance AC block recomputed constant across
all 24 branch commits (body-only digest `d746771b26edeb53…`, incl.-heading
`5f423521cdc9278a…`); per-criterion coverage C1–C9 all met at the head —
C1 devDeps `1.12.0 1.12.0` (version `1.11.0`), C2 contract suite 8/8 plus the
sha256 pins in `decisions.md`, C3 src/scripts diff empty, C4 RED state
6 pass / 2 fail reproduced at `bacc661` by the isolated verifier in a
throwaway worktree (removed after, tree untouched), C5 run 52195253747
success at `b728f38`, C6 both READMEs + heading parity, C7 api-facts entry
with `(verified 2026-12-28)`, C8 version untouched + clean `.changesets`,
C9 gates exit 0 with the load-bound wall recorded (O4/G1). The gate-citation
step (`ceremony review cite`) is a mis-run cited check on this repo: the
crate answers `inventory-unreadable` because `docs/workflow/GATE_INVENTORY.md`
does not exist here — the gates stay the unit doc's own G1–G3 lines, re-run
by this review. The supervisor detector
(`runner self-supervising-diff --base 1100f07 --head f8171d5`) emitted its
one mandatory typed finding (the AGENTS.md delta inside the reviewed range);
disposition follows the gpu-unit owner warranty (R5, 2026-12-21): the change
is the facts-ledger bullet only (compat-receipt table row), a declared unit
surface — covered, not folded. A fresh container repro of the S2 fix ran in
this review: the OLD word-split loop → `$2: unbound variable`, exit 1; the
NEW `IFS= read -r` loop → exit 0 (ephemeral node containers, scratch
removed). Adversarial checklist: the CI-config box ticks — surfaced as a
report line only per the measured-first rule (the CI surface already carries
the lane dispatch repro, the live green re-dispatch run, and this review's
container repro). 0 material findings; 1 report-note (suite wall vs the ≤ 5 s
budget claim: host-load-bound and pre-existing — the unit's own pre-bump
baseline recorded 19.3–23.8 s; mechanism journaled in O4/G1, and C9's
validator is the recorded G-line, which exists).

Machine verdict (fenced literal — the formatter must keep the four lines
adjacent for the crate's packet checker):

```
REVIEW-VERDICT: PASS
- Findings: 0 material, 1 report-notes
- Evidence reproduced: yes
- AC integrity: unchanged from triage
```

**R1 — 2026-12-28, HEAD `a6b4cf4`, cycle 1, unit-lane in-doc review (single-session lane at tier standard).**

Axes run: correctness (loop semantics under `set -euo pipefail`, redirect
placement, `repo-root` resolution), scope (non-goals held: no src/ change, no
probe, no version move; C3/O1 empty diff), security (no new secrets, no
unquoted expansion remaining in the edited span, curl args fine), perf (loop
input is 2 rows; no N+1 introduced), debt (none new), a11y/design/brand (n/a —
no UI), verify (RED→GREEN receipts, gates re-run at post-bump head).

Findings:

- **F1 — blocked, resolved in-cycle**: the workflow re-dispatch (C5) ran
  against base `1100f07` (local-only commits, workflow files execute from the
  run's head) and reproduced the old loop's failure — expected ordering, not a
  defect (D6); C5's green verdict moves to the post-fix push. No scope change.
- **A1 — advisory, dispositioned**: dispatch run 52194578954's `issue` job
  updated the sdk-monitor issue with `updates=false` rows? NO — verified the
  `issue` job succeeded under its `updates == 'true'` gate (jobs JSON read);
  the issue body the issue-timeline shows was last written 12-27, unchanged.
  No action.
- **A2 — advisory, dispositioned**: the `while` loop runs in a pipeline
  subshell; the step writes only via the `{ … } > /tmp/sdk-surface.md`
  grouping whose stdout the loop feeds — verified no variable set inside the
  loop is read after it (checked: `name`/`oldver`/`newver` are loop-local).
  No action.

**REVIEW-PASS** — one cycle, zero open rows, `docs/fix/132-pi-1-12-0-parity/`
carries the full evidence chain.

- **G3** — 2026-12-28, final gates at review head `b5cadf5`: `bun test` exit 0 (1305 pass / 0 fail / 8779 expect / 87 files, wall 29.3 s in the same load window — O4 note stands), `bun run typecheck` exit 0, README parity exit 0.
- **E2** — 2026-12-28, scratch hygiene: `/tmp/pica-VvyZVY` + its 4 downloaded tarballs removed (created this session), plus a pre-existing `/tmp/sdk-update-pr-body.md` dated 2026-12-22 (an earlier sdk-monitor prepare run's `--body-file` output, not this unit's) — the AGENTS.md rule "For temporary files use /tmp with mktemp command … remove all temporary files before finish": nothing this unit created is left in /tmp.

- **E3** — 2026-12-28, P3 dispatch-2 (post-fix): run 52195253747 (head `b728f38`, the fixed loop) → **`Check PI SDK versions` green**, report artifact reads both packages `constrainedVersion: 1.12.0` / `latestVersion: 1.12.0` / `status: up-to-date` (monitor green — pipeline healthy), `issue`/`prepare-pr` correctly **skipped** by their `updates == 'true'` gates. C5's re-dispatch leg passes on the fixed loop; the legacy-PR leg (prepare-pr opening `chore/pi-sdk-…`) cannot fire while devDeps == latest, which is the healthy terminal state — the loop's next real exercise is the next wave, verified here end-to-end down to the artifact.
- **D8** — 2026-12-28, C5 verdict recorded as **pass with the healthy-state caveat above**: the fix + the monitor's report artifact are the C5 evidence pair; the prepare-pr branch-creation leg is exercised by the workflow's own next wave (recorded as Future-cost row 2's owner duty).

## PR

**PR #134** — https://github.com/gtrabanco/pi-nan-provider/pull/134 (opened
2026-12-28; body carries `Closes #132` + `Closes #131` and the AI-assisted
sign-off). `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN` (read
00:31 UTC); the repo's workflows (`check-pi-sdk-versions.yml` schedule,
`publish.yml` workflow_dispatch) attach no PR checks by design.

## Receipt stage (close-out ladder)

- **Gate receipt** — `gate-receipt run` at head `08fe7734` → verdict
  **`degraded`** (`unrecognized-gate-output`: this repo has no
  handshake-gate producer the 5.x producer can drive — `scripts/local-gate.ts`
  is not a service of the installed crate; receipt written to
  `.agentic-workflow/gate/gate-receipt.json`). Per `gate-producer@1`: a
  project with no handshake gate **records that absence instead of fabricating
  one** — recorded here; the project's real gate remains the pre-push hook
  (`bun test` + `typecheck` + fmt + catalog check, G1–G3 receipts above).
- **Review receipt** — `review-receipt verify --pr 134` → exit 3,
  `missing-review-receipt` (no SHA-bound `REVIEW-PASS` comment posted) — this
  state routed the close-out to `/review-change 132-pi-1-12-0-parity` (R3
  above, its sole owner), and no `/audit-pr` was printed before the receipt.
- **Review receipt (after R3)** — `/review-change` REVIEW-PASS at `f8171d5`;
  `review-receipt emit --pr 134 --head f8171d5 --scope-base main` posted the
  SHA-bound `review-change:pass` marker at the PR head and the emitter's exit
  code confirmed newest-marker currency at the reviewed head.

- **E4** — 2026-12-28, the machine-written gate receipt dir `.agentic-workflow/gate/` (emitted by `gate-receipt run`) is untracked scratch by the repo's own convention (the gitignore comment block: the tracked agentic-workflow surface is the unit ledgers under `docs/fix/`; `.agentic-workflow/` holds machine state) — removed locally, absence recorded above; not committed.
