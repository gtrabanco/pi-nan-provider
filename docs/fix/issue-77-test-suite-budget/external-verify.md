# External verify — issue #77 (test-suite budget + log-only pre-push gate)

Full verdict (no prior `EXTERNAL VERIFY` receipt exists for this unit, so this is
the first, full pass — not a delta). Read-only run: no commit, no push, no branch,
no forge mutation, no edit to the live tree (`git status --porcelain` clean after
every command). Base/head are `origin/main` and the branch tip.

2026-12-08

```
EXTERNAL VERIFY — base: 33ef13157763ca7302a6d70540d90af6fb76f08f · head: a41b170960f166a72e08efec0ebce3a663a74783
Blockers: 4 —
  1. test/issue-77-agent-dir-isolation.test.ts:99 — reproducer: run the full `bun test` while any live pi session appends to ~/.pi/agent (normal on this host: a concurrent session writes an attempt + ray row every ~3–6 s); observed 5 failures in ~20 full runs, all `expect(realSidecarStamps()).toEqual(before)` (e.g. `nan-http-attempts.jsonl: 24832148:1796757776790.5444` → `24832682:1796757833419.472`), which makes `bun run test` (C1/C10/O6/O10) green only ~80 % of runs and can block a code push through the pre-push gate. Root cause proven external, not a suite leak: the appended row is real API traffic (`model:"mimo-v2.6-flash"`, `chatcmpl-…`, `cf_ray:"a66e30a8fba0b6bc-CDG"`, `duration_ms: 31169`), and an instrumented copy of the tree in mktemp scratch (`src/jsonl-sink.ts` patched to log any record whose path is under the real agent dir) recorded ZERO suite writes across 4 runs while the assertion still failed twice — the assertion races a foreign writer it does not own. Base side: `git cat-file -e 33ef131:test/issue-77-agent-dir-isolation.test.ts` → absent, so this failure cannot reproduce at base. Smallest action: make the assertion suite-attributable (e.g. count only rows this process wrote, or diff rows carrying a test marker) instead of the machine-global file stamps.
  2. CONTRIBUTING.md:44 and CONTRIBUTING.md:60-61 — surviving sibling claims the change falsified: "the deterministic CI checks also run locally on every `git push`" is no longer true (the new `.githooks/pre-push:17-24` skips log-only pushes) and "while the suite takes ~68 s (issue #77), every push pays that cost" is doubly false (suite measured 6.23–13 s here; log-only pushes pay nothing). Reproducer: `git diff 33ef131..HEAD -- CONTRIBUTING.md` → empty (untouched) while `git show 33ef131:.githooks/pre-push | rg log-only` → no match (base hook really did run on every push). Same rule was rewritten correctly in AGENTS.md:136-142, so the sibling keeps lying. Smallest action: update those two CONTRIBUTING sentences to the AGENTS.md wording.
  3. docs/fix/issue-77-test-suite-budget/planning-obligations.md:8 (O1) — obligations closure: the row is still `planned` and its validator does not re-run green: `bun run test` → 766 pass / 0 fail but wall 9.06 s here (unit's own best 6.23 s) against "≤ 5 s", i.e. the issue's headline S3.1 is unmet; its task text ("run the files in parallel workers") was also abandoned by the unit's own decision. Smallest action: owner records a disposition (accept the measured number and mark O1 verified-with-rationale, or schedule the cut) — nothing else in the unit can close it.
  4. docs/fix/issue-77-test-suite-budget/decisions.md:17, SPEC.md:63 (A-02), planning-obligations.md:8 (O1 task) — sibling sweep: all three still assert the documented test command is `bun test --parallel`, while AGENTS.md:157-161 now says "Keep the serial command" and package.json is untouched (`"test": "bun test"`). The parallel plan was reverted inside this unit (SPEC.md:133 records the revert) but the decision record, the assumption and the obligation task were never superseded. Reproducer: `git diff 33ef131..HEAD -- package.json` → empty vs `rg -n "bun test --parallel" docs/fix/issue-77-test-suite-budget/` → decisions.md:17. Smallest action: mark those three entries superseded with the measured reason.
Advisories: 6 —
  1. README.md:14 / README.es.md:14 — no #77 row in the Features table and no #77 section in either mirror; AGENTS.md README-maintenance rule 1 requires both READMEs to be updated when code lands, and C9's "both README mirrors document the new commands" is vacuous (no new command shipped — `bun test` is unchanged).
  2. docs/fix/issue-77-test-suite-budget/planning-obligations.md:9 (O2) — `verified` row whose validator text still says `bun test` reports `746 pass`; head reports 766. The invariant it guards holds (`git diff --name-status 33ef131 -- test/` → five `A` rows only, zero `M`/`D`), so stale count, not a broken invariant.
  3. .githooks/pre-push:17-18 — the hook now consumes stdin unconditionally (`cat > "$refs"`), so invoking it by hand from a terminal blocks instead of starting the gate; base hook did not read stdin. Git always feeds the ref pairs, so only manual runs are affected.
  4. AGENTS.md:1145 and AGENTS.md:1176 — the README heading checklist command (`diff <(rg -o "^#{2,4} .*" README.md) …`) can never be empty because the headings are translated; pre-existing at base (C9 correctly uses the prefix-only `^#{2,4} ` form, which is empty here).
  5. src/jsonl-sink.ts:39 and test/issue-77-sidecar-compaction.test.ts:60 — "rewrites once per 5 000 records" is off by one: measured cap 50 000 / 6 000 records → 45 998 rows at rest, i.e. one rewrite per 5 001 appends. Behavior and hard cap are correct; only the prose arithmetic is exact-sounding.
  6. src/mid-convo-system.ts:163-167 — the rewritten sink doc comment dropped the "Mirrors the response-ray sink (issue #35 S11)" cross-reference; prose only, behavior unchanged.
Sibling sweep: CONTRIBUTING.md:44,60-61 (blocker 2) and decisions.md:17 / SPEC.md:63 / planning-obligations.md:8 (blocker 4); clean elsewhere — AGENTS.md, CHANGELOG.md, .githooks/*, the three sink doc comments, README.md/README.es.md were all updated or never carried the old claim, and the ~68 s / "every push" lines left in docs/LOGS.md are dated journal history, not current claims.
Completeness: S1, S2, S3.2, S3.3, S3.4, S3.5, S4, S5, S6 resolved (validators re-run green here: C2 typecheck exit 0; C3 five `A` rows only; C4 `8 pass / 0 fail`; C5 three sink suites byte-identical, `git diff` empty; C7/C8 hook corpus `7 pass / 0 fail` plus the real hook on `f8ef09e..80dd2b3` printing the skip notice and exiting 0 while the helper on `8b5591f..f8ef09e` exits 1; C9 `rg -c "Test-suite budget" AGENTS.md` → 1 and the README heading prefixes diff empty; C10 row-shape differential reproduced byte-identical for all three sinks in base-vs-head scratch) | open id: S3.1 (O1 `planned`, C1 red — blocker 3)
Spot check: bun test test/issue-77-pre-push-log-only.test.ts → 7 pass / 0 fail — matches the reported "7 pass / 0 fail" → match
Verdict: NEEDS-DECISION (blockers 1–4)
```

Notes on how the run stayed read-only:

- The full-gate path of `.githooks/pre-push` (which runs `bun run generate-models`
  and would rewrite `scripts/models.generated.ts`) was **never** executed against
  the live tree: the log-only path was run on this repository (it exits before any
  mutation), the code-range decision was exercised through
  `.githooks/log-only-push.sh` only (exit 1), and the full gate was exercised by
  `test/issue-77-pre-push-log-only.test.ts` inside its own scratch repositories.
- Every base-side proof used `git archive <sha>` copies in `mktemp -d` scratch,
  removed afterwards; the instrumented copy (blocker 1) was one such scratch tree.
- `git status --porcelain` after all commands: only the pre-existing untracked
  `.pi/` — no live-tree mutation by this verification.

---

**Correction batch — 2026-12-08 (applied after the verdict above; the block
itself stays verbatim).** Blockers 1, 2 and 4 fixed in `0780aa9`, `f61a661`,
`1e5c5fd` (+ `94e07ac` for the session log), re-checked in the foreground:
blocker 1 red-first (scratch foreign writer → old assertion `4 pass / 1 fail`)
and green under the same writer with the canary corpus (`5 pass / 0 fail`, 39
foreign rows); blocker 2's CONTRIBUTING claims replaced with the AGENTS.md
wording; blocker 4 superseded in place at each of its three surfaces. Advisory
fixes in the same batch: manual-run TTY guard (held-open pty: base 0.04 s,
HEAD blocked, fixed 0.02 s) + empty-ref corpus case, heading-level README check
(now passes), both README mirrors, compaction prose off-by-one, restored #35 S11
cross-reference. Gates: `bun test` 767 pass / 0 fail (×2), `bun run typecheck`
exit 0. **Blocker 3 remains open — owner decision on the ≤ 5 s target (O1 stays
`planned`).** Nothing was pushed; the branch is ahead of origin and PR #78 still
carries the pre-correction head.

---

**Second correction batch — 2026-12-08 (owner: “fix 1, 2, 3 y 4”).** Findings
1–4 of the non-folded list are closed; 5 and 6 stay open by the same instruction.

- **1 — O1 ≤ 5 s: fixed.** The overrun was not the suite's shape but the host's
  global `commit.gpgsign`: every fixture commit in the pre-push corpus cost
  **424 ms** against **13 ms** with `--no-gpg-sign` at the same load ~1.0, seven
  commits ≈ 2.9 s of signatures no assertion reads (a locked key would have
  failed the corpus outright). One flag in the corpus's `commit()` helper; ranges,
  paths, hook invocations and all eight scenarios unchanged. Hook corpus
  **4.61 s → 0.44 s**; `bun test` → **767 pass / 0 fail in 2.99 / 2.99 / 3.14 s**
  (best of 3, foreground, load ~1.7) → O1 `verified`, C1 met.
- **2 — stale protection row: fixed.** A `SUPERSEDES` row in
  `path-protection-records@1` now states the isolation corpus's real property
  (canary attribution) next to the frozen “byte- and mtime-identical” record,
  which stays as a dated record.
- **3 — unit ledgers versioned: fixed.** The five ledgers plus this receipt are
  force-tracked (`git add -f docs/fix/issue-77-test-suite-budget/`) so a fresh
  clone can audit the verdict; `.gitignore` records the escape hatch (issue-35
  precedent).
- **4 — `746` literals: fixed.** O2's invariant + validator and SPEC's C1 are
  count-independent now (“the count only grows”, 746 → 767), so a literal re-run
  reproduces them instead of naming a number the suite outgrew; statuses
  untouched.
- **Open by instruction (assessed as ceremony):** the TTY branch of the hook
  guard has no automated test (a pty is not portable — `script` is
  util-linux-only and `python3` is not a declared dependency), and O6's
  byte-size validator half stays as written (unfixable by design without a
  canary; the preload already covers every in-process write).

Re-checked in the foreground after the batch: `bun test` **767 pass / 0 fail**
(3.01 s wall, load 0.43), `bun run typecheck` exit 0, hook corpus 8 pass,
isolation corpus 5 pass, sidecar corpus 8 pass, `git diff --name-status 33ef131
-- test/` five `A` rows, frozen-guard diff 0 lines, README heading levels
aligned.
