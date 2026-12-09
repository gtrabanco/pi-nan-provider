# Issue #68 — one internal module for the bounded sink and the duplicated helpers

https://github.com/gtrabanco/pi-nan-provider/issues/68

Baseline: `main` @ `a689407` (tree clean), `package.json` **1.8.3** —
unpublished (`npm view @gtrabanco/pi-nan-provider version` → `1.8.2`),
`devDependencies` pinned to pi 1.8.0 / pi-ai 1.8.0, Bun 1.4.6 / Node 26.13.0.
Baseline gates on that tree: `bun test` → **767 pass / 0 fail / 4401 expect /
57 files**; `bun run typecheck` → exit 0 (PE-001).

That run reported **12.55 s** wall at host load **6.58 on 6 cores**; the `≤ 5 s`
budget declared in `AGENTS.md` is met at the load #77 measured it under
(2.99–3.14 s at load ~1.7, `docs/fix/issue-77-test-suite-budget/SPEC.md`). The
figure is disclosed as host load, not as a finding of this unit: this change
touches no test setup.

This unit ends the duplications that remain after #77 (which already extracted
the bounded sink): the `isObject` predicate copied in four modules and the
thousands-separator pattern copied in two. It is a pure move — no behaviour
changes, no new configuration surface, no wire change, no live NaN call.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #68"

- **S2** (issue title): "refactor(sinks): extract the bounded-JSONL sink shared
  by mid-convo, response-rays and http-attempts (+ duplicated isObject/format
  helpers)"

- **S3** (issue header): "**Type:** refactor (DRY; no perf claim) · **Scope:**
  `src/mid-convo-system.ts`, `src/response-rays.ts`, `src/http-attempts.ts` +
  duplicated helpers across modules · **Bump:** PATCH (`1.8.z`) — lockstep with
  the verified pi line · **Status:** proposal — cleanup, zero risk, good first
  pick before the perf issues touch the same files."

- **S4** (issue §Goal): "The bounded-JSONL file sink — line counter init from
  the existing file, `appendFileSync` + line bump, `compact()` keeping the
  newest `maxLines` lines, `warnOnce` on first failure — is copied verbatim
  **three times**:" — bullets "`createMidConvoCollapseFileSink()` (issue #58)",
  "`createResponseRayFileSink()` (issue #35 S11)",
  "`createHttpAttemptFileSink()` (issue #49)" — "`countLines`/`compact`/
  `warnOnce`/`counted` are identical in all three; only the file name, the cap
  constant and the warn text differ."

- **S5** (issue §Goal): "Extract one internal `createBoundedJsonlSink({ path,
  maxLines, warnLabel })` and keep each module's public surface
  (`createXxxFileSink`, `defaultXxxPath`, `readXxx`) delegating to it — the
  **read** APIs legitimately differ, the write machinery must not."

- **S6** (issue §Goal): "While there, end the small duplications the survey
  found:" — bullet 1: "`isObject(value)` is declared in **8 modules**
  (sanitizer, cache-anomaly, http-attempts ×2 uses, debug-report, mid-convo,
  response-rays, classifier…) — one shared internal util." — bullet 2: "The
  thousands-separator regex `/\B(?=(\d{3})+(?!\d))/g` exists twice (`usage.ts`
  `formatCount`, `debug-report.ts` `formatInt`)."

- **S7** (issue §Constraints): "Behavior-identical on every path: compact
  timing, warn-once semantics, line counters, `newest-5000/50000` caps. The
  existing suites already pin the sink behavior."

- **S8** (issue §Constraints): "The shared helper lives in one internal module
  (house rule: `nan` stays behind the shared factory; no provider-specific
  files, no subpath pi-ai imports)."

- **S9** (issue §Constraints): "`bun test` + `bun run typecheck` clean; version
  bump in the same PR (PATCH)." — the version half is applied as **no bump**
  (D-68-03: 1.8.3 is in flight and unpublished, so the publish gate already
  fires; the two previous units folded into 1.8.3 under the same reasoning).
  The release record lands inside `[1.8.3]`.

- **S10** (issue §Related): "Do this **first** (or wait for it) relative to the
  hot-path perf issue: it rewrites the same sink code those changes will call,
  so doing it first keeps both diffs clean."

- **S11** (issue §Scope, from S3): the three named modules are "`src/mid-convo-system.ts`,
  `src/response-rays.ts`, `src/http-attempts.ts`" — this unit touches none of
  them beyond the predicate import, because the sink extraction they describe
  already landed (D-68-02).

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S5, S4 | The bounded write machinery has exactly one definition and the three public sink creators delegate to it; no creator carries its own append/compact/warn loop. | `bun test test/issue-68-shared-helpers.test.ts` exits 0, sink group: one `export function createBoundedJsonlSink`, three `create*FileSink` call sites, and no `appendFileSync`/`compact(` inside `src/mid-convo-system.ts`, `src/response-rays.ts`, `src/http-attempts.ts`; `rg -c "export function createBoundedJsonlSink" src/` prints `1` |
| C2 | S6 (bullet 1), S7 | `isObject` has exactly one definition, in one internal module, and every former copy imports it with unchanged semantics (`null` and primitives rejected, arrays accepted). | `bun test test/issue-68-shared-helpers.test.ts` exits 0, predicate group; `rg -c "function isObject\(" src/` prints `1`; `rg -l "from \"./value-utils.ts\"" src/` lists the four former owners |
| C3 | S6 (bullet 1), S7, D-68-01 | The sanitizer's stricter predicate (arrays excluded) survives as its own named function and is not merged into the shared one. | `bun test test/openai-compat-sanitizer.test.ts` exits 0; `rg -c "isObject\(" src/openai-compat-sanitizer.ts` prints no output (exit 1 — no call site, no declaration; the comment naming the shared helper does not count); `rg -c "function isPlainObject" src/openai-compat-sanitizer.ts` prints `1` |
| C4 | S6 (bullet 2), S7 | The thousands-separator pattern is written once, and each call site keeps its own rounding (`Math.trunc` for counts, `Math.round` for averages). | `bun test test/issue-68-shared-helpers.test.ts` exits 0, format group; `rg -c '\\B\(\?=\(' src/` prints `1`; `rg -n "formatThousands\(Math\.trunc" src/usage.ts` and `rg -n "formatThousands\(Math\.round" src/debug-report.ts` each match |
| C5 | S7, S1 (§6 differential) | Behaviour is identical on every touched path: sink file bytes at equal inputs and caps, formatter output over a number matrix, predicate verdicts over a value matrix. | base (`git archive a689407`) vs change differential → `diff` exit 0 over the emitted matrix |
| C6 | S8 | The shared helper is one internal leaf module: no provider-specific file, no `@earendil-works/pi-ai` subpath import. | `rg -n "from \"@earendil-works/pi-ai/" src/` no match (exit 1); `bun test test/provider-factory.test.ts` exits 0 |
| C7 | S9 | No existing expectation changes and both gates stay clean. | `bun test` exits 0 with ≥767 pass / 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` lists only the new file |
| C8 | S9, D-68-03 | No version bump; the release record lands inside the in-flight `[1.8.3]` section. | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `git status --porcelain -- package.json README.md README.es.md` prints nothing; `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md \| rg -c 'issues/68'` prints `1` |
| C9 | S1 (§7) | The repo states the fact where it documents internals, and the session is journaled. | `rg -n "issue #68" AGENTS.md docs/LOGS.md` matches both |
| C10 | S1 (scope), S3 | Nothing else rides along: the diff touches the declared file set only. | `git diff --name-only` (plus untracked) equals the list in `## Scope notes` |
| C11 | S10 | No ordering conflict remains after `main` advanced mid-unit: #64 is merged, the sink extraction (#77) landed before the hot-path work, and #67 merged as `708ff4e` before this branch. The rebase kept #67's grouped pass and this unit's shared formatter. | `git merge-base --is-ancestor origin/main HEAD` exits 0; `rg -c "totalsByModel" src/debug-report.ts` prints `> 1` (the #67 grouped pass survives) and `rg -c "formatThousands\(Math\.round" src/debug-report.ts` prints `1`; the differential against a `708ff4e` archive → `diff` exit 0 (validator corrected 2026-12-09 after `main` moved, see `## Log`) |

## Scope notes

- **D-68-01 — the sanitizer's predicate is not the same function.** S6 calls the
  copies identical; measured, `src/openai-compat-sanitizer.ts:84-86` is
  `typeof value === "object" && value !== null && !Array.isArray(value)` while
  the other four are the bare non-null check (PE-003). Merging them would make
  every `isObject(x)` site in the sanitizer accept arrays — a behaviour change
  S7 forbids. The shared helper serves the four identical copies; the
  sanitizer's predicate stays local, renamed `isPlainObject` so the next reader
  can see why it is not the shared one.
- **D-68-02 — S4/S5 are already discharged.** `src/jsonl-sink.ts` (issue #77,
  `b419125`) owns `createBoundedJsonlSink`, and the three creators delegate to
  it (PE-002). The shipped signature is `{ resolvePath, maxLines, warn }`, not
  S5's sketch `{ path, maxLines, warnLabel }`: `resolvePath` is resolved per
  record because the agent dir moves with `--agent-dir` (AGENTS.md #77 bullet),
  and `warn` lets each sink own its console text. Rewriting a landed signature
  to match a sketch would be a needless behaviour-bearing change, so the row
  becomes a regression guard (C1) instead of an extraction.
- **D-68-03 — no version bump.** Applied as recorded under S9.
- **D-68-04 — one append sink stays outside the bounded writer on purpose.**
  `src/cache-anomaly.ts:100` (`createCacheAnomalyFileSink`) is the fourth JSONL
  writer and it has **no cap**. Routing it through `createBoundedJsonlSink`
  would introduce a cap nobody asked for (a behaviour change, S7) and would
  drop the #17 relapse evidence that the file exists to keep. Recorded as
  belonging to no row; the issue's three sinks are the bounded ones.
- Declared file set (C10): `src/value-utils.ts` (new),
  `src/cache-anomaly.ts`, `src/http-attempts.ts`, `src/debug-report.ts`,
  `src/provider-factory.ts`, `src/openai-compat-sanitizer.ts`, `src/usage.ts`,
  `test/issue-68-shared-helpers.test.ts` (new), `CHANGELOG.md`, `AGENTS.md`,
  `docs/LOGS.md`, and this unit dir (`SPEC.md`, `decisions.md`,
  `diff-probe.ts`). The probe is committed — not left in `/tmp` — so the O5
  differential is reproducible after this session; `tsconfig.json` excludes
  `docs/`, so it never enters the typecheck gate.
- **Rebase note for the verifier:** the sibling branch
  `perf/67-debug-report-indexing` edits the `renderDebugReport` per-model block
  whose `formatInt(...)` call this unit rewrites (PE-006). #67 rebases over this
  change mechanically (one context line); nothing in #67's behaviour depends on
  the helper's name.

### Planning evidence

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | measurement | Baseline gates on the base tree: 767 pass / 0 fail / 4401 expect / 57 files, typecheck exit 0, `package.json` 1.8.3, npm latest 1.8.2, host load 6.58 / 6 cores (the suite reported 12.55 s — load, not a change: #77 measured 2.99–3.14 s at load ~1.7) | `bun test`, `bun run typecheck`, `bun -e 'console.log(require("./package.json").version)'`, `npm view @gtrabanco/pi-nan-provider version`, `/proc/loadavg` on `a689407` | 2026-12-09 (this unit) | O7, C7 |
| PE-002 | pinned-code | The bounded sink exists once and the three public creators delegate: `export function createBoundedJsonlSink` at `src/jsonl-sink.ts:68`; `createHttpAttemptFileSink` (`http-attempts.ts:159`), `createMidConvoCollapseFileSink` (`mid-convo-system.ts:171`) and `createResponseRayFileSink` (`response-rays.ts:59`) each return `createBoundedJsonlSink({ resolvePath, maxLines, warn })` | `rg -n "createBoundedJsonlSink" src/` on this tree | 2026-12-09 (this tree) | O1, C1, D-68-02 |
| PE-003 | pinned-code | Five `isObject` declarations exist, four byte-identical (`typeof value === "object" && value !== null`) at `http-attempts.ts:255`, `cache-anomaly.ts:162`, `debug-report.ts:645`, `provider-factory.ts:122`, and one stricter — `openai-compat-sanitizer.ts:84-86` also requires `!Array.isArray(value)`. The issue's "8 modules" over-counts: `mid-convo-system.ts`, `response-rays.ts` and `context-overflow-classifier.ts` carry no such helper today | `rg -n -A2 "function isObject" src/` on this tree | 2026-12-09 (this tree) | O2, O3, C2, C3, D-68-01 |
| PE-004 | pinned-code | The thousands-separator pattern is written twice: `src/usage.ts:249` inside `formatCount` (with `Math.trunc`) and `src/debug-report.ts:663` inside `formatInt` (with `Math.round`). The regex literal is identical; the rounding is not | `rg -n '\\B\(\?=\(' src/` on this tree | 2026-12-09 (this tree) | O4, C4 |
| PE-005 | pinned-code | Only `src/usage.ts` (`formatCount` at `:248`) and `src/debug-report.ts` (`formatInt` at `:662`, used once at `:1366`) consume those helpers; `formatCount` is exported but no test, script or sibling module imports it | `rg -n "formatCount\|formatInt" src/ test/ scripts/` on this tree | 2026-12-09 (this tree) | O4, O5 |
| PE-006 | pinned-code | The sibling branch `perf/67-debug-report-indexing` touches `src/debug-report.ts` and keeps `formatInt(turns > 0 ? tokens / turns : 0)` as a context line inside its `renderDebugReport` hunk — a one-line rebase, no behavioural coupling | `git diff main...perf/67-debug-report-indexing -- src/debug-report.ts`; `git branch --contains 4706d60` | 2026-12-09 (this tree) | O10, C11 |
| PE-007 | pinned-code | `createCacheAnomalyFileSink` (`src/cache-anomaly.ts:100-117`) is an append-only JSONL writer with no cap and no compact, so it cannot be routed through the bounded sink without adding a cap | `src/cache-anomaly.ts:100-117` on this tree | 2026-12-09 (this tree) | D-68-04, O10 (scope bound) |
| PE-008 | pinned-code | `src/` contains no static or dynamic `@earendil-works/pi-ai/api/...` subpath import (the v0.4.x load-failure rule); the new module imports `node:*`/nothing, so S8's constraint is unaffected by it | `rg -n 'from "@earendil-works/pi-ai/' src/` → no match | 2026-12-09 (this tree) | O6, C6 |
| PE-009 | measurement | The rebase PE-006 predicted happened for real: `main` advanced `a689407 → 708ff4e` (PR #79, issue #67) while this branch was open, and the only conflict was the per-model average call in `src/debug-report.ts` — one line. Resolved keeping #67's grouped `totalsByModel` pass and this unit's `formatThousands(Math.round(...))`. After the rebase the differential against a `708ff4e` archive is byte-identical, so #67's own byte-identical claim and this unit's behaviour hold independently | `git rebase origin/main` (conflict run), `git archive 708ff4e` → `diff-probe.ts` on both sides | 2026-12-09 | O11, C11 |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phase `P1` = RED corpus, `P2` = shared module + the six consumers, `P3` = differential and gates, `P4` = docs and release record.

| obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | S5, S4, PE-002, PE-007 | Invariant: the bounded write machinery keeps exactly one definition and the three public sink creators keep delegating to it — this change must not reintroduce a copy | P1 | Prove the delegation by source scan; touch none of the three creators | `src/jsonl-sink.ts` | `bun test test/issue-68-shared-helpers.test.ts` exits 0 (sink group); `rg -c "export function createBoundedJsonlSink" src/` prints `1` | `## Evidence` row (O1) | verified |
| O2 | S6 (bullet 1), S7, PE-003 | Invariant: one `isObject` definition in one internal module, and its verdicts are unchanged (`null`/primitives rejected, arrays and plain objects accepted) | P2 | Create `src/value-utils.ts`; import it from the four former owners | `src/value-utils.ts`, `src/cache-anomaly.ts`, `src/http-attempts.ts`, `src/debug-report.ts`, `src/provider-factory.ts` | `bun test test/issue-68-shared-helpers.test.ts` exits 0 (predicate group); `rg -c "function isObject\(" src/` prints `1` | `## Evidence` row (O2) | verified |
| O3 | S6 (bullet 1), S7, D-68-01 | Compatibility invariant: the sanitizer keeps rejecting arrays — its predicate stays a distinct local function, never the shared one | P2 | Rename the sanitizer's local helper to `isPlainObject` and document why it differs | `src/openai-compat-sanitizer.ts` | `bun test test/openai-compat-sanitizer.test.ts` exits 0; `rg -c "isObject\(" src/openai-compat-sanitizer.ts` prints `0` (exit 1); `rg -c "function isPlainObject" src/openai-compat-sanitizer.ts` prints `1` | `## Evidence` row (O3) | verified |
| O4 | S6 (bullet 2), S7, PE-004, PE-005 | Invariant: the separator pattern is written once while each call site keeps its own rounding (`trunc` for counts, `round` for averages) | P2 | Add `formatThousands` to the shared module; delegate `formatCount` and the report's average column | `src/value-utils.ts`, `src/usage.ts`, `src/debug-report.ts` | `bun test test/issue-68-shared-helpers.test.ts` exits 0 (format group); `rg -c '\\B\(\?=\(' src/` prints `1`; both call-form greps in C4 match | `## Evidence` row (O4) | verified |
| O5 | S7, S1 (§6 differential), PE-004 | Invariant: behaviour is identical on every touched path — sink file bytes, formatter output and predicate verdicts | P3 | Run one base-vs-change probe over the matrix in `## Evidence` | `docs/fix/issue-68-shared-helpers/SPEC.md` | base (`git archive a689407`) vs change probe → `diff` exit 0 | `## Evidence` row (O5) | verified |
| O6 | S8, PE-008 | Constraint: the shared helper is one internal leaf module — no provider-specific file, no pi-ai subpath import | P2 | Put both helpers in `src/value-utils.ts`; import nothing from pi-ai there | `src/value-utils.ts` | `rg -n 'from "@earendil-works/pi-ai/' src/` no match (exit 1); `bun test test/provider-factory.test.ts` exits 0 | `## Evidence` row (O6) | verified |
| O7 | S9, PE-001 | Invariant: no existing expectation changes and both deterministic gates stay clean | P3 | Run both gates in the foreground; add the new suite instead of editing one | `test/issue-68-shared-helpers.test.ts` | `bun test` exits 0 with ≥767 pass / 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` prints only the new file | `## Evidence` row (O7) | verified |
| O8 | S9, D-68-03 | Use case: a reader of the in-flight `1.8.3` release record finds this change, and the version marker does not move | P4 | Add the `CHANGELOG.md` bullet inside `## [1.8.3]`; leave `package.json` and both README badges alone | `CHANGELOG.md` | `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md \| rg -c 'issues/68'` prints `1`; `git status --porcelain -- package.json README.md README.es.md` prints nothing | `## Evidence` row (O8) | verified |
| O9 | S1 (§7) | Use case: the repo states the shared-internals fact where it documents internals, and the session is journaled | P4 | Add the `AGENTS.md` bullet, the `docs/LOGS.md` entry and this unit's `## Evidence`/`## Log` | `AGENTS.md`, `docs/LOGS.md`, this unit dir | `rg -n "issue #68" AGENTS.md docs/LOGS.md` both match | `## Evidence` row (O9) | verified |
| O10 | S1 (scope), S3, PE-006, PE-007 | Scope invariant: the change touches the declared file set only — no other duplication sweep, no fourth-sink rewrite, no dependency bump | P3 | Keep every edit inside the list in `## Scope notes` | none (constraint) | `git status --porcelain` lists exactly the declared set (plus this unit dir) | `## Evidence` row (O10) | verified |
| O11 | S10, PE-006, PE-009 | Ordering invariant: the ordering the issue asks for is settled and no conflict survives — #64 and the sink extraction (#77) landed before the hot-path work, and #67 merged before this branch; the rebase keeps both sides | P3 | Record the branch state; resolve the predicted one-line conflict on `src/debug-report.ts` | `docs/fix/issue-68-shared-helpers/SPEC.md` | `git merge-base --is-ancestor origin/main HEAD` exits 0; `rg -c "totalsByModel" src/debug-report.ts` prints `> 1`; the differential against a `708ff4e` archive → `diff` exit 0 (validator corrected 2026-12-09, see `## Log`) | `## Evidence` row (O11) | verified |

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-09 | PE-001 baseline (pre-change) | `a689407` tree: `bun test` → **767 pass / 0 fail / 4401 expect / 57 files** (12.55 s at host load 6.58 on 6 cores); `bun run typecheck` → exit 0; `package.json` 1.8.3; npm latest 1.8.2 | ok |
| 2026-12-09 | RED receipt 1 (module absent) | `bun test test/issue-68-shared-helpers.test.ts` on the unmodified tree → **0 pass / 1 fail / 1 error**: `Cannot find module '../src/value-utils.ts'` | ok |
| 2026-12-09 | RED receipt 2 (§3 fixtures first) | `git archive a689407` → `mktemp -d` copy + `node_modules` symlink + a `src/value-utils.ts` shim holding the two pre-change helpers → **7 pass / 5 fail / 45 expect**: the four structural groups fail (`isObject` declared once, four owners import it, sanitizer keeps `isPlainObject`, separator pattern written once, both call forms) while every behavioural group passes — the corpus measures the property, not the export name | ok |
| 2026-12-09 | O1 | sink group green (one `export function createBoundedJsonlSink`, three delegating creators, no `appendFileSync`/`sidecarCompactionPlan`/`keepAfterCompact` in any creator, every sink appends one JSON line per record); `rg -c "export function createBoundedJsonlSink" src/` → `src/jsonl-sink.ts:1` | ok |
| 2026-12-09 | O2 | predicate group green; `rg -n "function isObject\(" src/` → `src/value-utils.ts:16` only, and `formatCount`/`gatewayPairFromChunk`/report rendering keep the verdicts pinned by the behavioural group | ok |
| 2026-12-09 | O3 | `bun test test/openai-compat-sanitizer.test.ts` → 110 pass / 0 fail across the 7 touched-module suites (764 expect); `rg -c "isObject\(" src/openai-compat-sanitizer.ts` → no output, exit 1; `rg -c "function isPlainObject" src/openai-compat-sanitizer.ts` → `1` | ok |
| 2026-12-09 | O4 | format group green; `rg -c '\\B\(\?=\(' src/` → `src/value-utils.ts:1`; `rg -n "formatThousands\(Math\.(trunc\|round)" src/` → `src/usage.ts:250` (`Math.trunc`) and `src/debug-report.ts:1359` (`Math.round`) | ok |
| 2026-12-09 | O5 differential (§6) | `docs/fix/issue-68-shared-helpers/diff-probe.ts`, pristine `git archive a689407` copy vs this tree → `diff` exit 0 over 16,013 bytes: `formatCount` matrix (18 numbers incl. `NaN`/`Infinity`/`1e21`), the full rendered debug-report file set, `gatewayPairFromChunk`/`fingerprintPayload` over 12 chunk shapes, `sanitizeOpenAICompatPayload` over 7 payloads × 3 option sets, the four sink byte streams + both readers, and the provider-factory `stream`/`streamSimple` path over 12 model shapes × 2 option sets. No unasked stdout/stderr/exit difference | ok |
| 2026-12-09 | O6 | `rg -n 'from "@earendil-works/pi-ai/' src/` → no match (exit 1); `bun test test/provider-factory.test.ts` green in the 7-suite run above; `rg -c "@earendil-works/pi-ai" src/value-utils.ts` → `0` | ok |
| 2026-12-09 | O7 | `bun test` → **779 pass / 0 fail / 4454 expect / 58 files** (767 before, +12; 14.61 s at host load 19.97 — load, see `## Scope notes`); `bun run typecheck` → exit 0; `git diff --numstat -- test/` lists no existing test file (the suite is untracked at this point, added whole) | ok |
| 2026-12-09 | O8 | `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md \| rg -c 'issues/68'` → `1`; `git status --porcelain -- package.json README.md README.es.md` → no output | ok |
| 2026-12-09 | O9 | `rg -n "issue #68" AGENTS.md docs/LOGS.md` matches both (this row and the session entry); the unit doc carries `## Evidence`/`## Log` | ok |
| 2026-12-09 | O10 | `git status --porcelain` after staging lists exactly: the seven `src/` files (one new), the new test, `AGENTS.md`, `CHANGELOG.md`, `docs/LOGS.md` and the forced-added unit dir — no dependency, catalog or README file | ok |
| 2026-12-09 | O11 | `git branch --contains 4706d60` → `perf/67-debug-report-indexing` only at first; `main` was not listed, so this change landed first. #64's `96da5f7` is in `main`, so the hot-path rewrite the issue orders itself against already shipped and the O5 differential covers the shared sink code both touch | ok (superseded by the rebase row below) |
| 2026-12-09 | rebase after `main` advanced (PE-009) | `git fetch` → `main` moved `a689407 → 708ff4e` (PR #79, #67 merged) while this branch was open, so PR #80 reported `CONFLICTING`. `git rebase origin/main` conflicted exactly once, in `src/debug-report.ts` (`formatInt(...)` vs the shared formatter) — the single line PE-006 predicted. Resolved keeping #67's grouped `totalsByModel` pass and `formatThousands(Math.round(...))`; `bun run typecheck` exit 0 and the 5 debug-report suites → 60 pass / 0 fail / 332 expect on the resolved commit | ok |
| 2026-12-09 | rebased gates + differential (O5, O11) | `bun test` → **784 pass / 0 fail / 4477 expect / 59 files** (767 original baseline + #67's 5 + this unit's 12; 8.65 s at host load 9.88); `bun run typecheck` → exit 0; differential `708ff4e` archive vs rebased head → `diff` exit 0, 16,013 bytes identical (base and head both measured from the committed probe) | ok |

## Log

- 2026-12-09 — Intent resolved from state before any action: issue #68 `OPEN` /
  `Status: proposal`, no unit dir, the sink extraction already landed under
  #77 (`src/jsonl-sink.ts`, `b419125`) → S4/S5 `empty` (guard only), S6
  `proceed`. S6's "8 modules" and its "identical" claim are measured false
  (PE-003) → D-68-01 keeps the sanitizer's stricter predicate local.
- 2026-12-09 — P0: ledgers cut (`S1..S11`, `C1..C11`, `PE-001..PE-008`,
  `O1..O11`, `decisions.md` with the path-protection record) before the first
  line of code.
- 2026-12-09 — P1: RED corpus written first (`test/issue-68-shared-helpers.test.ts`,
  12 cases) — missing module on the base tree, then 5 structural failures / 7
  behavioural passes against the base archive plus a `value-utils` shim, which
  proves the corpus fails on the property rather than on the export name.
- 2026-12-09 — P2: `src/value-utils.ts` created; the four `isObject` owners and
  the two separator call sites import it; the sanitizer's predicate renamed
  `isPlainObject` with its difference documented in place.
- 2026-12-09 — P3: differential over the six touched modules (pristine base vs
  head) → `diff` exit 0, 16,013 bytes identical; `bun test` 779 pass / 0 fail,
  `bun run typecheck` exit 0.
- 2026-12-09 — P4: `CHANGELOG.md` bullet under `## [1.8.3]`, `AGENTS.md`
  internals bullet, `docs/LOGS.md` session entry, this unit's Evidence rows and
  obligation statuses; no `package.json` bump (D-68-03).
- 2026-12-09 — Handoff: branch `refactor/68-shared-helpers` pushed (pre-push gate
  green) and PR **#80** opened against `main` (title: "refactor(shared): one
  internal module for the value helpers (#68)").
- 2026-12-09 — Rebase (owner instruction: "Create the PR", then `main` moved):
  #67 merged as `708ff4e` (PR #79) while this branch was open, so PR #80 came up
  `CONFLICTING`. `git rebase origin/main` conflicted exactly once — the
  per-model average line in `src/debug-report.ts` (PE-006) — and the resolution
  keeps #67's grouped pass plus this unit's formatter. Two ledger rows were
  **corrected in place, not silently rewritten**: `C11`/`O11` asserted "#67 is
  unmerged", which `main` falsified, and their validators now name the post-
  rebase proof (`merge-base` ancestor, `totalsByModel` present, `708ff4e`-based
  differential). PE-009 records the measured rebase. Both open rows re-verified
  on the rebased head; nothing else moved.
