# Issue #105 — decisions and edit justifications

Frozen decisions live in `SPEC.md` (`D-105-01` … `D-105-06`). This file holds
the path-protection records the edit gate requires for every protected path the
change touches, in the unit's own shape (`path-protection-records@1`), plus the
decisions taken while implementing.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/pi-ai-1-10-0-contract.test.ts | P1 | 2026-12-12 | execute-phase | New RED-first contract suite for issue #105 (S4): floor pins for pi-ai and pi-coding-agent 1.10.0 plus the NaN retry/overflow invariants re-pinned on the new runtime. It fails its two floor cases on the pre-change 1.9.1 tree and passes after the bump. No pre-existing test is replaced by it.
justification | test/pi-ai-1-9-0-contract.test.ts | P2 | 2026-12-12 | execute-phase | S3/S4 re-pin: the pi-coding-agent case changes from the [1.9.0, 2.0.0) range to a plain >= 1.9.0 floor and is renamed, with the reason in the header. Every NaN-facing invariant pin stays byte-unchanged; the 1.10.0 floor lives in the new suite (D-105-04).
justification | test/context-overflow-classifier.test.ts | P2 | 2026-12-12 | execute-phase | S10/D-105-02: the expectation test now computes UTF-8 bytes (Buffer.byteLength) instead of UTF-16 code units, the constant is renamed ESTIMATED_BYTES_PER_TOKEN, and one non-ASCII case pins that the byte estimate exceeds the old char estimate on a CJK body. The subject of every case is unchanged.
justification | test/issue-52-empty-tool-call-ids.test.ts | P2 | 2026-12-12 | execute-phase | S10/D-105-02: the import follows the constant rename and the "from the same bytes" expectation is computed with Buffer.byteLength, which is what its title always claimed. The archived-payload measurement, the ÷2.0 case and every sanitizer case are unchanged, so the #52 reproducer still holds.
justification | test/issue-18-cold-cache-524.test.ts | P2 | 2026-12-12 | execute-phase | S10/D-105-02: import rename only. The file already imported the constant without using it; the rename keeps the import resolvable and no case changes, so the 524 classifier behaviour is untouched.
justification | test/issue-70-repo-skills.test.ts | P3 | 2026-12-12 | execute-phase | S5/S9: EXPECTED_SKILLS grows from two to three with pi-sdk-reverify and the reason recorded in the header (D-105-03), and one additive case pins the skill's ten-layer procedure, its three proposal lists and the capability sweep. The performance/TypeScript provenance cases and the repo-local/no-shipping invariant are unchanged.
justification | src/context-overflow-classifier.ts | P2 | 2026-12-12 | execute-phase | S10/D-105-02: estimateRequestTokens measures UTF-8 bytes with Buffer.byteLength (the payload_bytes metric), the constant is renamed ESTIMATED_BYTES_PER_TOKEN and the 3.47 byte-derived divisor is kept. memoSignature and both classifier branches are untouched (D-105-06).
justification | test/issue-3-model-switch-overflow.test.ts | P5 | 2026-12-12 | execute-phase | Sibling sweep repair owned by the #105 receipt's advisory 1 (owner request, 2026-12-12): the mock gateway's ratio constant and its comment misdescribe the estimator's unit as chars/3.47 after D-105-02 switched it to UTF-8 bytes. The fixtures are ASCII (byte length equals char length), so no expectation changes — constant renamed CHARS_PER_TOKEN → BYTES_PER_TOKEN with the reason in the comment, matching the #105 estimator contract pinned by test/context-overflow-classifier.test.ts.
```

## Implementation notes

- **D-105-02 in practice.** `safeJsonLength` became `safeJsonBytes`: the same
  `JSON.stringify` guarded by the same `try`, with `Buffer.byteLength(json,
  "utf8")` replacing `.length`. `undefined` stringify still answers 0. The
  memoized wrapper is untouched, so one serialization per request context still
  serves the #3 classifier and the #58 guard.
- **The gate receipt.** `src/context-overflow-classifier.ts` is not in a
  protected class; the test files are. The records above are the units the gate
  reads (`docs/fix/*/decisions.md`, every block consulted).
- **No fabricated numbers.** The 3.47 divisor and the 3.867 bytes/token figure
  are the #52 record, not a re-guess. The skill's worked receipt re-derives the
  1.10.0 file list with `npm pack` + `cmp` in a `mktemp -d` scratch tree.
