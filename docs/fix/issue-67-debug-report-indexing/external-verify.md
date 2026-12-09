# External verify — issue #67

2026-12-09

```text
EXTERNAL VERIFY — base: a689407d3ac7d6420a34751e617889e1d2c4703a · head: 13be889363fceafdae207827fb29b917e561cf9d
Blockers: 0 — none
Advisories: 3 —
 1. docs/fix/issue-67-debug-report-indexing/SPEC.md:155 — the evidence row says the work-unit commits are "on `main`"; they live on `perf/67-debug-report-indexing` (base `a689407` = `origin/main`). Docs-only provenance wording, no behavior claim.
 2. test/issue-77-agent-dir-isolation.test.ts:83 — the child-process isolation test's 5000 ms per-test timeout flakes under host load (average 13–20): full suite at head 771 pass / 1 fail (5556 ms), while the identical file fails 3/3 at base `a689407` in scratch under the same load and passed at both commits under lower load → pre-existing/environmental, not change-caused (stability check fails: it fires on untouched adjacent code at base).
 3. AGENTS.md:1030 / CHANGELOG.md:52 — the "689 ms → 211 ms" timing absolutes are host-load dependent: an independent same-scale rerun (4,800 turns × 19,200 attempt entries, median of 7, load ~13) gave base 1302.6/1514.9 ms vs head 500.6/599.8 ms — direction and ~2.6× ratio confirmed, absolutes differ. The claim is qualified "Measured on …" and A-04 marks it evidence, not a gate.
Sibling sweep: clean — every surviving mention of `attemptsOnly.find(` / the per-row filters is past-tense or the in-test legacy reference (AGENTS.md:1022, CHANGELOG.md:42-43, docs/LOGS.md, test/issue-67-debug-report-indexing.test.ts); no surface asserts the old scans as current.
Completeness: S1–S14 resolved (C1–C6 → O1–O7 all `verified`; every validator re-run green here — unit suite 5 pass / 0 fail, three structural `rg` greps exit 1, `bun test` 772 pass / 0 fail at load ~13, `bun run typecheck` exit 0, version/badge/changelog checks, base suite 767 pass / 0 fail at `a689407`; S13 note present in PR #79 and `## Evidence`; S14 disposition A-01 / D-67-05)
Spot check: bun test test/issue-67-debug-report-indexing.test.ts → match (reported 5 pass / 0 fail; rerun 5 pass / 0 fail)
Verdict: VERIFIED
```

Supporting evidence (read-only run; all scratch under `mktemp -d`, removed after):

- **Differential (S9/C4):** independent fixture (4 sessions, 3 models, 2 dates, rejected + terminal + duplicate attempt keys, error turn, response rays, 6 anomalies, `--include-prompts`) rendered from `git archive a689407` and from head → every file hash identical, `diff -r` exit 0, zip SHA-256 identical (`96c33cb4…`).
- **RED on base (test is a real probe):** the new suite on the base archive → 2 pass / 3 fail (the three structural groups); at head → 5 pass / 0 fail.
- **Gates:** `bun test` 772 pass / 0 fail (58 files) and `bun run typecheck` exit 0 at head; base `bun test` 767 pass / 0 fail (57 files). One later head run hit advisory 2's timeout; the same file fails at base under the same load.
- **O4:** `git diff --name-only origin/main...HEAD -- test/` lists only `test/issue-67-debug-report-indexing.test.ts`; working tree clean after every run.
- **O6:** `package.json` 1.8.3, both badges `version-1.8.3-blue` × 1, `[#67]` × 1 inside `## [1.8.3]`, no `[1.8.4]`.
- **Contract text:** the AGENTS.md / CHANGELOG.md / docs/LOGS.md diffs are additions only (16/0, 17/0, 128/0 insertions/deletions); the 10 deleted lines in `src/debug-report.ts` are code, so no removed or rewritten sentence needed a qualifier comparison.
