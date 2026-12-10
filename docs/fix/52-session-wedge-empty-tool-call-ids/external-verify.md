# EXTERNAL VERIFY — receipt

```
EXTERNAL VERIFY — base: 47d09b1 · head: 7dd4abc
Blockers: 0
Advisories: 3
  1. src/openai-compat-sanitizer.ts:13-47 — the module-header enumeration of
     corrected shapes still stops at 5 (empty `tools` array); the new empty
     tool-call-id repair is not numbered there, though README EN/ES, CHANGELOG
     and AGENTS.md all document it. Nothing in the header asserts the old
     truth, so doc-completeness only. Smallest action: add shape 6 to the
     header comment.
  2. README.md:86 / README.es.md:86 — the new bullet says "every announced
     tool call carries a non-empty `id`" without the
     `type !== "function"` (grammar-call) exclusion that the implementation
     and AGENTS.md state. pi-ai's wire always emits `type: "function"`
     (PE-004), so it cannot reproduce today — wording precision only.
  3. docs/fix/52-session-wedge-empty-tool-call-ids/SPEC.md Evidence (O7) —
     attempt-log counts have drifted again (817 `mimo-v2.6-flash` attempt
     rows / still 5 × 400 / payloads 2,170,428 → 2,170,686 at verification
     time vs 790 recorded). PE-010 anticipates the rotation; the signature,
     not the count, is the evidence. Nothing to do.
Sibling sweep: clean
Completeness: S1-S21 resolved — S2/S4/S11/S12/S13-S17 proven from primary
  sources (receipts re-run here); S6/S8/S9/S10/S18/S19/S20 carry dated
  dispositions (D-52-02/03/04, pinned by test/issue-52-empty-tool-call-ids.test.ts:267-297);
  S21 recorded in decisions. Obligations O1-O9 all `verified`, validators
  re-run green here.
Spot check: bun test → 583 pass / 0 fail / 3248 expect / 45 files → match
  (also matches the reported sanitizer suite 21/0/99 and the payload
  differential: only the phantom fixture differs base vs head)
Verdict: VERIFIED
```

## Verification record (2026-11-26)

Commands observed (all run in this checkout at `7dd4abc`, tree clean):

- `bun test` → 583 pass / 0 fail / 3248 expect / 45 files.
- `bun run typecheck` → exit 0.
- `bun test test/issue-52-empty-tool-call-ids.test.ts` → 12 pass / 0 fail / 44 expect.
- `bun test test/openai-compat-sanitizer.test.ts` → 21 pass / 0 fail / 99 expect.
- `git diff --stat 47d09b1 -- src/context-overflow-classifier.ts` → no output (exit 0).
- `git diff 47d09b1 --stat -- test/openai-compat-sanitizer.test.ts` → no output; no removed test lines anywhere under `test/` (0 lines starting `-` beyond the diff header).
- `bash -c 'rg -q "tool_call_id" README.md README.es.md && rg -q "1.6.4" package.json CHANGELOG.md && diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)'` → exit 0; badges `version-1.6.4` in both READMEs.
- Archive receipts: transcript `2026-11-25T17-24-52-559Z_01a213bd-24cf-708b-a681-cd801e702cf6.jsonl` → `"toolCallId":""` ×1, `"type":"toolCall","id":""` ×1; attempt log → 817 `mimo-v2.6-flash` attempt rows, 5 × status 400, `payload_bytes` 2,170,428 / 2,170,483 / 2,170,553 / 2,170,633 / 2,170,686.

Independent probes (writer's tests are not evidence; probe script run from
`mktemp` scratch against a `git archive 47d09b1` base copy with `node_modules`
symlinked — nothing executed against the live tree):

- Phantom pair (system, user, assistant `id:""/name:""`, result
  `tool_call_id:""`): id → `call_function_2_0`, name → `function`, result bound
  pairwise-equal; no empty id survives anywhere in the payload.
- Two calls (one empty, one real `real-9`) with two empty results: pairwise
  binding in order; the real id never rewritten; `real-9` result bound to it.
- Orphan empty result dropped; orphan REAL result (`real-orphan`) preserved
  untouched byte-for-byte.
- Determinism: identical history sanitized twice → byte-identical payloads
  (no prefix-cache invalidation).
- Healthy replay, content-block tool call, real-id orphan, grammar call
  (`type:"custom"`), and a no-tool-calls payload: base 47d09b1 vs head 7dd4abc
  → byte-identical (the healthy fixture folds assistant text parts at BOTH
  commits — pre-existing documented behavior, not a change-caused difference).
- Differential matches the unit's own Evidence row exactly: only the phantom
  fixture differs, and only in the two empty ids + empty name.
- Non-tool message between the calls and their results (computed boundary from
  the binding wording): cursor reset behaves as documented — the empty stray
  result is dropped, nothing invented.

Stability check: the reproducer-like fixtures stay quiet on untouched adjacent
code (healthy replay, real-id orphan, grammar call, no-tool-calls — all
identical base vs head), so no misattribution.

Sibling sweep: `rg anonymousToolCallSeq` over tracked text → no surviving
mention in `src/` or docs (all "counter" hits are the unrelated HTTP-attempts
inflight/60 s counters or statements of the new truth). ÷2.0 mentions only
record its rejection (D-52-02 / CHANGELOG / AGENTS.md). Clean.
