# EXTERNAL VERIFY — issue #88 (PR #92)

Recorded 2026-12-10 by an external verification session (read-only protocol:
no commit, no push, no branch, no forge mutation; live tree untouched
throughout — `git status` clean before and after).

```
EXTERNAL VERIFY — base: 8992730 · head: aff4120
Blockers: 0
Advisories: 3
  1. AGENTS.md:676 documents the loopback exception as "127.0.0.0/8"; the
     implementation (src/nan-tools.ts isLoopbackHost) accepts only canonical
     dotted-quad 127.a.b.c. The gap is in the safe direction: `new URL`
     rejects/normalises the odd forms (http://127.1 fails to parse as a host
     the code would trust; 07.0.0.1 canonicalises to 7.0.0.1, which is NOT
     loopback and is correctly rejected), so no non-loopback host passes.
     Advisory: prose states a wider exception than the code implements.
  2. C8/O10's validator `rg -c "annotations:" src/nan-tool-defs.ts` is a
     textual heuristic (a comment mentioning "annotations:" would inflate it;
     it prints 5 today because the count coincides). An AST-level check was
     run instead and confirms 5/5 tools with exactly the declared values
     (readOnlyHint:true ×4, destructiveHint:false ×1). Advisory: the pinned
     validator is not the invariant itself.
  3. The read gate remains a check-then-open path race (TOCTOU) —
     stat/realpath, then readFileSync. D-88-11 records this honestly as out
     of the unit's threat model; restated here so the control is not read as
     stronger than it is.
Sibling sweep: clean — old-truth mentions survive only as dated historical
narrative (AGENTS.md #88 bullet, CHANGELOG 1.9.3 Security section,
docs/LOGS.md), never as a live assertion; no src/ or README surface still
describes the existsSync-only gate, the prompt-derived TTS name, the
unvalidated base URL or the dropped timeout. src/usage.ts NAN_USAGE_URL is
hardcoded https (outside this unit's surface, unaffected).
Completeness: S1–S15 all resolved (S2–S11 to green code+tests, S12 to the
1.9.3 bump with npm's newest published = 1.9.2, S13/S14 to the acceptance
gates, S15 to the disjoint file list); Obligations O1–O16 all `verified`
with validators re-run green in this session (O1's RED corpus reproduced in
a mktemp scratch: base tree 8992730 + HEAD corpus → 9 pass / 26 fail,
exactly the recorded figures).
Spot check: `bun test test/issue-88-media-tool-read-controls.test.ts -t "key-shaped"` → match (1 test, 34 filtered, 0 fail, 2 expects, 592 ms — the recorded "exits 0 and the case records 0 fetch calls" reproduces).
Verdict: VERIFIED
```

Independent probes beyond the shipped suite (own derive-from-wording cases,
all green against the head):

- 25 MiB boundary via sparse files: 26,214,401 bytes → cap named, 0 fetch
  calls; exactly 26,214,400 → uploaded (cap inclusive as documented).
- Backslash sibling on POSIX: a literal file `proj\secret.wav` *outside* the
  root is rejected (the `\` is not a separator here); an in-root file of the
  same name uploads. `isInsideRoot` is correct on POSIX.
- Base URL: `http://localhost.evil.com` rejected (no substring match bug),
  `127.1.2.3` accepted (127/8 per AGENTS.md), `126.0.0.1`/`128.0.0.1`
  rejected, `http://[::1]:5` accepted, scheme-less value rejected.
- S6's own example: `timeoutMs: 300` with a live caller signal → "timed out
  after 300ms" at 302 ms wall.
- capText boundary: 8192-byte input untouched (no marker); 8193-byte input →
  exactly 8192 bytes total with the marker inside the budget (D-88-04).
- TTS `0640` verified for the explicit `outputName` path too (mode & 0777 =
  416), not only the hashed default.
- `nan_voices` static text is 660 bytes — under the 8 KiB cap, delivered
  byte-identical (the cap cannot truncate a legitimate static response).
- Peer-floor compat: pi-coding-agent 1.4.0's own `dist/core/extensions/types.d.ts`
  already declares `annotations?: ToolAnnotations` and the 5-arg
  `execute(toolCallId, params, signal, onUpdate, ctx)` — the signal/annotations
  bindings hold across the whole `^1.4.0` peer range, not only the installed
  1.9.0.

Gates re-run in this session: `bun test` → 832 pass / 0 fail / 4620 expect /
62 files, 3.38 s (≤5 s budget); `bun run typecheck` → exit 0;
`bun test test/issue-85-native-media-tools.test.ts test/compat.test.ts` →
38 pass / 0 fail.

**Disclosed incident (verification-side, not a defect of the change):** one
probe crossed `nan_stt`'s tool boundary without an injected transport and
used global fetch: 1 × POST /v1/audio/transcriptions to the default
`https://api.nan.builders/v1` carrying the session environment's real
`NAN_API_KEY`, with a 44-byte synthetic WAV fixture; the gateway answered
401. No file content beyond that fixture left the machine, no live-tree or
local mutation occurred, nothing to clean; recorded here because the
verification protocol forbids live side effects. All other probes used
injected transports.
