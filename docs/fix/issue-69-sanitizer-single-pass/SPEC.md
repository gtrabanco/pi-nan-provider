# Issue #69 — one ordered pass over the payload: sanitize + tool-call reconcile

https://github.com/gtrabanco/pi-nan-provider/issues/69

Baseline: `main` @ `4e1ddf2` (tree clean except the untracked `.pi/`), `package.json`
**1.8.3** — unpublished (`npm view @gtrabanco/pi-nan-provider version` → `1.8.2`),
`devDependencies` pinned to pi 1.8.0 / pi-ai 1.8.0, Bun 1.4.6 / Node 26.13.0.
Baseline gates on that tree: `bun test` → **784 pass / 0 fail / 4477 expect / 59
files** (12.40 s at host load 13.09 on 6 cores); `bun run typecheck` → exit 0
(PE-001). The `≤ 5 s` suite budget declared in `AGENTS.md` is measured at the load
#77 recorded it under; the figure above is disclosed as host load, not as a
finding — this unit adds no suite and touches no test setup.

The issue is a **proposal** whose own text makes it optional and names the
disqualifier: S7 "Do not degrade clarity for ~3 ms … If the fused pass needs
gymnastics to stay identical, keep the two passes and drop this issue", and S10
"success is ~3 ms, failure to achieve it is a valid `wontfix` close".

**Outcome: `wontfix`, on the measurement.** The premise does not reproduce — the
two-walk sanitizer costs **0.3–0.5 ms** per turn on the real wire shape of a
488k-token / 1200-message payload, not the issue's ~9.2 ms, so there is no ~3 ms to
win; the fused candidate is byte-identical (proven) but measured between −28 % and
+17 % of that sub-millisecond figure depending on the run, i.e. inside the host's
noise floor. Nothing under `src/` changes. The candidate, the equivalence proof and
the benchmark ship with this unit so the decision can be re-checked, and reversed
by one file swap, instead of being re-argued from memory. See `## Outcome` and
`decisions.md` D-69-08.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #69"

- **S2** (issue title): "perf(sanitizer): single-pass sanitize + tool-call
  reconcile with byte-identical output (optional)"

- **S3** (issue header): "**Type:** performance (optional) · **Scope:**
  `src/openai-compat-sanitizer.ts` · **Bump:** PATCH (`1.8.z`) — lockstep with
  the verified pi line · **Status:** proposal — **optional and riskier**;
  separate PR, take it only if the fused pass stays as readable as the current
  two."

- **S4** (issue §Goal): "`sanitizeOpenAICompatPayload()` walks the message list
  **twice**: `messages.map(sanitizeMessage)` (rebuilding assistant messages,
  folding content parts) and then `reconcileToolCalls(out.messages)` re-walking
  the full list to bind announced calls with their results (issue #52).
  Measured at 562k tokens / 1200 messages: **~9.2 ms per turn**; a fused single
  walk measures ~30-40% less (~6 ms)."

- **S5** (issue §Proposal): "Fuse the two walks into one ordered pass that
  carries the reconcile state (`announced` ids + cursor, call ids seen) while
  rebuilding messages — producing the **exact same objects** in the same order,
  with the same repair rules and the same drops."

- **S6** (issue §The contract that makes this optional, bullet 1):
  "`test/openai-compat-sanitizer.test.ts` pins the sanitizer outputs
  exhaustively; `test/issue-52-empty-tool-call-ids.test.ts` pins the reconcile
  rules (deterministic fallback ids, real ids never rewritten, results without
  a call dropped). Byte-identical output is the acceptance bar — no behavior
  tuning may slip in."

- **S7** (issue §The contract that makes this optional, bullet 2): "Do **not**
  degrade clarity for ~3 ms: the two-step version documents the separate
  concerns (schema conformance vs. id reconciliation). If the fused pass needs
  gymnastics to stay identical, keep the two passes and drop this issue."

- **S8** (issue §Acceptance criteria 1): "Byte-identical outputs across the full
  sanitizer + issue-#52 fixture matrix."

- **S9** (issue §Acceptance criteria 2): "`bun test` + `bun run typecheck` clean;
  version bump in the same PR (PATCH)."

- **S10** (issue §Acceptance criteria 3): "PR description carries the
  before/after micro-benchmark (same 562k-token turn; success is ~3 ms, failure
  to achieve it is a valid "wontfix" close)."

- **S11** (issue §Related): "Depends on nothing; pure
  `src/openai-compat-sanitizer.ts` rewrite. Consider only after the hot-path
  issue lands (both touch the same per-turn budget; together they cap the
  package's added CPU)."

## Acceptance criteria

Frozen at cut; `## Outcome` maps each one to what actually happened. The bar does
not move to match the result.

| id  | S#          | Criterion                                                                                                                                | Check                                                                                                                                                                                |
| :-- | :---------- | :--------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S2      | The applied work is this issue's: issue #69 is `OPEN` and its unit dir exists for the first time.                                        | `gh issue view 69 --json state` reports `OPEN`                                                                                                                                       |
| C2  | S4, S5      | The payload's message list is walked **once**: a message is no longer sanitized in one pass and reconciled in a second.                  | a counting proxy over `payload.messages` records fewer than `2 × messages` indexed reads on the shipped module (the two-pass module records `2n + k`)                                |
| C3  | S3, S7      | The fused pass remains one flat loop with the binding window named in place — no state machine, no duplicated repair rules.              | `rg -c "function reconcileToolCalls" <shipped module>` prints nothing (exit 1); `rg -c "for \\(let index = 0" <shipped module>` prints `1`                                           |
| C4  | S5, S6      | Byte-identical output on the frozen corpus: same objects, same order, same repairs, same drops.                                          | `diff-probe.ts` exits 0 printing `identical` for shipped vs candidate                                                                                                                |
| C5  | S6          | The two suites the issue names still pin the same behaviour — untouched.                                                                 | `git diff --numstat -- test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` prints nothing; both suites exit 0                                            |
| C6  | S8          | The differential over the full sanitizer + #52 fixture matrix, plus a seeded random matrix, is byte-identical.                           | `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts src/openai-compat-sanitizer.ts bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts` prints `identical` and exits 0 |
| C7  | S9          | Both deterministic gates are clean and no existing expectation changes.                                                                  | `bun test` exits 0 with ≥784 pass / 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` lists nothing                                                                 |
| C8  | S9, D-69-04 | The version disposition is recorded and the marker does not move on a change that ships no code.                                         | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `git status --porcelain -- package.json README.md README.es.md CHANGELOG.md` prints nothing                |
| C9  | S10         | The before/after micro-benchmark on the 488k-token / 1200-message turn is measured and recorded, and the verdict follows S10's own rule. | `bun bench/issue-69-sanitizer-single-pass/bench.ts …` prints the medians and mins quoted in `## Outcome`                                                                             |
| C10 | S11         | The ordering the issue asks for is settled: the hot-path issue (#64) already landed.                                                     | `git merge-base --is-ancestor 96da5f7 HEAD` exits 0                                                                                                                                  |

## Outcome

**No `src/` change ships.** The fused candidate exists, is proven equivalent, and
is kept in this unit dir as evidence; the shipped module keeps its two walks.

| criterion | outcome                   | proof                                                                                                                                           |
| :-------- | :------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1        | **met**                   | `4e1ddf2`, issue `OPEN`, this unit dir is new                                                                                                   |
| C2        | **not met, by decision**  | the one-walk property exists only in `single-pass-candidate.ts`; the shipped module still walks twice (PE-002) and D-69-08 records why it stays |
| C3        | **not met, by decision**  | same file; the candidate's loop is what C3 would have pinned                                                                                    |
| C4        | **met for the candidate** | `diff-probe.ts` → `identical across 4152 cases` (38 curated × 4 option sets + 4000 seeded-fuzz payloads)                                        |
| C5        | **met**                   | both suites untouched and green (33 cases)                                                                                                      |
| C6        | **met**                   | the same `diff-probe.ts` run above                                                                                                              |
| C7        | **met**                   | `bun test` 784 pass / 0 fail; `bun run typecheck` exit 0; no `test/` change at all                                                              |
| C8        | **met**                   | `package.json` 1.8.3, `CHANGELOG.md` untouched — a rejected proposal is not a release                                                           |
| C9        | **met**                   | the measurement below, and it is what produced the verdict                                                                                      |
| C10       | **met**                   | `96da5f7` is an ancestor of `4e1ddf2`                                                                                                           |

Measured (Bun 1.4.6, 6 cores, host load 5.8 / 9.2 / 10.7), 1200 messages per
shape, 40 warm runs per side, `min` = least-interrupted run. These are the final
verification numbers; five earlier 40-round runs on a busier host (load 6.3–8.1)
moved the shipped medians by ±20 % without changing the picture:

| shape                              |  tokens | shipped `sanitize` median / min | fused median / min | shipped sanitize+stringify |
| :--------------------------------- | ------: | :------------------------------ | :----------------- | :------------------------- |
| tool-turn (the wire shape)         | 488,117 | **0.454 / 0.304 ms**            | 0.453 / 0.262 ms   | 2.18 / 1.58 ms             |
| tool-dense (3 calls per assistant) | 482,883 | **0.297 / 0.221 ms**            | 0.289 / 0.221 ms   | 1.63 / 1.24 ms             |
| array-heavy (not the wire shape)   | 495,716 | **1.517 / 1.116 ms**            | 1.845 / 1.463 ms   | 3.05 / 2.44 ms             |

Across the repeated runs the shipped sanitizer never exceeded **0.52 ms** on a wire
shape (0.30–0.52 ms median, 0.22–0.35 ms least-interrupted), the fused delta
stayed between −22 % and +17 % on the same code, and the array-heavy shape was
**consistently slower** fused (1.45–1.91 ms → 1.85–2.06 ms). The absolute figure
the issue proposes to win (~3 ms, from a ~9.2 ms baseline) is an order of magnitude
larger than the **entire** step being optimised: `0.3–0.5 ms` on the wire shape,
`1.1–1.9 ms` even on a shape pi-ai never produces. A `wontfix` is what S10
prescribes for that.

## Scope notes

- **D-69-01 — the candidate's lookahead reads the source list, and that is
  provably equivalent.** The shipped `reconcileToolCalls` gathers a result's
  `tool_call_id` from the _sanitized_ array
  (`src/openai-compat-sanitizer.ts:305-312`); `sanitizeMessage` rewrites only
  `assistant` messages (`:197-238`), so a `tool` message's `role` and
  `tool_call_id` are identical on both sides. The candidate therefore reads them
  one message ahead, from the incoming list. The equivalence is not an argument:
  `diff-probe.ts` proves it over the curated matrix and 4000 seeded-fuzz payloads
  (O5/C6).
- **D-69-02 — the candidate keeps the binding window positional.** `announced`
  ids and their cursor reset on every message that is neither an assistant
  announcing calls nor a result answering them; a result is dropped only when its
  `tool_call_id` is empty **and** no announced call is left to bind it to. Same
  three resets, one branch.
- **D-69-03 — the candidate adds no export, no option, no configuration.**
  `SanitizerOptions`, `sanitizeOpenAICompatPayload`,
  `wrapApiForStrictSanitization` and every repair rule are untouched in both
  versions; the candidate folds the private `reconcileToolCalls` into the loop and
  keeps `repairToolCall` as a named helper, because the repair rules are the part
  S7 says must stay legible.
- **D-69-04 — no version bump, and none is due.** S9 asks for a PATCH bump for a
  code change; this unit ships **no code**, so nothing is released and
  `package.json` stays `1.8.3` (already ahead of npm's `1.8.2`). Nothing in
  `CHANGELOG.md` moves either: a rejected proposal is not a release record. Had
  the change shipped, the same no-bump reasoning as `D-68-03` would apply — the
  in-flight `[1.8.3]` section already satisfies the publish gate.
- **D-69-05 — the READMEs stay untouched.** There is no user-visible behaviour to
  document: no payload byte, repair rule, drop or option changed. The durable fact
  lands in `AGENTS.md` (the repo's internals record) and `docs/LOGS.md`.
- **D-69-06 — S10's "PR description" half is not applicable in this session.**
  The owner instruction is "Apply to this repository: issue #69" under a workflow
  that hands the diff to the owner as the external verifier, so no PR is opened
  and no forge text is written. The benchmark S10 requires is measured, recorded
  in `## Outcome`, and reproducible with `bench.ts`.
- **D-69-07 — the bench measures the sanitizer, not the whole wrapper chain.**
  The wrapper chain's own cost is #64's measured territory (`AGENTS.md`, #64
  bullet: 185.6 → 46.9 ms per turn at 562k tokens); mixing the two would hide a
  sub-millisecond step inside a 47 ms constant. `sanitize` and
  `sanitize + stringify` are reported separately for that reason.
- **D-69-08 — the candidate is rejected and kept as evidence.** Criteria C2/C3 are
  not met because shipping the candidate would trade a two-function design whose
  separation documents two concerns (schema conformance vs. id reconciliation) for
  a measured 0.03–0.05 ms in the best run and a _regression_ on the array-heavy
  shape — against S7's explicit instruction. The candidate,
  `single-pass-candidate.ts`, stays next to this doc with a banner: it is not
  imported by `src/`, `test/` or `scripts/`, so it cannot affect the build. To
  reverse the decision: `diff-probe.ts` (must print `identical`), then
  `bench.ts` on a quiet host, then copy the candidate over
  `src/openai-compat-sanitizer.ts` — after the payload shapes or the engine
  change enough to make the fused walk win.

## Tasks

- **P1** — Freeze the corpus and the candidate: the unit doc, `decisions.md`, the
  fused implementation, the differential probe and the benchmark, before any
  verdict (validator: `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts
src/openai-compat-sanitizer.ts bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts`
  exits 0 printing `identical`)
- **P2** — Prove equivalence over the curated matrix and a seeded random matrix
  (validator: same command, `identical across 4152 cases`)
- **P3** — Measure the 488k-token / 1200-message turn on three shapes and record
  the verdict (validator: `bench.ts` prints both medians and mins for every
  shape)
- **P4** — Record the decision and the durable fact: `AGENTS.md` bullet,
  `docs/LOGS.md` entry, this doc's `## Outcome`/`## Evidence`/`## Log`
  (validator: `rg -n "issue #69" AGENTS.md docs/LOGS.md` matches both)
- **P5** — Whole-unit verification: both gates in the foreground (validator:
  `bun test` exits 0 and `bun run typecheck` exits 0)

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | source                                                                                                                                                     | freshness                       | affected-decision-or-obligation |
| :----- | :------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------ | :------------------------------ |
| PE-001 | measurement    | Baseline gates on `4e1ddf2`: 784 pass / 0 fail / 4477 expect / 59 files (12.40 s at host load 13.09 on 6 cores), `bun run typecheck` exit 0, `package.json` 1.8.3, npm latest 1.8.2                                                                                                                                                                                                                                                                                      | `bun test`, `bun run typecheck`, `bun -e 'console.log(require("./package.json").version)'`, `npm view @gtrabanco/pi-nan-provider version`, `/proc/loadavg` | 2026-12-09 (this unit)          | O7, C7                          |
| PE-002 | pinned-code    | The two walks exist as the issue describes: `const messages = payload.messages.map(sanitizeMessage)` at `src/openai-compat-sanitizer.ts:372` and `out.messages = reconcileToolCalls(out.messages)` at `:381`; `reconcileToolCalls` is a separate full-list pass at `:282-347`                                                                                                                                                                                            | `rg -n "messages.map\(sanitizeMessage\)\|reconcileToolCalls" src/openai-compat-sanitizer.ts`                                                               | 2026-12-09 (this tree)          | O1, O2, C2, C3                  |
| PE-003 | pinned-code    | `sanitizeMessage` rewrites `assistant` messages only (`:197-238`, `if (message.role !== "assistant") return message;`), so a `tool` message's `role`/`tool_call_id` reads identically from the incoming list and from the sanitized list — the candidate's lookahead can move to the source with no behaviour change                                                                                                                                                     | `src/openai-compat-sanitizer.ts:197-238`, `:305-312`                                                                                                       | 2026-12-09 (this tree)          | O3, D-69-01                     |
| PE-004 | pinned-code    | The reconcile rules the candidate must keep are three and no more: an empty call id takes the answering result's real id, else `call_<name>_<messageIndex>_<callIndex>`; an empty `function.name` becomes `function`; a result with an empty id and nothing to bind to is dropped. Real ids, `type !== "function"` grammar calls and unrelated fields are untouched                                                                                                      | `src/openai-compat-sanitizer.ts:243-347`                                                                                                                   | 2026-12-09 (this tree)          | O3, O4, C4                      |
| PE-005 | pinned-code    | Both suites the issue names assert deep equality (`toEqual`) or JSON strings, never object identity, so rebuilding messages inside one pass is unobservable to them: `test/openai-compat-sanitizer.test.ts` (24 cases) and `test/issue-52-empty-tool-call-ids.test.ts` (12 cases, 33 tests total)                                                                                                                                                                        | `rg -n "toBe\(payload\)\|toEqual\|JSON.stringify" test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts`                          | 2026-12-09 (this tree)          | O4, C5                          |
| PE-006 | unknown        | The issue's own figures — "~9.2 ms per turn" for the two-pass sanitizer and "~30-40 % less" for a fused walk at 562k tokens / 1200 messages — are the reporter's claim, not a measurement of this tree. Owner: this unit; measured, and **not reproduced** (PE-008)                                                                                                                                                                                                      | issue #69 §Goal; no local run recorded before this unit                                                                                                    | 2026-12-09 (claim date unknown) | O6, C9, D-69-08                 |
| PE-007 | pinned-code    | `issue #64` already landed (`96da5f7`, the per-turn serialization work) and is an ancestor of `4e1ddf2`, so the ordering S11 asks for is satisfied                                                                                                                                                                                                                                                                                                                       | `git merge-base --is-ancestor 96da5f7 HEAD` → exit 0                                                                                                       | 2026-12-09 (this tree)          | O8, C10                         |
| PE-008 | measurement    | Measured on this tree: the shipped sanitizer costs **0.30–0.52 ms** median (0.22–0.35 ms least-interrupted) on the wire shape of a 488k-token / 1200-message turn across six 40-round runs, and 1.45–1.91 ms on an array-heavy shape pi-ai never produces; the fused candidate's delta flipped sign (−22 % … +17 %) and regressed consistently on the array-heavy shape. The issue's ~9.2 ms baseline and its ~3 ms prize are an order of magnitude above the whole step | `bench.ts` on `src/openai-compat-sanitizer.ts` vs `single-pass-candidate.ts`, 40 warm runs per side, host load 5.8–8.1                                     | 2026-12-09 (this unit)          | O6, C9, D-69-08                 |
| PE-009 | pinned-code    | `src/openai-compat-sanitizer.ts` imports nothing from `@earendil-works/pi-ai` and takes no dependency on pi-ai's message transformer; the rewrite was a pure local function over the payload, so no pi-ai contract row moves and no dependency bump is implied                                                                                                                                                                                                           | `rg -n '^import' src/openai-compat-sanitizer.ts` → no match                                                                                                | 2026-12-09 (this tree)          | O9, C10                         |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phase `P1` = frozen corpus, `P2` = equivalence, `P3` = measurement, `P4` = docs,
`P5` = whole-unit verification. Rows O1/O2/O9 were **corrected in place** after the
measurement flipped the decision from ship to `wontfix`; the correction, and why,
is in `## Log` and `decisions.md` D-69-08.

| obligation-id | authority-source                  | affected-use-case-or-invariant                                                                                                                                                                                                                | phase | task                                                               | implementation-owner                                                                | validator                                                                                                                                                                                                                                                                           | required-evidence       | status                                                                       |
| :------------ | :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :----------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- | :--------------------------------------------------------------------------- |
| O1            | S4, S5, PE-002, PE-008, D-69-08   | The one-walk property the issue asks for is **not shipped**: measured against the whole step it buys 0.03–0.05 ms at best, inside the host's noise floor, and reverses on the array-heavy shape, so S7 forbids the trade                      | P1    | Keep the fused loop in the unit's candidate file, out of the build | `bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts`                     | `rg -c "function reconcileToolCalls" src/openai-compat-sanitizer.ts` prints `1` (the shipped two-pass module still owns the walk) and `rg -c "for \\(let index = 0" src/openai-compat-sanitizer.ts` prints nothing (exit 1)                                                         | `## Evidence` row (O1)  | n/a — evidence: D-69-08 + PE-008 (no win worth the clarity S7 protects)      |
| O2            | S5, PE-003, D-69-01               | If the candidate is ever applied, the result ids the repair prefers must still be the real ones that answer the assistant message — reading them one message ahead must not change which id wins                                              | P2    | Prove the candidate's lookahead equivalent to the shipped gather   | `bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts`                     | `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts src/openai-compat-sanitizer.ts bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts` prints `identical` and exits 0 (curated matrix incl. `pairwise-empty-ids`, `window-reset-by-user`, `more-results-than-calls`) | `## Evidence` row (O2)  | n/a — evidence: the equivalence is proven, the candidate is not shipped (O1) |
| O3            | S6, S8, PE-004, D-69-01           | Invariant: the three repair rules and the drop are unchanged by the candidate — empty call id ← answering result id, else deterministic fallback; empty name → `function`; unbound empty result dropped; real ids and grammar calls untouched | P2    | Compare every curated #52 shape through both modules               | `bench/issue-69-sanitizer-single-pass/diff-probe.ts`                                | the same probe run: curated cases × 4 option sets byte-identical, and 4000 seeded-fuzz payloads (362 fallback ids, 1268 dropped results, 561 grammar calls) identical                                                                                                               | `## Evidence` row (O3)  | verified                                                                     |
| O4            | S8, S6, PE-005                    | Invariant: the two suites the issue names keep pinning the rules and are not edited                                                                                                                                                           | P5    | Leave `test/` untouched; re-run both suites                        | `test/openai-compat-sanitizer.test.ts`, `test/issue-52-empty-tool-call-ids.test.ts` | `git diff --numstat -- test/` prints nothing; `bun test test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` exits 0 (33 pass)                                                                                                                           | `## Evidence` row (O4)  | verified                                                                     |
| O5            | S8, S6                            | Invariant: the differential over the curated matrix **and** a seeded random matrix (mixed roles, empty/typed ids, grammar calls, non-object entries, option sets) is empty                                                                    | P2    | Commit `diff-probe.ts`; run it over both modules                   | `bench/issue-69-sanitizer-single-pass/diff-probe.ts`                                | `bun … diff-probe.ts src/openai-compat-sanitizer.ts …/single-pass-candidate.ts` prints `identical across 4152 cases` and exits 0                                                                                                                                                    | `## Evidence` row (O5)  | verified                                                                     |
| O6            | S10, PE-006, PE-008               | Use case: the optimiser's premise is measured on this tree and the verdict follows S10's own rule, including the `wontfix` it authorises                                                                                                      | P3    | Benchmark both modules on three 1200-message shapes                | `bench/issue-69-sanitizer-single-pass/bench.ts`                                     | `bun … bench.ts src/openai-compat-sanitizer.ts …/single-pass-candidate.ts` prints both medians and mins per shape; the figures are quoted in `## Outcome`                                                                                                                           | `## Evidence` row (O6)  | verified                                                                     |
| O7            | S9, PE-001                        | Invariant: both deterministic gates stay clean and no existing expectation changes                                                                                                                                                            | P5    | Run both gates in the foreground                                   | none (constraint)                                                                   | `bun test` exits 0 with ≥784 pass / 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` prints nothing                                                                                                                                                               | `## Evidence` row (O7)  | verified                                                                     |
| O8            | S11, PE-007                       | Ordering invariant: the hot-path work S11 asks to land first is in this history                                                                                                                                                               | P5    | Confirm the ancestor commit                                        | none (constraint)                                                                   | `git merge-base --is-ancestor 96da5f7 HEAD` exits 0; `rg -c "sanitizeOpenAICompatPayload" src/provider-factory.ts` prints `2` (the import and the call site)                                                                                                                        | `## Evidence` row (O8)  | verified                                                                     |
| O9            | S3, S7, D-69-03, D-69-05, D-69-08 | Scope invariant: no `src/` file changes, no new export or option, no dependency, no README row invented, and the rejected candidate is not in the build                                                                                       | P4    | Keep every edit outside `src/`, `test/` and the READMEs            | none (constraint)                                                                   | `git diff --name-only -- src/ test/ README.md README.es.md package.json CHANGELOG.md` prints nothing; `rg -l "single-pass-candidate" src/ test/ scripts/` no match (exit 1)                                                                                                         | `## Evidence` row (O9)  | verified                                                                     |
| O10           | S1 (§7), D-69-05                  | Use case: the repo records the verdict where it documents internals and in the session log, so the next reader does not re-run the experiment                                                                                                 | P4    | Add the `AGENTS.md` bullet and the `docs/LOGS.md` entry            | `AGENTS.md`, `docs/LOGS.md`                                                         | `rg -n "issue #69" AGENTS.md docs/LOGS.md` matches both                                                                                                                                                                                                                             | `## Evidence` row (O10) | verified                                                                     |

## Evidence

| date       | work                             | proof                                                                                                                                                                                                                                                                                                                                                                                       | checks |
| :--------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- |
| 2026-12-09 | PE-001 baseline (pre-change)     | `4e1ddf2` tree: `bun test` → **784 pass / 0 fail / 4477 expect / 59 files** (12.40 s at host load 13.09 on 6 cores); `bun run typecheck` → exit 0; `package.json` 1.8.3; npm latest 1.8.2                                                                                                                                                                                                   | ok     |
| 2026-12-09 | §3 fixtures before the real tree | The fused candidate was built and measured in a scratch copy (`mktemp -d`, `git archive 4e1ddf2` base + a patched twin), never against the live tree; scratch removed after                                                                                                                                                                                                                 | ok     |
| 2026-12-09 | O3, O5 — equivalence             | `diff-probe.ts src/openai-compat-sanitizer.ts …/single-pass-candidate.ts` → `identical across 4152 cases (38 curated × 4 option sets + 4000 fuzz)`, exit 0. Fuzz coverage counted on the same seed: 362 fallback ids produced, 1268 messages dropped, 561 grammar calls surviving, 1394 results carrying a real id                                                                          | ok     |
| 2026-12-09 | O4 — the pinned suites           | `bun test test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` → **33 pass / 0 fail / 143 expect**, on both the base module and the candidate                                                                                                                                                                                                                    | ok     |
| 2026-12-09 | O6 — the measurement             | `bench.ts`, 40 warm runs per side, final run at host load 5.8 / 9.2 / 10.7 on 6 cores: shipped `sanitize` **0.454 ms median / 0.304 ms min** (tool-turn), **0.297 / 0.221** (tool-dense), **1.517 / 1.116** (array-heavy); candidate 0.453 / 0.262, 0.289 / 0.221, 1.845 / 1.463. Deltas flipped sign across six runs (+0.2 %, +1.6 %, +17.2 %, −21.5 %, −21.7 %, −27.9 % on the same code) | ok     |
| 2026-12-09 | O1 — the decision                | The measured prize is ≤0.05 ms at best — under the host's noise floor and ~2 orders of magnitude below S10's ~3 ms — so S7 forbids the trade and S10 authorises the `wontfix` (D-69-08). `src/` untouched                                                                                                                                                                                   | ok     |
| 2026-12-09 | O7 — gates                       | `bun test` → **784 pass / 0 fail / 4477 expect / 59 files** (3.07 s at host load 5.96); `bun run typecheck` → exit 0; `git diff --numstat -- test/` → no output                                                                                                                                                                                                                             | ok     |
| 2026-12-09 | O8 — ordering                    | `git merge-base --is-ancestor 96da5f7 HEAD` → exit 0; `rg -c "sanitizeOpenAICompatPayload" src/provider-factory.ts` → `2` (import + call site)                                                                                                                                                                                                                                              | ok     |
| 2026-12-09 | O9 — scope                       | `git diff --name-only -- src/ test/ README.md README.es.md package.json CHANGELOG.md` → no output; `rg -l "single-pass-candidate" src/ test/ scripts/` → no match (exit 1)                                                                                                                                                                                                                  | ok     |
| 2026-12-09 | O10 — the record                 | `rg -n "issue #69" AGENTS.md docs/LOGS.md` matches both                                                                                                                                                                                                                                                                                                                                     | ok     |

## Log

- 2026-12-09 — Intent resolved from state before acting: issue #69 `OPEN`, label
  `enhancement`, no unit dir, and the two walks the issue describes are present at
  `src/openai-compat-sanitizer.ts:372` and `:381` (PE-002) → `proceed`. The issue's
  figures were never measured here, so they entered the ledger as `unknown` with
  an owner (PE-006) and got a measurement task instead of a citation.
- 2026-12-09 — P0: ledgers cut (`S1..S11`, `C1..C10`, `PE-001..PE-009`,
  `O1..O10`) before the first line of code.
- 2026-12-09 — P1/P2: the fused candidate, the differential probe and the
  benchmark were built in scratch (`mktemp -d`), never on the live tree. The
  candidate is byte-identical to the shipped module over 4152 cases on the first
  run — the rewrite was safe from the start.
- 2026-12-09 — P3: the measurement refuted the issue's premise. The shipped
  two-walk sanitizer costs 0.3–0.5 ms per turn on the real wire shape (1.4–1.9 ms
  on a shape pi-ai never produces), not ~9.2 ms, so the ~3 ms S10 asks for does not
  exist on this tree; the candidate's delta stayed inside the host's noise floor
  and regressed on the array-heavy shape.
- 2026-12-09 — **Correction (in place, recorded)**: the decision flipped from
  "ship the fused pass" to `wontfix` on that measurement, per S10's own rule and
  S7's clarity bound. Rows O1, O2 and O9 were rewritten to describe what was
  actually delivered — the fused loop kept as a non-imported candidate plus its
  equivalence proof, and no `src/` change at all — and the criteria table was left
  frozen so C2/C3 read as `not met, by decision` instead of quietly disappearing.
  `## Outcome` carries the per-criterion mapping and the numbers.
- 2026-12-09 — P4/P5: `AGENTS.md` bullet, `docs/LOGS.md` entry, both gates green
  (784 pass / 0 fail, typecheck exit 0). No `test/`, `src/`, `CHANGELOG.md`,
  `package.json` or README change — a `wontfix` does not ship code.
