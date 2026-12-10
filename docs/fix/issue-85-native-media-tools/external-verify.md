# EXTERNAL VERIFY — issue #85 native media tools

2026-12-10 · verifier: external read-only pass (pi session). Receipt uncommitted by design (no git mutation from the verifier); the implementer owns committing it.

```
EXTERNAL VERIFY — base: 9a137d4 (origin/main) · head: eca3bd7 (feat/85-native-media-tools)
Blockers: 1 — B1 below
Advisories: 3 — A1 typebox phantom dep; A2 orphaned test fixture; A3 stale test name/env-cleanup leftovers
Sibling sweep: clean on live surfaces (src/, scripts/, workflows, README EN/ES, AGENTS.md, CHANGELOG, /nan-mcp); 3 advisory-level leftovers listed
Completeness: S1a→C1–C4,C7–C10 · S1b→C5 · S1c→C6 · S2→sequence — all validators re-run green here except where B1 names C1's auth surface; obligations O1–O10 all `verified`, each validator re-run green here (O8 RED counterfactual reproduced in scratch: base tree + head's test file → `Cannot find module '../src/nan-tools.ts'`, matching the recorded receipt)
Spot check: rg -c "get_quota|/api/usage/quota" src/… → no matches (exit 1) → match; bun test test/issue-85-native-media-tools.test.ts → 22 pass / 0 fail / 92 expect → match
Verdict: NEEDS-DECISION (B1 — media tools dropped stored-credential auth that the base bridge had and this change's own docs still promise)
```

## B1 (blocker) — native tools ignore the stored `/login nan` credential

- **Where:** `src/nan-tools.ts:78-80` — `nanRequest` reads only `process.env[NAN_API_KEY_ENV]`; no `resolveStoredNanApiKey()` in the tool path (`src/nan-tools.ts`, `src/nan-tool-defs.ts`, `src/index.ts`, `src/media-gate.ts`: zero references). The resolver exists one import away in `src/api-key.ts:23`.
- **Reproducer (head):** agent dir with `auth.json` = `{"nan":{"type":"api_key","key":"sk-stored"}}`, `NAN_API_KEY` unset → `nanEmbed({input:"x", fetchImpl:spy})` throws `NAN_API_KEY is required to call the NaN API…` with **0 fetch calls**. Same for tts/stt/rerank via `nanRequest`.
- **Base side:** `git show 9a137d4:src/index.ts` (`registerMcpServersNative`) resolved `storedKey ?? env` and injected it into the bridge env; probe against the base tree returns `resolveStoredNanApiKey(): sk-stored` → the key reached the tools. Realistic input: the primary documented auth path of this package (README.md:37/53 — stored credential first, env fallback).
- **Docs asserting the dropped behavior (shipped in this change):** README.md:226 and README.es.md:226 "Stored `/login nan` credential → `NAN_API_KEY` env, resolved per request"; CHANGELOG.md:23 "Tools call the API directly with the stored `/login nan` credential → `NAN_API_KEY`".
- **Stability check:** reproducer touches only the new tool path; no unrelated-code firing. Not a docs-only nit: a user with only `/login nan` (no env var) had working TTS/STT/embed/rerank at base and gets hard failures at head.
- **Smallest action:** either read the stored credential in the tool request path (`readStoredCredential` already imported by `src/api-key.ts`), or correct the three doc claims to env-only — implementer's choice via `/aw-local-apply`.

## Advisories

- **A1** `src/nan-tool-defs.ts:4` — `typebox` imported but not a direct devDependency (rides transitively with pi-coding-agent 1.9.0; a CI `rm -rf node_modules && bun install` can break it). Recorded and deferred by D-85-02 because S1b froze `package.json`; must land with the 1.9.0 bump. Advisory here, blocker-in-waiting if the bump ships without it.
- **A2** `test/fixtures/mock-nan-media-mcp.mjs` — orphaned since the bridge suites died; zero importers at head (was live at base). Dead test fixture; smallest action: delete it.
- **A3** `test/compat.test.ts:85` — test name still says "the media MCP server by default" while its body asserts the five native tools (passes; stale label only). `test/compat.test.ts:79` — cleanup still lists `NAN_MEDIA_MCP_COMMAND`, a var the package no longer reads. Cosmetic.

## Verify-session discipline

No mutation path of this change was executed against the live tree. Own probes (auth, gate precedence, traversal, wrapper error paths, `/nan-mcp` redirect) ran in `mktemp -d` scratch with injected fetch or a local `Bun.serve`; scratch removed. The RED counterfactual used a `git archive` extract of `9a137d4` (removed). Full `bun test` runs used the repo's own agent-dir isolation: `~/.pi/agent/nan-provider.json` untouched (mtime 2026-12-08 before and after); the byte growth in `~/.pi/agent/nan-http-attempts.jsonl` during one run is this session's own live pi traffic (request ids/model qwen3.6), not test rows. Own probe set: 21 pass + 4 re-probe pass + 2 corrected probes (env-truthy set `1|true|on` is byte-identical to base — probe value corrected, not a defect); VOICES catalog byte-identical to the live `list_voices` (47 ids). `/nan-usage` suite still green (24 pass). Typecheck 0; README EN↔ES heading parity 0.
