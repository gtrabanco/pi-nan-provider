# External verify — issue #66

2026-12-08 (full verdict; no prior `EXTERNAL VERIFY` receipt existed for this
unit — `docs/fix/issue-66-image-base64-decode/` held only `SPEC.md`).

Binding: unit dir `docs/fix/issue-66-image-base64-decode/`, base ref
`origin/main` = `f3b2d48`, head = `cffcd36` (single commit
`perf(images): decode reference images natively, keep base64 validation (#66)`;
worktree clean before and after). Conduct: read-only — no commit, no push, no
branch, no forge call, no source/test/doc edit other than this receipt. No
mutation-path command introduced by the change exists (the change adds no CLI,
flag, hook or emitter), and every harness ran against `git archive` copies in
`mktemp -d` scratch with an injected `fetch`; no live NaN call, no network.

```text
EXTERNAL VERIFY — base: f3b2d48 · head: cffcd36
Blockers: 1 —
  1. test/nan-images.test.ts:891 — the new ratio guard
     `expect(elapsed).toBeLessThan(loopMs / 10)` is load/JIT-sensitive, so the
     unit's own declared gate (C5 / O6 / S10: "`bun test` exits 0 with ≥721
     pass and 0 fail") is not deterministic.
     Reproducer: `bun test` (full suite) on this 6-core machine at load
     average 4–8 → 4 of 10 runs `723 pass / 1 fail`, always this test, e.g.
     `Expected: < 5.195855000000028 / Received: 6.142852999999377` and
     `Expected: < 2.801906400000007 / Received: 28.01906400000007`
     (test/nan-images.test.ts:891; the comment at :889-890 asserts a "10x
     margin … ~0.01x" that does not hold once the reference loop warms).
     Mechanism: the bound is `min` of 3 warmed in-process loop decodes ÷ 10
     against a *single* full `generateImages` call (decode + 2 MiB `Blob`
     copy + mock fetch + response parse). Warmed loop = 28–52 ms here →
     bound 2.8–5.2 ms, while the call measures 6–28 ms; the 10× only appears
     while the reference loop is still cold. The subject is timed once, the
     reference best-of-3 — the comparison is asymmetric in the failing
     direction.
     Base-vs-head evidence: `git archive f3b2d48` scratch, same machine/load →
     `bun test` 3/3 runs `721 pass / 0 fail / 3939 expect / 53 files`, exit 0
     (the test does not exist at base); head's `bun test test/nan-images.test.ts`
     alone 3/3 green (`43 pass / 0 fail`), so the flake only appears in the
     full-suite gate the change declares as its acceptance. Copying the head
     test file into the base scratch gives the writer's RED receipt
     (`42 pass / 1 fail`, `Expected: < 5.92 / Received: 147.07`) — the guard
     is real, its bound is not stable.
     Stability check: quiet on the other 723 tests in all 10 runs, quiet at
     base under the same load — nothing untouched reproduces it, so the
     failure is correctly attributed to the change's own new test.
     Smallest action (→ /aw-local-apply): make the guard load-insensitive —
     time both sides best-of-N (or time the decode step only) — and keep it
     RED on `f3b2d48`.
Advisories: 4 —
  1. docs/fix/issue-66-image-base64-decode/SPEC.md (S13 row) — S13
     ("independent of every other perf issue — different file, no shared
     path") carries no C# acceptance row, no O# obligation and no dated
     disposition. The claim itself verifies true here (`git diff --numstat
     origin/main..HEAD`: src-side change is `26 5 src/images.ts` only,
     disjoint from issue #64's files), and the #65 receipt resolved the
     equivalent state-fact claim (S17) the same way, so nothing the need names
     was dropped — only unledgered. Smallest action: one dated disposition
     line in the SPEC.
  2. SPEC.md PE-006 — "Identical on Node 26.13.0 and Bun 1.4.6" is wrong for
     the message: re-measured here, `atob("AB-_")` throws
     `InvalidCharacterError "Invalid character"` (and `"AAAAA"` →
     `"The string to be decoded is not correctly encoded."`) on Node 26.13.0,
     versus `"The string contains invalid characters."` on Bun 1.4.6.
     Behaviour is identical (same error class, local failure, zero requests —
     my base-vs-head differential is byte-identical under *both* runtimes),
     and the suite is Bun-only (`bun:test`, CI runs `bun test`), so the
     `invalid characters` assertion in the new test never runs on Node.
     Ledger prose only.
  3. AGENTS.md:883 — "`atob` read of the 16-byte head": the sniffer slices 16
     base64 *characters* (`src/images.ts:537`, `base64.slice(0, 16)` ≈ 12
     bytes); CHANGELOG.md:73 and SPEC.md both say "16 characters". Prose slip
     in contract text, no behaviour claim.
  4. AGENTS.md:877, CHANGELOG.md:67/69, src/images.ts:424 — the "~190 ms"
     loop figure is a cold-ish run (PE-002); the warmed loop measures 28–52 ms
     on this machine (the numbers in the failing assertions above) against
     1.7 ms for the validating native path (re-measured here, best-of-5,
     2 MiB, Bun 1.4.6), and 4 × 190 ms = 760 ms is not "more than a second"
     (CHANGELOG.md:69) unless the cold figure is used. Direction and order of
     magnitude hold (24–100× faster); only the absolutes are run-dependent.
Sibling sweep: clean — every surviving mention of the removed loop is past
  tense or intentional: AGENTS.md:877 "instead of the … loop",
  CHANGELOG.md:65 "ran", docs/LOGS.md:11 describing the tree at intent
  resolution, test/nan-images.test.ts:867 the in-test reference implementation
  the guard compares against. No comment, doc or README asserts "no Buffer" /
  "Node-only global" / the per-character loop as current truth (`rg` over the
  tree exits 1); README.md and README.es.md carry no `atob`/`Buffer`/
  `charCodeAt` text at all; the AGENTS.md, CHANGELOG.md and docs/LOGS.md diffs
  are pure additions (13/0, 12/0, 39/0), so no contract sentence was removed
  or rewritten — no lost qualifier, no flipped modality. The only replaced
  text is the `src/images.ts` decode comment: its dropped constraint ("the
  extension must not assume a Node-only global") is superseded for a stated,
  verified reason (`node:buffer` already imported at src/zip.ts:12 and
  src/http-attempts.ts:41), and the new comment's figures are the unit's own
  measurements (advisory 4).
Completeness: S1–S12 resolved; S13 open as a verified fact (advisory 1).
  Obligations O1–O10: every validator re-run green here except O6 (blocker 1)
  — O1/O10 unit suite `43 pass / 0 fail` ×3; O2 `rg "Uint8Array\.from\(atob"`
  over `src/` exit 1 plus RED-on-base receipt reproduced; O3 stale comment gone
  (exit 1) + `import { Buffer } from "node:buffer"` at line 27; O4
  `rg "atob\("` → exactly `:303` and `:537`, `rg "const decoded = atob\("` →
  one line, `git diff -U0 -- src/images.ts` hunks at 26/290/406 touch no
  sniffer line; O5 `rg "fromBase64" src/ test/` exit 1; O7 version `1.8.3`,
  no `package.json` in the diff, `issue #66` at CHANGELOG.md:64 inside
  `[1.8.3]` (heading line 8, next release line 122); O8 `issue #66` at
  AGENTS.md:874 and docs/LOGS.md:6; O9/O10 my own differential — 16 scenarios
  (valid 11 B / 256 B / 2 MiB, two references with distinct MIME types,
  truncated `abc`, invalid alphabet, bad padding, `!!!!`, `AAAAA`, empty,
  whitespace, missing padding, newline-only, text-only JSON, HTTP 403,
  missing mimeType) driven through the real `createNanImagesApi` on
  `git archive f3b2d48` and on `cffcd36` with injected fetch: url, method,
  headers, form fields, per-part size/type/SHA-256, `stopReason`,
  `errorMessage` and output — `diff` exit 0, byte-identical, including the
  four malformed cases (local error, same message, 0 requests), and the same
  differential re-run under Node 26.13.0 is byte-identical too. Own probes
  beyond the matrix: the 2 MiB part SHA-256 equals the source bytes
  (`a095cb3e…`), an 11 B part equals `sha256("hello world")` (pooled
  `Buffer` `byteOffset` handled correctly by `Blob` on Bun *and* Node), and a
  200k-string fuzz over both alphabets found 0 divergences among the 126,698
  strings `atob` accepts while all 73,337 rejected strings were rejected by
  both (Bun 1.4.6 and Node 26.13.0). `bun run typecheck` exit 0.
Spot check: `bun test` → match (724 pass / 0 fail / 3963 expect / 53 files,
  exit 0) — but the identical command returned 723 pass / 1 fail in 4 of 10
  runs here, which is blocker 1; because the gate disagrees with itself, no
  number in this receipt was taken from the unit's Evidence table — every
  command above was re-run by this verification.
Verdict: NEEDS-DECISION (test/nan-images.test.ts:891 — the declared
  `bun test` gate is not deterministic)
```

Findings for the implementer (no edit made here): `test/nan-images.test.ts:891`
→ smallest action is a load-insensitive bound (best-of-N on both sides, or
timing the decode step only) that stays RED on `f3b2d48`; route to
`/aw-local-apply`.
