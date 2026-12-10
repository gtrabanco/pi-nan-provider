# External verify — fix/issue-40-nan-mcp-server-1-5-0

Unit: `docs/fix/issue-40-nan-mcp-server-1-5-0/SPEC.md` · PR #41 · no prior
`EXTERNAL VERIFY` receipt existed for this unit, so this is a full verdict.
Date: 2026-11-16 (UTC).

Re-run commands (all executed on this checkout, read-only):

- `bun test` → 376 pass / 0 fail / 1662 expect() calls / 35 files
- `bun run typecheck` → exit 0
- `bun test test/mcp-media.test.ts` → 8 pass / 0 fail / 22 expect() calls
- base copy (`git archive d49ba7c` in `mktemp -d`) → same 376/0/1662/35, typecheck 0
- `curl -sL unpkg.com/nan-mcp-server@{1.5.0,1.3.0}/server.js | rg -o 'registerTool\("([^"]+)"' -r '$1' | sort -u` → 10 vs 9 names, delta = `get_usage`, nothing dropped, all five bridged tools present
- `bun run check-nan-mcp-server` (base copy / head) → `update-available breaking: false` / `up-to-date breaking: false`
- own probe of `mediaMcpCommand()` (default, `NAN_MEDIA_MCP_VERSION`, `NAN_MEDIA_MCP_COMMAND`, timeout) on base vs head → identical except the intended pin `1.3.0 → 1.5.0`
- README/AGENTS/package.json/CHANGELOG greps for C6–C8 and O3–O6 → all match the recorded rows
- `gh pr view 41` → OPEN, `headRefName fix/issue-40-nan-mcp-server-1-5-0`, body `Closes #40`, no reviews/comments, no PR checks (workflow_dispatch/schedule-only repo)

```text
EXTERNAL VERIFY — base: d49ba7ce54c6 · head: 6482d0c4f59e
Blockers: 0 — none; every claim reproduced on head and no defect appeared that is absent at base (base copy proven side-by-side in mktemp scratch, removed after).
Advisories: 2 — docs/fix/issue-40-nan-mcp-server-1-5-0/SPEC.md:69 (O2 validator says `bun run check-nan-mcp-server` "prints `breaking: false` with exactly `get_usage` as the 1.3.0→1.5.0 tool delta"; the checker's stdout actually prints `status: update-available breaking: false` plus the not-bridged list `embed_text, get_quota, get_usage, list_models, rerank_documents`, never a version delta — the exact delta was proven by my own surface diff of the two published `server.js` files (delta = `get_usage`, nothing dropped), and the recorded evidence row matches the real output, so the ledger claim's substance holds; verifier phrasing imprecise, local-only doc) · docs/fix/issue-40-nan-mcp-server-1-5-0/SPEC.md:117 (O8 evidence row records `git diff --stat` as 7 files / +39 / −14, a pre-log snapshot; head shows 8 files / +74 / −14 because `docs/LOGS.md` was committed after — the live validator still passes: every touched file is claimed by an obligation, LOGS by O9).
Sibling sweep: clean — `rg '9 tools|9 herramientas|default 1\.3\.0|nan-mcp-server@1\.3\.0'` over the checkout returns only CHANGELOG.md:12 (the transition entry itself), the historical pi-ai/CHANGELOG `1.3.0` entries, the pin-history note AGENTS.md:343 and an unrelated `fast-sha256@1.3.0` lock entry; no src/, test/, script, workflow or README surface still asserts the old pin or the 9-tool count.
Completeness: S1–S13 resolved — C1–C8 all green here, O1–O9 all `verified` with their validators re-run green (no open ids, no postponed/wontfix rows).
Spot check: bun test → match (376 pass / 0 fail / 1662 expect() calls / Ran 376 tests across 35 files — byte-for-byte the SPEC Evidence O7 row).
Verdict: VERIFIED
```
