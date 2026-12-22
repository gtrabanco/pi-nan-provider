# Decisions — fix/issue-40-nan-mcp-server-1-5-0

Decision log for this unit. The frozen decisions live in the unit doc's `## Log`;
this file carries the path-protection records the checkpoint gate reads when a
protected path (`**/*.test.*`) changes.

## Decision log

| ID      | Decision                                                                                                                                              | Alternatives considered                                                                                                                                                                                                                                                                                                                                                 | Rationale                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| D-40-01 | Bump the pin to `1.5.0` and update the documented surface (both READMEs, AGENTS.md, CHANGELOG, package version, badges) in one patch release `1.5.5`. | Pin-only change (rejected: leaves both READMEs claiming a 9-tool surface and a `1.3.0` default, violating AGENTS.md README-sync rule S11); skip the version bump (rejected: AGENTS.md S10 requires a bump in the same PR); bump to MINOR 1.6.0 (rejected: the verified pi baseline is unchanged at 1.5.x, and the version policy reserves MINOR for pi minor realigns). | Issue #40 S7 (`1.3.0` → `1.5.0`), S8 gates, S9 commit; AGENTS.md version policy + README-sync rule  |
| D-40-02 | Keep the checker's five-tool `bridgedtools` scope and the `nan-media` registration description untouched.                                             | Widen `bridgedtools` to all ten upstream tools (rejected: the scope is the audio/image/transcription contract the checker guards, and native registration already exposes every tool); rewrite the registration description (rejected: model-visible prompt text unrelated to the pin bump, out of issue #40's scope — recorded as optional polish).                    | Issue #40 S6 (added tools informational), `src/index.ts:103-111`, `scripts/check-nan-mcp-server.ts` |

## Path protection records

`test/mcp-media.test.ts` is a protected path (`**/*.test.*`). The RED phase moves
the pin assertion from `1.3.0` to the requested `1.5.0` before the constant
changes; no other assertion is relaxed, deleted or skipped.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/mcp-media.test.ts | P1 | 2026-11-16 | execute-phase | Issue #40 S7 names the value change (DEFAULT_NAN_MEDIA_MCP_VERSION 1.3.0 -> 1.5.0); the existing default-spawn assertion is the frozen reproducer for that rule, so it moves to the requested value red-first and the implementation makes it pass. The env-override, custom-command, timeout, disable and credential tests in the same file stay untouched as the regression corpus.
approval | test/mcp-media.test.ts | P1 | 2026-11-16 | human-owner | Owner instruction 2026-11-16 (S1): "Apply to this repository: issue #40 in its own branch & make a pr when finish the implementation" — explicit order to apply issue #40, whose step 1 is the pin change; the assertion is the only automated proof of that step.
```
