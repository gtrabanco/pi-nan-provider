# Decisions — fix/52-session-wedge-empty-tool-call-ids

Decisions behind the frozen ledgers. The path-protection records the checkpoint
gate reads for `**/*.test.*` changes are at the bottom.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-52-01 | Ship the recommended repair (option A of the four put to the owner). | `C` repair + the issue's ÷2.0 divisor / 80 % ceiling; `D` the issue's prescription only; `E` live probe first. | The owner answered the open scope question with "Create the PR". Option A is the one recommended in that question and the only one that repairs the cause; the counter-options remain a cheap re-cut if the owner prefers. Recorded so the reading of an unpicked option list is reviewable, never implicit. |
| D-52-02 | Reject `S8`/`S10`/`S18` and repair the payload instead of loosening the threshold. | Apply a correction multiplier (÷2.0) per `S19`-1; key the 400 branch on 80 % of the window per `S19`-3. | PE-001: the same turn the issue cites reports 561,307 prompt tokens — 53.5 % of the window. PE-002: the divisor over-estimates (3.867 real bytes/token), so ÷2.0 would fabricate 1,085,214 tokens for a request that is nowhere near the ceiling, force compaction on healthy sessions, and assert a cause that is not true. The actual payload defect (PE-003) keeps producing 400s after any threshold change. |
| D-52-03 | Do not adopt `S19`-2 as a threshold. | Use the tap's measured `payload_bytes` directly. | It is the same byte length `estimateRequestTokens` already sums — the issue's own table says it "matches `payload_bytes`". It changes the number, not the calibration, and would couple the classifier to a debug sidecar. `payload_bytes` stays the diagnostic it is. |
| D-52-04 | Repair in `src/openai-compat-sanitizer.ts`, leaving `src/context-overflow-classifier.ts` untouched (`S20` respected in substance). | Adding the repair to the classifier; a new module. | The sanitizer's stated contract is "always schema-valid … no matter how the history was constructed" — this is a schema defect, not an error-classification one. A second module for two repair rules would be the smell AGENTS.md names. |
| D-52-05 | Fallback ids are deterministic: `call_<name>_<messageIndex>_<callIndex>`. | Keep the monotonic `anonymousToolCallSeq` counter; derive from a hash of the arguments. | A request-varying id would change the payload on every replay and invalidate the server-side prefix cache — the exact cost path #35/#17 exists to observe. Position is stable for an appending history; compaction legitimately changes it. |
| D-52-06 | Drop a `tool` message only when its `tool_call_id` is empty AND no announced call is available to bind to. Everything else is preserved by value. | Drop every unpaired `tool` message; always invent an id. | An empty `tool_call_id` referencing nothing cannot be made valid by rewriting, so dropping is the only schema-valid outcome. An invented id would be just as invalid, and dropping by default would break the existing "leaves non-assistant messages untouched" contract that a non-empty-id orphan relies on. |
| D-52-07 | Unit doc and ledgers live on disk only, not force-added. | `git add -f docs/fix/52-…`. | PE-007: `docs/` is gitignored by owner decision; #40/#47/#49 are untracked the same way. |
| D-52-08 | The external-verify receipt's three advisories fold as one documentation batch (owner order, log 2026-11-27): A1 = sanitizer header shape 6, A2 = both READMEs scoped to function-type calls + the model-switch clause uncoupled from the size recheck, A3 = PE-010 re-measured (790 → 817 rows, 5 × 400 stable). No version move — the batch rides unreleased 1.6.4 (the #47-batch precedent); CHANGELOG gains a Docs bullet under `[1.6.4]`. Frozen verbatim text (SPEC, receipt, prior log entries) is left untouched: it documents the state of its run. | Fixing nothing (advisories are non-defects); a code re-cut of the grammar-call checkpoint. | The owner's standing "fix those that deserve to fix" order plus the fact that none of the three is a behavior defect; the batch repairs only where prose could mislead. The grammar-call behavior itself is correct and tabled by AGENTS.md.

## Path-protection records (`**/*.test.*` changes)

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-52-empty-tool-call-ids.test.ts | P1 | 2026-11-26 | execute-phase | New RED corpus for issue #52, written before any src/ change: the archived phantom turn (empty toolCall id + empty tool_call_id) is repaired into a valid pair, no empty id survives any payload, fallback ids are deterministic across replays, an empty function.name is repaired while grammar calls are untouched, multiple results bind pairwise, real ids and non-empty orphans are preserved, the unrepairable empty orphan is dropped, and the wire path through provider.stream() carries the repair. The second group pins the measurement that forbids loosening the threshold (3.47 over-estimates: 625,484 vs 561,307 real tokens at 53.5 % of the window). No pre-existing assertion touched.
```

| record | file | change | why it is not a relaxation |
|---|---|---|---|
| PP-52-01 | `test/issue-52-empty-tool-call-ids.test.ts` (new) | New suite, 12 cases. | Additive only. It pins the archived payload, the deterministic ids and the measured calibration that disproves the issue's remedy. |
| PP-52-02 | `test/openai-compat-sanitizer.test.ts` | **Untouched.** | The pre-existing suite is the regression guard for D-52-06 and O6: it must stay green byte-for-byte. |
