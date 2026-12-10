# Decisions — issue #85

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue.

## Decision log

- D-85-01 (2026-12-10) — Exposure split: `nan_tts`/`nan_voices` register
  `direct` (TTS is the daily-use surface; voices is free and tiny) and
  `nan_stt`/`nan_embed`/`nan_rerank` register `deferred` (occasional use;
  discoverable by tool_search without system-prompt cost). Source: the issue's
  "Exposure" bullet and PE-010.
- D-85-02 (2026-12-10) — TypeBox import lives in ONE module
  (`src/nan-tool-defs.ts`): the runtime schemas + handlers of all five tools.
  `typebox` rides transitively with pi-coding-agent 1.9.0 (bun.lock:284) but
  is not a direct devDependency; S1b freezes `package.json` this unit, so the
  formalization lands with the next version bump and costs a one-file edit.
- D-85-03 (2026-12-10) — Tool names: `nan_tts`, `nan_stt`, `nan_embed`,
  `nan_rerank`, `nan_voices` (the short prefix from the issue's naming
  proposal). The old `mcp__nan_media__*` ids disappear with the bridge.
- D-85-04 (2026-12-10) — `src/mcp/` dissolves: `api-key.ts` → `src/api-key.ts`,
  `state.ts` → `src/nan-state.ts`, `media-server.ts` npx/command helpers die
  with the bridge, its gate halves become `src/media-gate.ts`
  (`mediaToolsEnabled`/`mediaToolsSource`), and `host-support.ts` + its
  connector-missing messaging die: with no registration there is no
  "no extension connects MCP servers" report to defuse.
- D-85-05 (2026-12-10) — Tools register unconditionally when the gate is
  enabled, with NO API-key requirement at load time (the old bridge warned and
  skipped without a key): `nan_voices` needs no key and a key typed into the
  env after load must not require a `/reload`; a request without a key fails
  with the explicit ported message instead.
- D-85-06 (2026-12-10) — `/nan-mcp` survives as the toggle of the native
  tools (same persisted key `mediaMcp`, no migration), dropping the
  register/unregister plumbing; `bridge files are gone` receipts live in the
  acceptance suite.
- D-85-07 (2026-12-10) — `get_quota` is NOT ported: the legacy per-model
  counters froze when NaN moved to a credit pool (the server itself flags
  them and recommends get_usage); `/nan-usage` (GET /v1/usage) is the real
  surface. Issue justification, recorded here per acceptance criterion C3.
- D-85-08 (2026-12-10) — `test/compat.test.ts` retargets three cases from the
  bridge (nan-media server registered / skipped / NAN_MEDIA_MCP=0) to the
  native tools (five tools registered / loud-skip without registerTool /
  NAN_MEDIA_MCP=0 hides all five). Same invariant per case, new surface.
- D-85-09 (2026-12-10) — Suites whose ONLY subject was the bridge are deleted,
  not retargeted: `test/mcp-media.test.ts` (stdio spawn config),
  `test/nan-mcp-command.test.ts` (register/unregister plumbing),
  `test/mcp-host-connector.test.ts` (connector-missing guard for servers we
  no longer register), `test/check-nan-mcp-server.test.ts` (gone script).
  Their live-behavior coverage is re-established in
  `test/issue-85-native-media-tools.test.ts` (registration/execution/gate
  groups) — nothing about the new surface is untested.

## Path protection records

path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-85-native-media-tools.test.ts | P1 | 2026-12-10 | execute-phase | The unit's acceptance suite: C1 (five tools, TypeBox schemas, executable without the MCP connector), C4 (write safety) and C7 (native gate + /nan-mcp) are frozen here. It was written before the implementation and fails on the unmodified tree (missing src/nan-tools.ts), which is the RED receipt (O8).
approval | test/issue-85-native-media-tools.test.ts | P1 | 2026-12-10 | human-owner | Owner instruction S1 ("Apply to this repository: issue #85") authorizes applying the issue, whose acceptance criteria mandate this suite; the owner's workflow §2/§6 mandates the test-first RED corpus.
justification | test/compat.test.ts | P3 | 2026-12-10 | execute-phase | The entrypoint-contract suite pins what `extension(pi)` registers per pi version; the issue replaces the registered surface (bridge → five native tools), so three cases must retarget or they would pin dead behavior forever. Same invariant, new surface (D-85-08).
approval | test/compat.test.ts | P3 | 2026-12-10 | human-owner | Owner instruction S1 authorizes applying the whole issue #85, which mandates the bridge removal these cases pin; workflow §6 ("for every existing command sharing changed code, one test proving its previous behavior still holds") is satisfied by the retargeted assertions per invariant.
approval | test/issue-85-native-media-tools.test.ts | P5 | 2026-12-10 | human-owner | Owner correction instruction (2026-12-10: "Apply to this repository: triage and fix those that deserve to fix…") authorizes the correction batch on the external-verify findings; the blocker B1 fix lands as a RED-first group inside the unit's own acceptance suite (already path-protected at P1). No assertion of the pre-correction corpus is weakened: the env-only case keeps passing and gains the stored-credential layer above it.
approval | test/compat.test.ts | P5 | 2026-12-10 | human-owner | Same correction instruction; the A3 fix renames one stale test label and trims one stale env-cleanup key left by the P3 retarget — assertions untouched (workflow §6: the previous-behavior tests must not lie about what they pin).

## Correction batch log (P5, 2026-12-10)

- D-85-10 (2026-12-10) — B1 fix: `nanRequest` resolves `resolveStoredNanApiKey() ?? env` per request (read live, same precedence the provider's `envApiKeyAuth` uses and the base bridge used). The `NanToolOptions.fetchImpl` transport seam is untouched; no API-shape change. A3 folded into the same batch (stale label + stale env key in the retargeted suite); A2 folded (delete the orphaned `mock-nan-media-mcp.mjs` fixture, zero importers). A1 stays deferred to the 1.9.0 bump per D-85-02 (S1b froze `package.json`; the deferral is recorded, not silent).
- D-85-11 (2026-12-10, owner decision S3) — **Auth is env-only for the media tools**: "Solo queremos usar la api key, utilizar los valores de la cli de nan ya no tiene sentido". The P5 stored-credential layer is REVERTED by owner decision (B1's option (b), the receipt's own smallest action): `nanRequest` reads only `NAN_API_KEY`; the stored `/login nan` credential is not consulted. Scope: media tools + their 3 doc claims only — the provider keeps pi's `envApiKeyAuth` (stored→env, pi's own documented mechanism), `/nan-usage` and `/nan-debug` keep their current paths; extending further needs an explicit owner order. The O11 row's status notes the supersession (history preserved in-row, not erased).

## Path protection records (P6)

approval | test/issue-85-native-media-tools.test.ts | P6 | 2026-12-10 | human-owner | Owner decision S3 ("Solo queremos usar la api key…") rewrites the P5 auth group inside this already-approved suite: same file, new env-only invariant, no prior assertion weakened beyond what the owner ordered.
