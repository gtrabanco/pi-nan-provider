# EXTERNAL VERIFY — issue #89 (minted tool-call id collisions)

Recorded 2026-12-10 by an external verification session (read-only protocol:
no commit, no push, no branch, no forge mutation; live tree untouched —
`git status` clean before and after; all scratch trees under `mktemp -d`,
removed after use; no live probe, no quota spent).

Verdict scope: full (no prior `EXTERNAL VERIFY` block existed for this unit).
The branch under review (`docs/89-sanitizer-collision-docs`, head `6340e01`)
is a **docs-only delta** on top of `origin/main` (`953670c`), whose tree
already carries the unit's code, corpus and ledgers (`e2a5fb9`, merged via
PR #93). The #89 defect base for base-vs-head evidence is `8992730`
(pre-fix), per the unit's own pinned baseline.

```
EXTERNAL VERIFY — base: 953670c · head: 6340e01
Blockers: 0
Advisories: 2
  1. src/openai-compat-sanitizer.ts:278-289 — a phantom call whose ANSWERING
     RESULT carries a real id already announced by another call (gateway
     echoes a real id onto the empty-id call's result) still yields duplicate
     wire ids. Verifier probe: calls ["call_read_1_0","call_ping_2",
     "call_ping_2"], unique:false — identical output on `8992730` (scratch
     git-archive tree) and on head, so pre-existing, not change-caused. The
     result-derived branch is outside S3/S4's verbatim scope (the
     disambiguator governs MINTS only) and the design choice is documented in
     the code comment ("keeps the pair self-consistent even when the gateway
     planted that id twice"). Advisory: the no-collision guarantee is mint-
     scoped; it does not cover result-echoed real ids.
  2. docs/fix/issue-89-minted-id-collision/SPEC.md:98,126 — C6/O5's "next
     free patch" criterion was amended in place to "ships inside 1.9.3"
     (dated owner decision; the Log cites an "S8" that is not a frozen S#).
     Evidenced disposition, validator re-run green here (package.json
     version prints 1.9.3), so not an open obligation — advisory for audit
     clarity only: the version criterion is owner-overridden, not measured.
Sibling sweep: clean — no surface asserts the old per-message-only tracking;
  remaining "per assistant message" hits (bench/issue-69-sanitizer-single-
  pass/bench.ts:18,89) describe bench payload shape, not id tracking; the
  #52/#69 AGENTS.md bullets and CHANGELOG 1.9.3 entry all state the new
  truth consistently with the new #89 bullet.
Completeness: S1–S7 all resolved — S1→C7/O6, S2→C1/O1, S3→C2/O2,
  S4→C3/O2, S5→C4/O3, S6→C5/O4, S7→C6/O5 (amended disposition, dated);
  no S# without a task+validator or a recorded disposition.
Spot check: bun test ./test/issue-89-minted-id-collision.test.ts → 6 pass /
  0 fail (37 expect calls) — matches the reported 6/6. Cross-checked: bun
  test 849 pass / 0 fail (reported 849/0); rg -c "issues/89" README.md
  README.es.md → 2/2 (reported 2/2); rg -c "#89" AGENTS.md → 2 (reported 2);
  heading-parity diff exit 0. All reported outputs reproduced.
Verdict: VERIFIED
```

Evidence run by the verifier (every command executed on this clone,
2026-12-10; defect base proved in `mktemp -d` scratch from `8992730`):

- `bun test` → 849 pass / 0 fail (65 files, 4687 expect calls).
- `bun run typecheck` → exit 0.
- Corpus on head: `bun test ./test/issue-89-minted-id-collision.test.ts` →
  6 pass / 0 fail. Corpus on `8992730` scratch tree → 3 pass / 3 fail (the
  three collision groups fail; the clean-transcript pins pass) — RED-then-
  GREEN confirmed independently.
- Base-vs-head defect proof: scratch `8992730` tree prints wire ids
  `["call_read_6_0","call_ping_9","call_read_6_0"]` unique:false; head
  prints `["call_read_6_0","call_ping_9","call_read_6_0-2"]` unique:true,
  every result bound to its call, 5 replays byte-identical — matches PE-001
  and the O6 evidence row byte for byte.
- Verifier's own probes from the S# wording (beyond the shipped corpus):
  double-collision ladder yields `-2` then `-3` (`call_read_5_0`,
  `call_read_5_0-2`, `call_read_5_0-3`, phantom keeps its own result);
  order-free collection (mint before planted id still yields); a real id is
  never rewritten; grammar tools (type ≠ "function") untouched; an orphan
  result id blocks a later mint; the numeric tail is parsed, not split
  (dash-in-name mints disambiguate by digit increment).
- Frozen suites: `git diff 8992730..HEAD -- test/openai-compat-sanitizer.test.ts
  test/issue-52-empty-tool-call-ids.test.ts` → empty; both suites green
  (21 + 12 tests).
- S5 validators: `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` →
  "identical across 4152 cases", exit 0. `bun bench/issue-69-sanitizer-
  single-pass/bench.ts` → exit 0; at host load 8.4–9.9 the sanitize medians
  stay equal-or-faster in-run (base vs change), consistent with the recorded
  envelope measured at load ~3. `bun bench/issue-64-per-turn-serialization/
  bench.ts` → exit 0 (12.9/6.2 ms medians, RSS 2.50/0.75 MB, inflated by the
  same host load; shape matches the recorded envelope).
- Docs validators (O6/C7): `rg -c "issues/89" README.md README.es.md` → 2/2
  (README.md:91,139 / README.es.md:91,139); `rg -c "#89" AGENTS.md` → 2
  (lines 617, 620); heading-parity diff → exit 0, no output.
- Mutation-path audit: the branch diff touches no command, flag, hook or
  emitter; all executed harnesses are pre-existing read-only validators;
  `bunfig.toml`'s agent-dir isolation kept every sidecar write in a
  per-process temp dir. Nothing ran against the live tree that could mutate
  it; `git status` clean after the run.

Verdict is VERIFIED with zero blockers. Corrections belong to
`/aw-local-apply`; the two advisories need no code change for this unit's
scope (advisory 1 is a candidate for a future issue if the owner wants
result-echo collisions covered too).

---
↳ triaged 2026-12-10: advisory 1 folded (owner S9 "Arregla 2 y 3 en esta
  unidad") as D-89-04 — walk-order adoption-collision rule, red-first echo
  group, frozen suites untouched; commit b7fbe82.
↳ triaged 2026-12-10: advisory 2 folded (owner S9) — the SPEC Log cites the
  dated owner directive instead of "(S8)"; commit b7fbe82.
