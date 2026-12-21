wr-verification

2026-12-21 — Relay gpu-feature-close leg R4 — fresh-context re-review of the GPU feature line at the PR head.

Scope: PR #125 reviewed as the affecting-path branch delta vs main `02bcdb2` (45 files), with the cycle-1→cycle-2 delta (`src/gpu/shell-guard.ts`, `src/{api-key,fetch-models,usage,provider-factory}.ts`, `src/gpu/{command,gate,operations,tools}.ts`, 6 suites, docs) read hunk-by-hunk. The folded F1 fix re-verified at source: `isNanGpuShellInvocation("nan$IFS gpu status") === true` and `isNanGpuShellInvocation('echo "$(nan gpu status)"') === true` (executed probe at the reviewed head); the 3 detector rows stay green in `test/issue-120-nan-gpu.test.ts`. Reviewer anti-invention (post-cycle-1): every candidate grounded in provably-changed bytes of the sibling revert delta `5bf153f..039ede7` (23 files); AGENTS.md delta byte-checked (facts-ledger bullets only, no law/rule/validator touched).

Advisory counters:

1. `resolveGpuApiKey` dead export (src/api-key.ts:104) — retained deliberately by the facts-ledger AGENTS.md row ("last seen carrying the merge-override parameter"); `usage.ts` keeps `resolveGpuKey` for test forcing (SUGGESTION · report-only · refute: documented, non-failing).
2. `resolveGpuKey?.() ?? apiKey` never yields undefined — the JSDoc promises a "no-GPU-read state" forcing seam the `??` collapses; the contract is satisfied via `dedicatedApiKey`, identical to pre-advisory behavior (SUGGESTION · report-only · refute: no behavioral defect, seam naming only).
3. shell-guard `$`-token rule (src/gpu/shell-guard.ts:263, `if (token.includes("$")) return true`) — executed probe: false positives stay lexical (`echo` invocations, paths, flags); malformed/nesting inputs over-block, never under-block; fail-closed intent documented at the branch (SUGGESTION · packaging · refute: no functional mis-step).

Report-only — no vote.

Deltas: none.

Commit: 5eca362
Decision: GEN-OK (continue)
Helper spend: 0
