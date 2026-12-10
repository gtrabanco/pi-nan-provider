# PI SDK 1.6.0 realign — pi / pi-ai 1.5.1 → 1.6.0 (issue #45)

Applied inline under the owner's workflow for this repo's own surgery. Issue #45
is the weekly `sdk-monitor` report: it found `@earendil-works/pi-ai` and
`@earendil-works/pi-coding-agent` at **1.6.0** while this package pins both at
**1.5.1**. The workflow's `prepare-pr` job never opened a branch
(`chore/pi-sdk-1.6.0` does not exist on `origin`, `gh pr list` is empty), so the
bump and its verification are applied here by hand.

The deliverable is a **verified devDependency realign plus a written report of
which upstream APIs moved and whether any of them touch this package**, not a
code change: the type surface this package consumes is byte-identical.

## Verbatim request (frozen)

- **S1**: "#45 y haz un reporte de que apis se ven afectadas por la actualización (si hay alguna), en que afecta a este paquete y que has hecho"

## What moved (registry tarballs 1.5.1 vs 1.6.0, checked 2026-11-21)

`T` = the diff was taken from the published npm tarballs, not from memory.

| surface | 1.5.1 → 1.6.0 | touches this package? |
| :--- | :--- | :--- |
| pi-ai `dist/index.d.ts`, `dist/compat.d.ts`, `dist/api/openai-completions.d.ts` | byte-identical | no — the consumed type surface is unchanged |
| pi-ai `api/openai-completions.js` | `supportsDeveloperRole` default becomes OpenAI-only (#10741); usage falls back to top-level `reasoning_tokens` | **partly** — the catalog pins `supportsDeveloperRole: false`, so NaN's wire is unchanged; the usage fallback is a tolerance gain |
| pi-ai `constrained-sampling.js` | a schema node without `type` is unsupported in strict mode (#12049) | no — `openai-completions` still defaults `supportsStrictMode: false`, so NaN never sends `strict` |
| pi-ai `utils/retry.js` | retryable patterns gain `connection closed`, bare `ECONNRESET`/`ECONNABORTED`/`ECONNREFUSED`/`ETIMEDOUT`/`EPIPE`, `connection reset by peer`, websocket lifetime limit (#12064, #12128, #12124) | **yes, upstream-only** — NaN's LiteLLM gateway drops SSE streams mid-turn (issue #2's failure mode); more of those drops are retried with no package change |
| pi-ai `providers/compat-schema.*` | `supportsStrictMode` documented + added to the Mistral schema; descriptions reworded | no — new/optional key, never set by the catalog |
| pi-ai `env-api-keys.js` | Qwen Token Plan per-plan env variables | no |
| pi-ai `utils/version` | `PI_AI_VERSION = "1.6.0"` | no |
| pi-coding-agent `dist/index.d.ts` | byte-identical | no — `readStoredCredential`, `registerProvider` etc. unchanged |
| pi-coding-agent `core/extensions/types.d.ts` | additive `ExtensionRuntime.reportError` | no |
| pi-coding-agent `core/extensions/types.d.ts` (breaking) | extension components `render()` returns `readonly string[]` | no — the package registers no TUI components |
| pi-coding-agent `core/model-resolver.d.ts` | drops `resolveModelScope` and `restoreModelFromSession` | no — not imported |
| pi-coding-agent MCP/runtime fixes | `tool_search` tools survive resume/reload; `reload()` emits `session_start` again with `bindExtensions({})` | **yes, upstream-only** — the media MCP server reconnects after reload |

The one behavior the catalog does not pin explicitly — a **top-level**
`usage.reasoning_tokens` — becomes readable in 1.6.0; NaN reports reasoning under
`completion_tokens_details`, so this is tolerance, not a fix.

## Acceptance criteria

| id | criterion | proving check |
| :--- | :--- | :--- |
| A1 | both devDependencies are 1.6.0 and the lockfile is in sync | `rg -c '"@earendil-works/pi-(ai\|coding-agent)": "1\.6\.0"' package.json` → `2`; `bun pm ls` lists 1.6.0 |
| A2 | the peer floor is unchanged (`^1.4.0`) and still satisfied by 1.6.0 | `rg '"@earendil-works/pi-ai": "\^1\.4\.0"' package.json` matches |
| A3 | the 1.6.0 contracts this package relies on are pinned as tests (system role, top-level reasoning tokens, no `strict`, retry coverage) | `bun test test/pi-ai-1-6-0-contract.test.ts` exits 0 |
| A4 | no NaN request body changes between 1.5.1 and 1.6.0 | base-vs-change payload dump is byte-identical (`sha256sum` equal) |
| A5 | the full gate is green under 1.6.0 | `bun test` and `bun run typecheck` exit 0 |
| A6 | the report reaches the repository docs: README EN+ES verified-against line, badges, CHANGELOG 1.6.0, AGENTS.md verified facts | `rg -c '^#{2,4} ' README.md README.es.md` → `24` each and identical level sequences (the plain `diff` of heading texts cannot pass on a bilingual pair, and `README.es.md:408` starts with a prose `#35` that `rg` reads as a heading — both pre-existing at base); badges + `1.6.0` greps match |

## Obligations

| obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | S1 | both devDependencies move 1.5.1 → 1.6.0 and `bun.lock` follows, with no other dependency churn | P1 | T1 | package.json | `rg -c '"@earendil-works/pi-(ai\|coding-agent)": "1\.6\.0"' package.json` prints `2` | package.json + lock diff | verified |
| O2 | S1 | the peer range stays `^1.4.0` (verified baseline moves, support range does not) | P1 | T1 | package.json | `rg '"@earendil-works/pi-ai": "\^1\.4\.0"' package.json` matches 1 | package.json | verified |
| O3 | S1 | NaN keeps sending the `system` role after pi-ai 1.6 makes `supportsDeveloperRole` OpenAI-only (the catalog pins `false`) | P1 | T2 | test/pi-ai-1-6-0-contract.test.ts | `bun test test/pi-ai-1-6-0-contract.test.ts` exits 0 | captured request body | verified |
| O4 | S1 | a top-level `usage.reasoning_tokens` (no `completion_tokens_details`) is counted — 1.6.0 behavior, 0 on 1.5.1 | P1 | T2 | test/pi-ai-1-6-0-contract.test.ts | `bun test test/pi-ai-1-6-0-contract.test.ts` exits 0 | RED receipt on 1.5.1 (`reasoning: 0`) + green on 1.6.0 (`reasoning: 11`) | verified |
| O5 | S1 | no NaN catalog model sends `strict` tool schemas (the new typeless-schema guard stays unreachable) | P1 | T2 | test/pi-ai-1-6-0-contract.test.ts | `bun test test/pi-ai-1-6-0-contract.test.ts` exits 0 | captured request body | verified |
| O6 | S1 | NaN's mid-stream drop texts (`Connection closed.`, `read ECONNRESET`, `write EPIPE`, `connection reset by peer`) are retryable — 1.6.0 patterns, not retryable on 1.5.1 — while the deterministic 400 stays non-retryable | P1 | T2 | test/pi-ai-1-6-0-contract.test.ts | `bun test test/pi-ai-1-6-0-contract.test.ts` exits 0 | RED receipt on 1.5.1 (`false`) + green on 1.6.0 (`true`) | verified |
| O7 | S1 | no NaN request body changes at the wire for any catalog model (the real "does it affect this package" answer) | P1 | T3 | differential capture | base-vs-change dumps `sha256sum` equal | `/tmp` dump digests | verified |
| O8 | repo AGENTS.md | the full gate stays green under 1.6.0 | P2 | T4 | repo | `bun test` and `bun run typecheck` exit 0 | command output | verified |
| O9 | repo AGENTS.md | README EN+ES, CHANGELOG, AGENTS.md and the version badge all state 1.6.0 without structural drift | P2 | T5 | docs | `rg -c '^#{2,4} ' README.md README.es.md` prints `24` each with identical level sequences; `rg -c 'version-1\.6\.0-blue' README.md README.es.md` prints `2` | diff + grep receipts | verified |
| O10 | repo AGENTS.md | the package version realigns with the pi minor: `1.5.8` → `1.6.0` | P2 | T1 | package.json | `rg '"version": "1\.6\.0"' package.json` matches | package.json | verified |

## Planning evidence

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | registry tarball diff | pi-ai 1.6.0 `dist/index.d.ts`, `dist/compat.d.ts` and `dist/api/openai-completions.d.ts` are byte-identical to 1.5.1 | `registry.npmjs.org/@earendil-works/pi-ai/-/pi-ai-1.6.0.tgz` vs `-1.5.1.tgz` | 1.6.0, diffed 2026-11-21 | A3, O1 (no source change needed) |
| PE-002 | registry tarball diff | pi-coding-agent 1.6.0 `dist/index.d.ts` is byte-identical; only `core/extensions/types.d.ts` gains `reportError` and `core/model-resolver.d.ts` drops two unused exports | `registry.npmjs.org/@earendil-works/pi-coding-agent/-/pi-coding-agent-1.6.0.tgz` | 1.6.0, diffed 2026-11-21 | O1 |
| PE-003 | upstream release notes | 1.6.0 breaking change is extension components `render(): readonly string[]` | https://github.com/earendil-works/pi/releases/tag/v1.6.0 | 2026-11-21 | A3 (package registers no components; `rg -n "registerMessageRenderer\|Container\|render\(\)" src/` → no match) |
| PE-004 | source code (both versions) | `detectCompat()` sets `supportsStrictMode: false` for `openai-completions` in 1.5.1 and 1.6.0, so the strict-schema path is unreachable for NaN | `node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js` | 1.5.1 and 1.6.0 | O5 |
| PE-005 | source code (both versions) | 1.6.0's `supportsDeveloperRole` default is `true only for api.openai.com`; the generated catalog pins `false` for every NaN entry, so the wire stays `system` | `dist/api/openai-completions.js` `detectCompat()` + `scripts/models.generated.ts` | 1.6.0 | O3 |
| PE-006 | source code (both versions) | 1.6.0 counts `rawUsage.reasoning_tokens` when `completion_tokens_details.reasoning_tokens` is absent; 1.5.1 returns 0 | `dist/api/openai-completions.js:1182` | both | O4 |
| PE-007 | source code (both versions) | 1.6.0 adds `connection.?closed`, bare `ECONNRESET|ECONNABORTED|ECONNREFUSED|ETIMEDOUT|EPIPE`, `connection reset by peer` and the websocket lifetime text to `RETRYABLE_PROVIDER_ERROR_PATTERN` | `dist/utils/retry.js` | 1.6.0 | O6 |
| PE-008 | repo measurement | NaN's gateway closes SSE streams before `finish_reason` (issue #2), so retry coverage is load-bearing for this package | `test/issue-2-truncated-stream.test.ts`, AGENTS.md "Verified API facts" | 2026-09-13, unchanged | O6 |
| PE-009 | live resolution check | under `bun test` the streaming API resolves to the repo's `node_modules` copies (host anchor = the test file), never an ambient install | `import.meta.resolve` probe run 2026-11-21 | 2026-11-21 | O3–O6 (tests measure the pinned 1.6.0) |

## Log

| date | event |
| :--- | :--- |
| 2026-11-21 | Ledgers cut from the issue #45 report (`sdk-monitor`), verbatim S1 frozen, tarball diff and surface comparison recorded as PE-001/PE-002. |
| 2026-11-21 | RED corpus written (`test/pi-ai-1-6-0-contract.test.ts`) and run against the pinned 1.5.1: 6 pass / 6 fail — the flat reasoning-token group and all five new retry wordings fail, every other pin holds. |
| 2026-11-21 | Baselines captured before the bump: canonical payload dump of every catalog model × `off`/`low`/`max` (1.5.1) → `/tmp/pi160-before.json`. |
| 2026-11-21 | devDependencies bumped to 1.6.0, `bun install` (`bun.lock`), contract test green, payload dump re-captured (1.6.0) → byte-identical. |
| 2026-11-21 | Documentation realigned: README EN/ES verified-against line + badges, CHANGELOG 1.6.0, AGENTS.md verified-facts bullet, README maintenance rule. |

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-11-21 | O1 + O10 | `rg -c '"@earendil-works/pi-(ai\|coding-agent)": "1\.6\.0"' package.json` → `2`; `rg '"version": "1\.6\.0"' package.json` → match; `bun.lock` updated by `bun install` (`+ @earendil-works/pi-ai@1.6.0`, `+ @earendil-works/pi-coding-agent@1.6.0`) | ok |
| 2026-11-21 | O2 | `rg '"@earendil-works/pi-ai": "\^1\.4\.0"' package.json` → match (peer range untouched) | ok |
| 2026-11-21 | O3–O6 RED | `bun test test/pi-ai-1-6-0-contract.test.ts` on the pinned 1.5.1 → `6 pass / 6 fail / 26 expect` (flat reasoning token + 5 retry wordings red) | ok |
| 2026-11-21 | O3–O6 | same suite on 1.6.0 → `12 pass / 0 fail / 28 expect` | ok |
| 2026-11-21 | O7 | `/tmp/pi160-before.json` (1.5.1) and `/tmp/pi160-after.json` (1.6.0) → `sha256 7179c57b78d3fa2af2c90122558efdbdc8262241c644a755e68584bd28a7322d` for both | ok |
| 2026-11-21 | O8 | `bun test` → `477 pass / 0 fail / 2185 expect / 40 files`; `bun run typecheck` → exit 0 | ok |
| 2026-11-21 | O9 | `rg -c '^#{2,4} ' README.md README.es.md` → `24` each; heading-level sequences identical (the `#35 S11)` prose line at `README.es.md:408` is a pre-existing regex false positive, identical at base); `rg -c 'version-1\.6\.0-blue' README.md README.es.md` → `1` each | ok |
