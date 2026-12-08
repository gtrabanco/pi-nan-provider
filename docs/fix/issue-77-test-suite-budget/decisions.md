# Decisions — issue #77

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes.

## Decision log

`justification | path | phase | date | owner | reason`

justification | test/issue-77-sidecar-compaction.test.ts | P1 | 2026-12-08 | execute-phase | new RED corpus for the per-record rewrite (S1/S4): plan arithmetic plus real-fs watermarks for all three sinks
justification | test/issue-77-agent-dir-isolation.test.ts | P1 | 2026-12-08 | execute-phase | new RED corpus for suite isolation (S1): the isolation is a temp dir, pi resolves through it, and a wire suite in a child process leaves the real sidecars untouched
justification | test/issue-77-pre-push-log-only.test.ts | P1 | 2026-12-08 | execute-phase | new RED corpus for S2: the real hook invoked against scratch repositories (log-only skips, code push runs, undecidable runs)
justification | test/agent-dir-isolation.ts | P2 | 2026-12-08 | execute-phase | the preloaded isolation itself (not a protected path, recorded for completeness)
justification | test/fixtures/nan-wire-turn.ts | P1 | 2026-12-08 | execute-phase | the canary fixture of the external-verify correction batch (blocker 1) — see the `path-protection-records@1` row below
justification | src/jsonl-sink.ts | P2 | 2026-12-08 | execute-phase | one bounded-JSONL writer with the 10 % watermark replaces three copies of the compaction bug (O4/O5)
justification | src/http-attempts.ts, src/response-rays.ts, src/mid-convo-system.ts | P2 | 2026-12-08 | execute-phase | the three sinks delegate to the shared writer; their public creators, caps and warn-once contract stay unchanged
justification | .githooks/pre-push, .githooks/log-only-push.sh | P2 | 2026-12-08 | execute-phase | S2: the gate reads git's ref pairs and skips only when every pushed range is log-only
justification | package.json | P3 | 2026-12-08 | execute-phase | the documented test command becomes `bun test --parallel` (bunfig silently ignores `[test] parallel`, PE-004); prepublish follows it
justification | bunfig.toml | P2 | 2026-12-08 | execute-phase | preloads the agent-dir isolation next to the network guard
justification | AGENTS.md, README.md, README.es.md, CHANGELOG.md | P3 | 2026-12-08 | execute-phase | S3.4/S6: the budget rule, the log-only gate rule and the command note ship with the code; entries ride in the unreleased `[1.8.3]` (A-03)
justification | package.json, AGENTS.md | P3 | 2026-12-08 | execute-phase | SUPERSEDES the `package.json` row above (external-verify 2026-12-08, blocker 4): `bun test --parallel` measured slower (16.1 s vs 7.8 s, `--parallel` implies `--isolate`), so no parallel script ever ships — `package.json` is untouched, the documented command stays serial `bun test`, and AGENTS.md §Test-suite budget records the measurement so it is not re-litigated

## Path protection records

The three issue-77 suites are new protected paths (`**/*.test.*`), authored
RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-77-sidecar-compaction.test.ts | P1 | 2026-12-08 | execute-phase | The unit's RED corpus for the sidecar rewrite: `sidecarCompactionPlan` arithmetic (50 000 → 5 000 records per compact) plus the real-fs observable for all three sinks — after the 11th record with a cap of 10 the file holds the plan's watermark with the newest rows, and the 12th record does not rewrite. Proven RED against a shim over the base sinks (4 failures, the pre-existing cap/newest invariants still green).
justification | test/issue-77-agent-dir-isolation.test.ts | P1 | 2026-12-08 | execute-phase | The unit's RED corpus for test isolation: the isolation is a stable temp dir that is never the real agent dir, pi's `getAgentDir()` resolves through it, the dir is removable, and a wire suite in a child process leaves the developer's real sidecars byte- and mtime-identical. Proven RED on the base tree, where the same wire suite rewrote `~/.pi/agent/nan-http-attempts.jsonl` (mtime moved).
justification | test/issue-77-pre-push-log-only.test.ts | P1 | 2026-12-08 | execute-phase | The S2 corpus: the real pre-push hook runs against scratch repositories with no `package.json`, so a skipped gate exits 0 and a gate that runs fails at `generate-models` — decisive per case. Covers log-only (single and multi-ref), code push, mixed range, new remote branch, unknown remote object and ref deletion. Proven RED on the base hook (the two log-only cases fail).
justification | test/fixtures/nan-wire-turn.ts | P1 | 2026-12-08 | execute-phase | The canary fixture of the external-verify correction batch (blocker 1): it announces one stable response id and reports the rows it wrote plus the dir it wrote them to, so the isolation test can attribute its own rows instead of racing a live session's appends to the developer's real sidecars (the size/mtime comparison failed ~20 % of full runs).
justification | test/issue-77-agent-dir-isolation.test.ts | P1 | 2026-12-08 | execute-phase | SUPERSEDES the “byte- and mtime-identical” clause of the isolation row above (external-verify blocker 1, second correction batch): a live pi session appends to the same sidecars, so a stamp comparison races a writer this suite does not own. The corpus now attributes its own rows — the fixture announces the `child-response` canary, the child reports what it wrote and where, and the test scans the real sidecars for that id, which foreign rows never carry. The same property (the suite's rows never reach the developer's sidecars) with a deterministic assertion; ranges, coverage and assertions unchanged.
approval | test/issue-77-sidecar-compaction.test.ts, test/issue-77-agent-dir-isolation.test.ts, test/issue-77-pre-push-log-only.test.ts | P1 | 2026-12-08 | human-owner | Owner instruction S1 ("Apply to this repository: issue #77") and S2 authorize applying the issue and its addendum, both of which require the red-first corpus this unit's SPEC freezes.
```

---
