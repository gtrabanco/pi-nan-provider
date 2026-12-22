# Issue #67 — pre-index the HTTP-attempt join and drop the per-row filters in `/nan-debug`

https://github.com/gtrabanco/pi-nan-provider/issues/67

Baseline: `main` @ `a689407` (tree clean, HEAD == `origin/main`),
`package.json` 1.8.3 (unreleased — npm serves 1.8.2), `devDependencies` pinned
to pi 1.8.0 / pi-ai 1.8.0, Bun 1.4.6.

This unit applies issue #67 as written: the response join and the
anomaly/per-model aggregations of `/nan-debug` become map/group based, with
byte-identical outputs. No new configuration surface, no catalog value, no wire
change, no network call (the report is local-only by contract).

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #67"

- **S2** (issue header): "**Type:** performance (cold path) · **Scope:**
  `src/debug-report.ts` (`buildDebugReport` joins, `renderDebugReport`
  aggregation) · **Bump:** PATCH (`1.8.z`) — lockstep with the verified pi
  line · **Status:** proposal — not implemented."

- **S3** (issue §Goal, item 1): "**O(turns × attempts) join:** for every errored
  turn, `findTerminalAttempt()` linear-scans `attemptsOnly`; additionally, each
  successful turn resolves its terminal attempt with
  `attemptsOnly.find((attempt) => attempt.request_id === responseRow.request_id
&& attempt.attempt_n === responseRow.attempts)` — a linear scan per turn."

- **S4** (issue §Goal, item 2): "**Per-row filtering:** `row.anomalies` runs
  `anomalies.filter(...)` for every aggregate row; `renderDebugReport`'s
  \"per-model avg tokens/turn\" line runs `report.rows.filter(row => row.model
=== model)` once per model → O(rows × models)."

- **S5** (issue §Goal, closing): "On a long reporting window (many
  sessions/attempts) this is the difference between instant and multi-second
  command latency — the same shape gtrabanco/agentic-workflow#867 measured on
  its own doc-query join (seconds → sub-second after prefiltering)."

- **S6** (issue §Proposal 1): "- Prebuild once in `buildDebugReport`:
  `Map<\"request_id\\^@attempt_n\", HttpAttemptRecord>` for the terminal-attempt
  lookup, replacing the per-turn `.find()` calls (`findTerminalAttempt`'s
  window-based correlation for failed requests stays — it is genuinely
  span-based and runs only on errored turns)."

- **S7** (issue §Proposal 2): "- Index anomalies by `model\\^@date` in one pass."

- **S8** (issue §Proposal 3): "- Group model averages in one pass over `rows`."

- **S9** (issue §Proposal, closing): "Outputs stay **byte-identical** —
  `test/issue-49-debug-report.test.ts`, `test/issue-35-debug-report.test.ts`
  and `test/issue-44-nan-debug-interval.test.ts` pin the rendered artifacts."

- **S10** (acceptance 1): "- [ ] The response join and the anomaly/model
  aggregations are map/group based (no per-turn `.find`, no per-row `.filter`
  loops)."

- **S11** (acceptance 2): "- [ ] All report suites pass without touching their
  pinned outputs."

- **S12** (acceptance 3): "- [ ] `bun test` + `bun run typecheck`; version bump
  in the same PR (PATCH)."

- **S13** (acceptance 4): "- [ ] Optional: a timing note in the PR description
  on a large synthetic window (before/after), reproducible from the test
  fixtures."

- **S14** (live owner instruction, 2026-12-09, supersedes S12's bump): "This
  changes must be part of version 1.8.3 which haven't been released yet"

## Assumptions (stated, not requested)

- **A-01** — S12's PATCH bump is superseded by S14: the change rides in the
  still-unreleased **1.8.3** (npm serves 1.8.2). `package.json` stays `1.8.3`,
  both README badges stay `1.8.3`, and the existing `## [1.8.3]` section records
  this issue under `### Changed`. No `## [1.8.4]` section exists. This is the
  same disposition issues #63/#65/#66/#77 took.
- **A-02** — "no per-turn `.find`, no per-row `.filter` loops" (S10) is read as
  the two scans named in S3/S4 only. `findTerminalAttempt`'s own linear walk
  stays (S6 says so explicitly), and the `anomaliesByModelDate` bucket is read
  per row — grouping removes the scan, not the per-row read of its own bucket.
- **A-03** — The join key is `request_id` + `attempt_n` with a NUL separator,
  the same convention the report already uses for composite keys. First
  occurrence wins, which is what the removed `.find()` returned; a plain `set`
  would silently prefer the last duplicate.
- **A-04** — S13's timing note is evidence on a synthetic window built from the
  test fixtures (base archive vs change), not a committed performance gate: a
  wall-clock assertion in the suite would be flaky on a shared host.

## Acceptance criteria

| id  | S#          | Criterion                                                                                                                                                                                      | Check                                                                                                                                                                                                                                                                                                                     |
| :-- | :---------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S1, S6, S10 | The successful-turn terminal attempt is resolved from a prebuilt `(request_id, attempt_n)` index, not from a per-turn scan, and the index keeps the first duplicate the removed scan returned. | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0: the structural group finds no `attemptsOnly.find(` in `src/debug-report.ts` and finds the index build/lookup; the duplicate-key group resolves the turn's `cf_ray` from the first of two identical keys, equal to the in-test legacy `find`               |
| C2  | S1, S7, S10 | `row.anomalies` is filled from an anomaly index grouped once by `model` + `date`, preserving file order per row.                                                                               | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0: the equivalence group compares every row's `anomalies` against the in-test legacy `anomalies.filter(...)` and finds no `anomalies.filter(` in the source                                                                                                  |
| C3  | S1, S8, S10 | The per-model average line is computed from one grouped pass over `rows`, with the same string the filter loop produced.                                                                       | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0: the equivalence group recomputes the preview line with the legacy `rows.filter(...)` and compares it to `renderDebugReport(...).preview`; the structural group finds no `rows.filter((row) => row.model === model)`                                       |
| C4  | S9, S11     | Report outputs stay byte-identical and the three pinned suites pass untouched.                                                                                                                 | `bun test` exits 0 with all report suites green; `git diff --name-only origin/main...HEAD -- test/` lists only `test/issue-67-debug-report-indexing.test.ts`; the base-vs-change differential on the synthetic fixture produces identical rendered files (recorded in `## Evidence`)                                      |
| C5  | S12, S14    | Gates are clean and the version stays in the unreleased 1.8.3 line, with the release record and both badges aligned to it.                                                                     | `bun test` exits 0; `bun run typecheck` exits 0; `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `rg -c "version-1\.8\.3-blue" README.md README.es.md` prints `1` twice; `rg -c '\[#67\]' CHANGELOG.md` prints `1` inside `## [1.8.3]`, and `rg -c '\[1\.8\.4\]' CHANGELOG.md` prints no output |
| C6  | S1, S5, S13 | The change is documented where the repo keeps release/evidence facts, and the timing note is measured on a synthetic window rather than asserted.                                              | `rg -n "issue #67" AGENTS.md docs/LOGS.md docs/fix/issue-67-debug-report-indexing/SPEC.md` matches; `## Evidence` carries the base-vs-change timing rows                                                                                                                                                                  |

## Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                                                                                                                                     | source                                                       | freshness              | affected-decision-or-obligation        |
| :----- | :------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- | :--------------------- | :------------------------------------- |
| PE-001 | measurement    | Baseline at `a689407`: `bun test` → **767 pass / 0 fail / 4401 expect / 57 files** (6.08 s wall on this host, above the AGENTS.md 5 s budget before any change); `bun run typecheck` → exit 0; `package.json` 1.8.3                                                                                                                       | foreground runs in this tree                                 | 2026-12-09 (this unit) | O8, C5                                 |
| PE-002 | pinned-code    | The three scans S3/S4 name exist at HEAD: `attemptsOnly.find(` in the successful-turn join, `anomalies.filter(` in the row loop, `rows.filter((row) => row.model === model)` in `renderDebugReport`                                                                                                                                       | `src/debug-report.ts:1028,1135,1363` (HEAD `a689407`)        | 2026-12-09 (this tree) | O1, O2, O3                             |
| PE-003 | pinned-code    | `findTerminalAttempt` is the span-based correlation for failed turns and runs only inside the `if (errorClass)` branch; S6 keeps it                                                                                                                                                                                                       | `src/debug-report.ts:841-870,1066`                           | 2026-12-09 (this tree) | O1, A-02                               |
| PE-004 | pinned-code    | `HttpResponseRecord.attempts` is the logical request's terminal attempt count and `attempt_n` is 1-based within the request, so `(request_id, attempt_n)` identifies the terminal attempt row                                                                                                                                             | `src/http-attempts.ts:86-87,114-123`                         | 2026-12-09 (this tree) | O1                                     |
| PE-005 | pinned-code    | `readAnomalies` returns records in file order with no sort; the row join is `model` + `detected_at`'s first 10 chars (`date`)                                                                                                                                                                                                             | `src/debug-report.ts:758-772,1135-1137`                      | 2026-12-09 (this tree) | O2                                     |
| PE-006 | pinned-code    | `counts.models` is `[...models].sort()` and every row's model came from a processed turn, so mapping that sorted list over a per-model grouping reproduces the filter loop's order exactly                                                                                                                                                | `src/debug-report.ts:1090,1186,1359-1367`                    | 2026-12-09 (this tree) | O3                                     |
| PE-007 | measurement    | The pinned report suites (`issue-49`, `issue-35`, `issue-44`) are green at baseline and pin rendered artifacts, so they are the byte-identity net for S9                                                                                                                                                                                  | baseline `bun test` above                                    | 2026-12-09 (this unit) | O4                                     |
| PE-008 | unknown        | No measurement of the absolute latency of `buildDebugReport` on a long window exists before this unit; the issue's "multi-second" is its own prose. Owner: this unit's differential measures a synthetic window with the fixtures it owns and records the numbers as evidence, not as a promise                                           | —                                                            | 2026-12-09             | O1, O2, O3, C6                         |
| PE-009 | measurement    | Same-scale re-run of the S13 timing (4,800 turns × 19,200 attempt entries, ~2,000 anomalies, median of 7 builds, two alternating rounds) under host load ≈13–18: base `a689407` median 1302.6 ms / 1514.9 ms vs head 500.6 ms / 599.8 ms — the indexing speedup reproduces directionally (~2.6×), the absolute ms depend on the host load | scratch bench harness in `mktemp -d` (removed after the run) | 2026-12-09             | external-verify advisory 3 disposition |

## Obligations

| obligation-id | authority-source                                      | affected-use-case-or-invariant                                                                                                                                                                                                                              | phase | task                                                                                                                               | implementation-owner                                        | validator                                                                                                                                                                                                                                                                                                 | required-evidence  | status   |
| :------------ | :---------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :--------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------- | :------- |
| O1            | S3, S6, PE-002, PE-003, PE-004                        | Invariant: the successful-turn terminal attempt is a map lookup on `(request_id, attempt_n)`; the first duplicate wins, exactly what the removed `.find()` returned, and the span-based `findTerminalAttempt` for failed turns is untouched                 | P1    | Prebuild the index once from `attemptsOnly` in file order and replace the per-turn `.find()`                                       | `src/debug-report.ts`                                       | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0 with the structural and duplicate-key groups; `rg -c "attemptsOnly\.find\(" src/debug-report.ts` prints no output (exit 1)                                                                                                                 | `## Evidence` (O1) | verified |
| O2            | S4, S7, PE-002, PE-005                                | Invariant: `row.anomalies` carries the same records, in the same file order, as the removed per-row `anomalies.filter(...)`                                                                                                                                 | P1    | Group anomalies once by `model` + `date` and read each row's bucket                                                                | `src/debug-report.ts`                                       | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0 with the equivalence group comparing against the in-test legacy filter; `rg -c "anomalies\.filter\(" src/debug-report.ts` prints no output                                                                                                 | `## Evidence` (O2) | verified |
| O3            | S4, S8, PE-006                                        | Invariant: the "per-model avg tokens/turn" preview line is byte-identical to the filter-loop result for the same report                                                                                                                                     | P1    | Aggregate `{turns, tokens}` per model in one pass over `rows` and render the sorted `counts.models` order                          | `src/debug-report.ts`                                       | `bun test test/issue-67-debug-report-indexing.test.ts` exits 0 with the preview equality (legacy filter recomputed in the test); `rg -c "report\.rows\.filter\(\(row\) => row\.model === model\)" src/debug-report.ts` prints no output                                                                   | `## Evidence` (O3) | verified |
| O4            | S9, S11, PE-007                                       | Compatibility invariant: the default artifact is byte-identical; the three pinned report suites keep their frozen expectations and no existing test file is edited                                                                                          | P2    | Run `bun test` and the base-vs-change differential; touch no existing test                                                         | `test/issue-67-debug-report-indexing.test.ts`               | `bun test` exits 0; the differential `diff` exits 0 over the rendered files; `git diff --name-only origin/main...HEAD -- test/` lists only the new file                                                                                                                                                   | `## Evidence` (O4) | verified |
| O5            | S12                                                   | Invariant: deterministic gates stay clean                                                                                                                                                                                                                   | P2    | Run both gates in the foreground                                                                                                   | none (gate)                                                 | `bun test` exits 0; `bun run typecheck` exits 0                                                                                                                                                                                                                                                           | `## Evidence` (O5) | verified |
| O6            | S12, S14, A-01                                        | Use case: the in-flight 1.8.3 release record names this issue, the package version does not move, and neither README badge drifts                                                                                                                           | P3    | Add the `## [1.8.3]` changelog bullet under `### Changed`; leave `package.json` and both badges at 1.8.3; remove the 1.8.4 markers | `package.json`, `CHANGELOG.md`, `README.md`, `README.es.md` | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `rg -c "version-1\.8\.3-blue" README.md README.es.md` prints `1` twice; `rg -c '\[#67\]' CHANGELOG.md` prints `1` inside `[1.8.3]`; `rg -c '\[1\.8\.4\]' CHANGELOG.md` prints no output (exit 1)                                | `## Evidence` (O6) | verified |
| O7            | S1, S5, S13                                           | Use case: the repo's own records describe the change (read-path note, session log, unit evidence/timing)                                                                                                                                                    | P3    | Add the `AGENTS.md` bullet, append the `docs/LOGS.md` entry, fill `## Evidence`/`## Log` and the timing note                       | `AGENTS.md`, `docs/LOGS.md`, this unit doc                  | `rg -n "issue #67" AGENTS.md docs/LOGS.md docs/fix/issue-67-debug-report-indexing/SPEC.md` matches each; `## Evidence` carries the before/after timing                                                                                                                                                    | `## Evidence` (O7) | verified |
| O8            | S1 (triage of external-verify advisory 1, 2026-12-09) | Evidence-ledger truthfulness: the issue #67 commits row names the branch the work-unit commits actually live on (`perf/67-debug-report-indexing`), not `main` — `git branch --contains 4706d60` lists only that branch and `origin/main` stays at `a689407` | P4    | Correct the branch name in the `## Evidence` commits row                                                                           | `docs/fix/issue-67-debug-report-indexing/SPEC.md`           | `rg -c "commits on \x60perf/67-debug-report-indexing" docs/fix/issue-67-debug-report-indexing/SPEC.md` prints `1` (the corrected row only — `\x60` keeps the pattern from matching its own cell); `rg -c "commits on \x60main" docs/fix/issue-67-debug-report-indexing/SPEC.md` prints no output (exit 1) | `## Evidence` (O8) | verified |

## Scope notes

- **No behavior is redefined.** The only semantic decision is duplicate handling:
  first occurrence wins, which is what `Array#find` returned. The map is built in
  `attemptsOnly` order and never overwrites.
- **`findTerminalAttempt` still walks `attemptsOnly`.** It is span-based (model +
  turn window + the 60 s retry delay) and runs only on errored turns, exactly as
  S6 says. Indexing it would change its contract and is out of scope.
- **The anomaly bucket is still read per row.** S10 forbids the per-row _scan_;
  grouping replaces it. Each row maps its own bucket to fresh `{kind, detected_at}`
  objects, preserving the old output object shape.
- **Timing (S13) is evidence, not a gate.** Measured on a synthetic fixture via a
  scratch script run against a base archive and this tree (§6 differential).

## Evidence

| date       | work                                                                                      | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | checks       |
| :--------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------- |
| 2026-12-09 | PE-001 baseline                                                                           | `bun test` → **767 pass / 0 fail / 4401 expect / 57 files** (6.08 s); `bun run typecheck` → exit 0; `package.json` 1.8.3                                                                                                                                                                                                                                                                                                                                                                 | ok           |
| 2026-12-09 | PE-002 / PE-005 pinned scans                                                              | on `a689407`: `git show a689407:src/debug-report.ts \| rg -n "attemptsOnly\.find                                                                                                                                                                                                                                                                                                                                                                                                         | rows\.filter | anomalies$"` → lines 1028, 1135, 1363 (the three scans S3/S4 name) | ok  |
| 2026-12-09 | O1, O2, O3 RED receipt (§2)                                                               | `bun test test/issue-67-debug-report-indexing.test.ts` on the unmodified tree → **2 pass / 3 fail**: the three structural groups fail (`attemptsOnly.find`, `anomalies.filter`, `report.rows.filter` still in the source); the two pre-change behaviour guards pass                                                                                                                                                                                                                      | ok           |
| 2026-12-09 | O1                                                                                        | after the index: unit suite **5 pass / 0 fail**; the duplicate-key test resolves `cf_ray` = `ray-terminal-first` (the earlier rejected attempt and the later duplicate both lose) and equals the in-test legacy `find`; `rg -c "attemptsOnly\.find\(" src/debug-report.ts` → no output, exit 1                                                                                                                                                                                           | ok           |
| 2026-12-09 | O2                                                                                        | unit suite, equivalence group: every row's `anomalies` equals the in-test `anomalies.filter(model, date)` reference (file order, fresh objects); `rg -c "anomalies\.filter\(" src/debug-report.ts` → no output                                                                                                                                                                                                                                                                           | ok           |
| 2026-12-09 | O3                                                                                        | unit suite, preview group: `renderDebugReport(report).preview` carries the line recomputed with the legacy `rows.filter(...)` (`gemma4 50 · qwen3.6 255`); `rg -c "report\.rows\.filter\(" src/debug-report.ts` → no output                                                                                                                                                                                                                                                              | ok           |
| 2026-12-09 | O4 differential (§6)                                                                      | one scratch harness (removed after the run; the committed fixture lives in `test/issue-67-debug-report-indexing.test.ts`) rendered the same synthetic fixture (3 sessions, 3 models, 2 dates, rejected+terminal+duplicate attempt keys, response rays, 4 anomalies, an error turn, opt-in `sessions/`) on a `git archive a689407` copy and on this tree → both exit 0, outputs 24,176 bytes each, `diff` exit **0** (report JSON, rendered files, preview and the zip SHA-256 identical) | ok           |
| 2026-12-09 | O4 pinned suites                                                                          | `bun test` → **772 pass / 0 fail / 4424 expect / 58 files** (5.04 / 5.60 / 5.71 s over three runs on this host; baseline above was 6.08 s — this host already exceeded the 5 s budget before the change); `git status --porcelain -- test/` → `?? test/issue-67-debug-report-indexing.test.ts` only, `git diff --name-only -- test/` → no output (no existing test edited); the #35/#44/#49 report suites pass untouched                                                                 | ok           |
| 2026-12-09 | O5                                                                                        | `bun run typecheck` → exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ok           |
| 2026-12-09 | S13 timing note (A-04)                                                                    | large synthetic window (120 sessions × 40 turns = 4,800 turns, 19,200 attempt rows in 3-attempt requests, 2,000 anomalies), median of 7 builds, 5 alternating runs: **base 689.32 ms → change 211.53 ms** build (base runs 600.85/689.32/730.49/687.59/775.72; change 260.04/196.15/211.53/231.62/207.18). Render stays serialization-dominated and is not claimed as faster (base 112.1–220.8 ms, change 110.9–170.0 ms across the same runs)                                           | ok           |
| 2026-12-09 | O6 (S14 correction)                                                                       | after the owner superseded the bump: `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `rg -c "version-1\.8\.3-blue" README.md README.es.md` → `1` each; `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md \| rg -c '\[#67\]'` → `1`; `rg -c '\[1\.8\.4\]' CHANGELOG.md` → no output (exit 1); `rg -c '\[#67\]' CHANGELOG.md` → `1`                                                                                                                             | ok           |
| 2026-12-09 | O7                                                                                        | `AGENTS.md` bullet added, `docs/LOGS.md` session entry appended, this unit's Evidence/Log filled; `rg -n "issue #67" AGENTS.md docs/LOGS.md docs/fix/issue-67-debug-report-indexing/SPEC.md` matches each                                                                                                                                                                                                                                                                                | ok           |
| 2026-12-09 | commits                                                                                   | `perf(debug)` + `docs` work-unit commits on `perf/67-debug-report-indexing` (not on `main`: `origin/main` stays at `a689407`); `git diff --name-only origin/main...HEAD -- test/` lists only `test/issue-67-debug-report-indexing.test.ts`                                                                                                                                                                                                                                               | ok           |
| 2026-12-09 | external-verify correction — advisory 1 (O8)                                              | receipt head `13be889`: the commits row claimed the work-unit commits were "on `main`" — `git branch --contains 4706d60` lists only `perf/67-debug-report-indexing` while `origin/main` stays at `a689407`. Row corrected to name the branch; both O8 validators re-run in the foreground (positive prints `1`, old wording absent, exit 1)                                                                                                                                              | ok           |
| 2026-12-09 | external-verify advisory 2 — disposition: not fixed (owner decision named in the handoff) | the issue #77 child-process test's 5 s per-test timeout flake reproduces at base `a689407` (3/3 failing runs under load 13–20, identical at head) and is already recorded in #77's own `PE-004` ("one 5 s-timeout flake under load 18"); the file is path-protected by that unit, and raising its timeout would be changing a test to pass it (repo rule) plus a motivated exception only the owner can grant (AGENTS.md test-suite budget). Out of this unit's scope — no edit made     | n/a          |
| 2026-12-09 | external-verify advisory 3 — disposition: n/a (measurement kept)                          | the `689 ms → 211 ms` figure stays as this unit measured it (qualified "Measured on …", S13/A-04 evidence-not-gate); `PE-009` records the independent same-scale re-run (base 1302.6/1514.9 ms vs head 500.6/599.8 ms under load ≈13–18) — direction and ~2.6× ratio confirmed, absolutes load-dependent, so the published numbers are not rewritten from a differently-loaded sample                                                                                                    | n/a          |

## Log

- 2026-12-09 — Intent resolved from state: no unit dir, issue #67 `OPEN` with
  `Status: proposal — not implemented`, HEAD `a689407` == `origin/main` → `proceed`.
  No live NaN call is involved.
- 2026-12-09 — P0: ledgers cut (`SPEC.md` with `S1..S13`, `C1..C6`,
  `PE-001..PE-008`, `O1..O7`) before the first line of code.
- 2026-12-09 — P1: RED corpus written first (`test/issue-67-debug-report-indexing.test.ts`,
  5 tests) and validated on the unmodified tree — 3 structural groups fail, the 2
  behaviour guards pass. `A-02`/`D-67-02` keep `findTerminalAttempt`'s span scan.
- 2026-12-09 — P1: `src/debug-report.ts` builds `terminalAttemptByRequest`
  (first-wins) and `anomaliesByModelDate` once, reads each row's bucket, and
  `renderDebugReport` aggregates `totalsByModel` in one pass. Unit suite green.
- 2026-12-09 — P2: base-vs-change differential byte-identical (report, rendered
  files, zip hash) and the timing note measured (build 689 → 211 ms).
- 2026-12-09 — P3: `package.json` stays 1.8.3, the `## [1.8.3]` changelog
  section gains this issue's bullet, both README badges stay 1.8.3,
  `AGENTS.md` bullet added; both gates green.
- 2026-12-09 — S14 (owner): the first pass cut 1.8.4 per S12; the owner
  corrected it ("This changes must be part of version 1.8.3 which haven't been
  released yet"). Version, badges and the changelog section were reverted to the
  unreleased 1.8.3 in the same unit; C5/O6/A-01 and D-67-05 record the
  supersession, and no 1.8.4 marker remains.
- 2026-12-09 — Correction batch on the `EXTERNAL VERIFY` receipt (0 blockers, 3
  advisories; §9 bounds): advisory 1 fixed as O8 (P4 — ledger frozen before the
  edit; the first validator draft self-matched its own ledger cell, so the
  pattern now uses `\x60` for the backtick and re-ran green: positive prints
  `1`, old wording absent); advisory 2 dispositioned **not fixed**
  (base-reproducing #77 timeout flake, another unit's path-protected test, the
  repo's never-change-a-test rule and the owner's motivated-exception gate);
  advisory 3 dispositioned **n/a** with PE-009's independent re-measurement.
  Docs-only batch: no `src/`, `test/` or `scripts/` file touched.
