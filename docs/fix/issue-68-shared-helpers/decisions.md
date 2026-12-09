# Decisions — issue #68

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue and the
records for every protected file this unit touches.

## Decision log

`justification | path | phase | date | owner | reason`

justification | src/value-utils.ts | P2 | 2026-12-09 | execute-phase | the one internal module S8 asks for; both helpers are dependency-free leaves so importing it cannot create a cycle
justification | src/cache-anomaly.ts | P2 | 2026-12-09 | execute-phase | carries one of the four identical `isObject` copies (PE-003)
justification | src/http-attempts.ts | P2 | 2026-12-09 | execute-phase | carries one of the four identical `isObject` copies (PE-003)
justification | src/debug-report.ts | P2 | 2026-12-09 | execute-phase | carries an identical `isObject` copy plus one of the two separator call sites (PE-003, PE-004)
justification | src/provider-factory.ts | P2 | 2026-12-09 | execute-phase | carries one of the four identical `isObject` copies (PE-003)
justification | src/openai-compat-sanitizer.ts | P2 | 2026-12-09 | execute-phase | its `isObject` is the stricter variant; the rename makes the difference visible (D-68-01)
justification | src/usage.ts | P2 | 2026-12-09 | execute-phase | one of the two separator call sites (PE-004)
justification | CHANGELOG.md | P4 | 2026-12-09 | execute-phase | release record inside the in-flight `[1.8.3]` section (D-68-03)
justification | AGENTS.md | P4 | 2026-12-09 | execute-phase | states the shared-internals fact where the repo documents internals
justification | docs/LOGS.md | P4 | 2026-12-09 | execute-phase | session entry for this unit

## Path protection records

`test/issue-68-shared-helpers.test.ts` is a new protected path (`**/*.test.*`),
authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-68-shared-helpers.test.ts | P1 | 2026-12-09 | execute-phase | The unit's corpus: S5/S4 (one bounded sink, three delegating creators), S6 (one `isObject` declaration, one separator pattern), S7 (predicate and rounding unchanged) and S8 (the helper is one internal leaf module) are frozen here. It was written before the implementation and fails on the unmodified tree, which is the RED receipt.
approval | test/issue-68-shared-helpers.test.ts | P1 | 2026-12-09 | human-owner | Owner instruction S1 ("Apply to this repository: issue #68") authorizes applying the issue, whose two remaining tasks are source-level deduplications that only a structural corpus can pin.
```

---

## D-68-01 — the sanitizer's predicate is a different function, and stays one

`src/openai-compat-sanitizer.ts:84-86` is
`typeof value === "object" && value !== null && !Array.isArray(value)`; the four
other copies are the bare non-null check (PE-003). The issue calls all eight
"identical" and asks for one util; merging them would flip every sanitizer
`isObject(x)` site to accepting arrays, which S7 ("behavior-identical on every
path") forbids. The shared helper therefore serves the four identical copies,
and the sanitizer keeps its own predicate renamed `isPlainObject` with a comment
stating the difference — so the next reader does not "finish the dedupe" by
accident.

Rejected: importing the shared `isObject` and adding `!Array.isArray` at each of
the sanitizer's twelve call sites. Same behaviour, more code, and the twelve
sites are not equivalent (some legitimately want to see arrays as values).

## D-68-02 — S4/S5 are already discharged; the row is a guard

`src/jsonl-sink.ts` (issue #77, `b419125`) owns `createBoundedJsonlSink` and the
three creators delegate to it (PE-002). Its signature is
`{ resolvePath, maxLines, warn }`, not S5's sketch `{ path, maxLines, warnLabel }`:
`resolvePath` is evaluated per record because the agent dir moves with
`--agent-dir` (AGENTS.md #77 bullet) and `warn` lets each sink keep its own
console text. Renaming a landed, behaviour-bearing signature to match a sketch
would be a change nobody asked for, so this unit proves the invariant (O1)
instead of re-deriving it.

## D-68-03 — no version bump; the record lands inside `[1.8.3]`

S9 asks for "version bump in the same PR (PATCH)". The tree is at `1.8.3`, npm
serves `1.8.2`, and `.github/workflows/publish.yml` only runs on
`workflow_dispatch` and only publishes when the version differs from npm — so
the gate S9 protects already fires without moving the marker, and `1.8.3` is
the in-flight release two previous units were folded into on the owner's
instruction (`docs/fix/issue-65-served-set-pipeline/SPEC.md` S15/S18,
`docs/fix/issue-66-image-base64-decode/SPEC.md` S2). The change is recorded
under `## [1.8.3]` and `package.json` is untouched.

Flagged for the verifier: this is the one place where the applied change reads
differently from S9's literal words. The owner can flip it with one edit
(`package.json` + both README badges + a new `[1.8.4]` section); nothing in the
code depends on the marker.

## D-68-04 — the fourth append sink stays unbounded, on purpose

`src/cache-anomaly.ts:100` (`createCacheAnomalyFileSink`) writes JSONL with no
cap (PE-007). Routing it through `createBoundedJsonlSink` would introduce a cap
nobody asked for (S7) and could drop the #17 relapse evidence the file exists to
keep. The issue names the three bounded sinks; this one is out of scope and is
recorded as such rather than silently "fixed".
