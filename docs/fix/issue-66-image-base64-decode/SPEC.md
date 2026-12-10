# Issue #66 — native base64 decode for `/images/edits` reference images

https://github.com/gtrabanco/pi-nan-provider/issues/66

Baseline: `main` @ `f3b2d48` (tree clean), `package.json` **1.8.3** — unpublished
(`npm view @gtrabanco/pi-nan-provider version` → `1.8.2`), `devDependencies`
pinned to pi 1.8.0 / pi-ai 1.8.0, Bun 1.4.6 / Node 26.13.0 on this machine.
Baseline gates on that tree: `bun test` → **721 pass / 0 fail / 3939 expect / 53
files**; `bun run typecheck` → exit 0 (PE-001, evidence row 1).

This unit applies the issue as written: one decode call on the
`/images/edits` reference-image path, its correctness pinned, and the stale
comment replaced with the measured rationale. No new configuration surface, no
wire change other than the bytes arriving faster, no live NaN call.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #66".

- **S2** (live instruction): "no actualices package.json los cambios de esta
  issue entran dentro de 1.8.3".

- **S3** (issue §Goal): "Reference-image decoding uses the oldest pattern left
  in the codebase:" — ```ts
  const bytes = Uint8Array.from(atob(image.data), (char) => char.charCodeAt(0));
  ``` — "One throwaway binary string plus a per-character JS loop building a
  second array."

- **S4** (issue §Goal, measurement table): "`Uint8Array.from(atob(...),
  charAt)` | **~145 ms** | 2" versus "`Buffer.from(b64, "base64")` | **~0.68
  ms** | 1" for "decode of 1 MB base64" — "~214× — a realistic
  4-reference-image edit (2 MB each) moves **~1.4 s** of user-visible latency
  into the runtime's native path. Cold path (one call per edit request), but
  directly felt."

- **S5** (issue §Proposal): "Decode with `Buffer.from(b64, "base64")` — the same
  `node:buffer` primitive `src/zip.ts` already imports; both pi runtimes (Node
  CLI, Bun sessiond on sessiond-on-Bun) provide it. `Buffer` instances are
  proper `Uint8Array` subclasses, so the `Blob(...)` construction keeps working
  unchanged (copy if needed — still far below the loop cost)."

- **S6** (issue §Proposal): "Update the stale inline justification "decode with
  atob (no Buffer: the extension must not assume a Node-only global)" — the
  runtime paths of this codebase already depend on Node builtins (`node:fs`,
  `node:crypto`, `node:buffer` in `zip.ts`), so the comment no longer reflects a
  real constraint."

- **S7** (issue §Proposal, optional): "Optional follow-up (do **not** ship in
  the same PR): `Uint8Array.fromBase64` is present on Bun today (TC39, stage 3)
  and would drop the Node-only import; only introduce it behind a one-time
  feature probe if the maintainer wants zero `node:buffer` in `images.ts`."

- **S8** (issue §Proposal, closing): "`sniffImageMimeType` stays as-is: its
  16-char head read measures ~1 µs either way (measured)."

- **S9** (issue §Acceptance criteria 1): "`test/nan-images.test.ts`: an edit
  request with a multi-MB reference image produces a byte-identical multipart
  body part (same bytes into the `Blob`; decode correctness pinned with a
  non-ASCII byte pattern, not spaces)."

- **S10** (issue §Acceptance criteria 2): "Existing suites pass unchanged;
  `bun test` + `bun run typecheck`."

- **S11** (issue §Acceptance criteria 3): "The stale "no Buffer" comment updated
  with the measured rationale."

- **S12** (issue §Acceptance criteria 4): "Version bump in the same PR (PATCH);
  `CHANGELOG.md` entry." — the version half is **superseded by S2** (no bump:
  the change ships inside the in-flight `1.8.3`); the `CHANGELOG.md` entry
  stands and lands under `[1.8.3]`.

- **S13** (issue §Related): "Independent of every other perf issue (different
  file, no shared path)." — disposition 2026-12-08 (external verify advisory 1):
  scope fact, no task row; verified by `git diff --numstat f3b2d48..HEAD -- src/`
  → `26 5 src/images.ts` only, disjoint from issue #64's files.

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S9 | An edit request with multi-MB reference images (non-ASCII byte pattern, incl. `0x00`/`0xFF`) carries byte-identical bytes in every `image[]` multipart part, and each part keeps its own MIME type. | `bun test test/nan-images.test.ts` exits 0; the byte-identity group reads the `Blob` back with `arrayBuffer()` and compares against the source bytes (`Buffer.compare === 0`) for both parts |
| C2 | S3, S4, S5 | The reference-image decode is the native `Buffer.from(b64, "base64")` path — the per-character `atob` loop is gone — and the decode is not slower than the loop it replaced. | `bun test test/nan-images.test.ts` exits 0 with the ratio group: for the same base64 payload, the real `generateImages` edit call (best-of-5) costs less than half of the in-process `Uint8Array.from(atob(...), charCodeAt)` decode (best-of-5; RED on `f3b2d48`), and the structural group pins `src/images.ts` to no `Uint8Array.from(atob` plus the `Buffer.from(image.data, "base64")` decode (RED on `f3b2d48`); `rg -n "Uint8Array\.from\(atob" src/` matches nothing — bound corrected 2026-12-08, see `## Log` |
| C3 | S6, S11 | The stale "no Buffer / Node-only global" justification is gone and replaced by the measured rationale, with `Buffer` imported from `node:buffer` as `src/zip.ts` already does. | `rg -n "must not assume a Node-only global" src/images.ts` no match (exit 1); `rg -n 'import \{ Buffer \} from "node:buffer"' src/images.ts` matches; the file's comment names the measured decode figures |
| C4 | S8, S7 | Scope bound: `sniffImageMimeType` is untouched (its `atob` head read stays), and `Uint8Array.fromBase64` is not introduced. | `git diff -U0 -- src/images.ts` shows no hunk touching `sniffImageMimeType`; `rg -n "atob\(" src/images.ts` → exactly 2 matches and no more: `:303` (`atob(data)`, the validator) and `:537` (the sniffer's `atob(base64.slice(0, 16))`); `rg -n "fromBase64" src/ test/` → no match |
| C5 | S10 | No existing expectation changes and the deterministic gates stay clean. | `bun test` exits 0 with ≥721 pass and 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` shows deletions `0` for `test/nan-images.test.ts` |
| C6 | S2, S12 | No version bump; the release note lands inside the in-flight `[1.8.3]` section. | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `git diff --name-only` lists no `package.json`; `rg -n "issue #66" CHANGELOG.md` matches a line below the `## [1.8.3]` heading and above the next release heading |
| C7 | S1 (§6 differential) | Behaviour on the edit path is unchanged for every valid reference image; the one divergence (malformed base64) is measured, recorded, and reported — not hidden. | base (`f3b2d48` archive) vs change differential over the edit-path scenario matrix: identical FormData fields, identical part bytes, identical result objects for every valid payload; the malformed-base64 scenario differs exactly as PE-006 states |
| C8 | S1 (§7 docs) | The repo states the fact where it documents image/API behaviour, and the session is journaled. | `rg -n "issue #66" AGENTS.md docs/LOGS.md` both match |
| C9 | S1 (§6), PE-006 | Invariant: a reference payload outside the standard base64 alphabet or badly padded still fails locally with the base's error and never reaches the gateway. | `bun test test/nan-images.test.ts` exits 0 with the invalid-base64 group (error, message containing `invalid characters`, no request); the differential's S9/S10 rows are byte-identical to the base |

## Scope notes

- **D-66-03 — validation is kept, as a native pass.** The first cut (pure
  `Buffer.from`) was measured against the base and diverged: for base64 outside
  the standard alphabet or with bad padding the base failed locally while the
  change spent a request on the garbage (PE-006, PE-009). `atob` is therefore
  kept as a **validator** in front of the native decode — same `DOMException`,
  same message, ~0.4 ms for a 2.8 MB payload — so the edit path is
  byte-identical to the base in every scenario, invalid payloads included. The
  alternative (dropping the local failure) was rejected on the repo's own rule
  that an unusable value fails locally instead of spending one of the 100
  monthly image requests on a guaranteed 400 (`src/images.ts` size validation,
  AGENTS.md).
- **`sniffImageMimeType` keeps `atob`** (S8): a 16-character head read is µs and
  the issue rules the change out of scope.
- **No benchmark harness is committed.** The ratio guard inside the unit test is
  the perf receipt; the issue's own numbers are re-measured here (PE-002,
  PE-007) rather than copied.

### Planning evidence

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | measurement | Baseline gates on the base tree: 721 pass / 0 fail / 3939 expect / 53 files, typecheck exit 0, `package.json` 1.8.3, npm latest 1.8.2 | `bun test`, `bun run typecheck`, `bun -e 'require("./package.json").version'`, `npm view @gtrabanco/pi-nan-provider version` on `f3b2d48` | 2026-12-08 (this unit) | O6, C5 |
| PE-002 | measurement | For a 2 MiB non-ASCII payload (2,796,204 base64 chars) on this machine: `Uint8Array.from(atob(...), charCodeAt)` → **375.22 ms** (best-of-3, first run) / **189.77 ms** (best-of-5, warmed; re-measured 2026-12-08 in the correction batch: the warmed loop varies 28–64 ms with machine load — the cold figures above are run-dependent, the direction and order of magnitude are not); `Buffer.from(b64, "base64")` → **0.59–3.70 ms**; the shipped validating path (`atob` + `Buffer.from`) → **1.01 ms** | `/tmp/nan66probe/probe.mjs` and `/tmp/nan66probe/strict-probe.mjs` under Bun 1.4.6 (`performance.now`) | 2026-12-08 (this unit) | O2, C2 |
| PE-003 | pinned-code | The decode site is `src/images.ts:404-411`: comment "Decode base64 with atob (no Buffer: the extension must not assume a Node-only global)." plus `Uint8Array.from(atob(image.data), (char) => char.charCodeAt(0))` | `src/images.ts` (base `f3b2d48`) | 2026-12-08 (this tree) | O2, O3, C2 |
| PE-004 | pinned-code | `node:buffer` is already the repo's explicit import for `Buffer`: `src/zip.ts:12` and `src/http-attempts.ts:41` both `import { Buffer } from "node:buffer"` | `src/zip.ts:12`, `src/http-attempts.ts:41` | 2026-12-08 (this tree) | O3, C3 |
| PE-005 | measurement | `new Blob([buffer], { type })` reproduces the source bytes exactly: 2 MiB non-ASCII payload round-tripped through `blob.arrayBuffer()` compares equal to the source for both the `Buffer` and the loop decoder; the `Blob` copies (no aliasing of the caller's buffer) | `/tmp/nan66probe/probe.mjs` (Bun 1.4.6) | 2026-12-08 (this unit) | O1, C1 |
| PE-006 | measurement (corrected 2026-12-08) | `atob` and `Buffer.from` differ **only** on payloads outside the standard alphabet or with bad padding. Measured: `"abc"` (truncated) decodes 2 bytes on both; `"AB-_"`, `"a==="`, `"!!!!"`, `"AAAAA"` → `atob` throws `InvalidCharacterError` ("The string contains invalid characters."), `Buffer.from` returns 0–3 bytes (it accepts `-`/`_` as URL-safe and skips the rest); whitespace and missing padding are accepted by both. The behaviour is identical on Node 26.13.0 and Bun 1.4.6; the *message* is not (corrected 2026-12-08, external verify advisory 2): Node 26.13.0 throws `InvalidCharacterError "Invalid character"` for `"AB-_"`/`"a==="`/`"!!!!"` and `"The string to be decoded is not correctly encoded."` for `"AAAAA"`, while Bun 1.4.6 throws `"The string contains invalid characters."` for all four — the suite is Bun-only (`bun:test`, CI runs `bun test`), so the `invalid characters` assertion never runs on Node. The first draft claimed `atob("abc")` throws — false on both runtimes — and was corrected after the base-vs-change differential showed scenario S5 (truncated) identical while S9/S10 (invalid alphabet, bad padding) diverged | `/tmp/nan66probe/atob.test.mjs` run with `node --test` (the sanctioned node form) and `/tmp/nan66probe/atob.mjs` under Bun 1.4.6; base-vs-change differential scenarios S5/S9/S10 | 2026-12-08 | D-66-03, O9, O10, C7, C9 |
| PE-007 | unknown | The issue's exact figures (~145 ms per 1 MiB decode, ~0.68 ms native, "~214×", "~1.4 s" for 4×2 MiB) were measured on the reporter's machine at 1 MiB and are **not** reproduced verbatim here (2 MiB → 101×). The direction and order of magnitude hold; no absolute number from the issue is promoted to a measured fact by this unit | issue #66 §Goal vs PE-002 | 2026-12-08 | C2 (the ratio guard, not an absolute ms budget) |
| PE-008 | pinned-code | `sniffImageMimeType` is the only other `atob` in the file and stays as-is (S8); it reads 16 characters, so the file keeps exactly one `atob(` after the change | `src/images.ts:505-540`; issue #66 §Proposal closing line | 2026-12-08 (this tree) | O4, C4 |
| PE-009 | measurement | Guard options for the same 2 MiB payload (b64 2,796,204 chars), best of 5 on Bun 1.4.6: base loop 189.77 ms; `Buffer.from(b64)` alone 0.59 ms; alphabet regex scan 6.82 ms (13.55 ms with the decode); `atob` + `Buffer.from(binary, "latin1")` 2.00 ms; `atob` validation + `Buffer.from(b64)` **1.01 ms**. All four decode paths produce identical bytes. The regex is both slower and less faithful (`"AAAAA"` passes it but `atob` throws), so validation stays on `atob` | `/tmp/nan66probe/strict-probe.mjs` (Bun 1.4.6) | 2026-12-08 (this unit) | D-66-03, O10 |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phase `P1` = RED corpus, `P2` = native decode + comment, `P3` = docs, differential and gates.

| obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | S9, S1, PE-005 | Invariant: every `image[]` multipart part carries the reference image's bytes exactly (non-ASCII pattern, NUL/0xFF included) and its own MIME type | P1 | Add the byte-identity group to the edit-path suite | `test/nan-images.test.ts` | `bun test test/nan-images.test.ts` exits 0 with the group reading each part back via `arrayBuffer()` and comparing against the source bytes | `## Evidence` row (O1) | verified |
| O2 | S3, S4, S5, PE-002, PE-003 | Rule: the reference-image decode is native (`Buffer.from(b64, "base64")`), not the per-character `atob` loop, and is measurably cheaper than the loop | P1 | Write the RED ratio group first (in-process loop reference vs the real edit call) | `test/nan-images.test.ts` | `bun test test/nan-images.test.ts` exits 0 with the ratio group and the structural group; both RED on `f3b2d48`; `rg -n "Uint8Array\.from\(atob" src/` matches nothing | `## Evidence` row (O2) | verified |
| O3 | S6, S11, PE-003, PE-004 | Docs: the stale "no Buffer / Node-only global" justification is replaced by the measured rationale and `Buffer` comes from `node:buffer` | P2 | Import `Buffer` from `node:buffer` and rewrite the decode comment with the measured figures | `src/images.ts` | `rg -n "must not assume a Node-only global" src/images.ts` no match (exit 1); `rg -n 'import \{ Buffer \} from "node:buffer"' src/images.ts` matches | `## Evidence` row (O3) | verified |
| O4 | S8, PE-008 | Compatibility invariant: `sniffImageMimeType` keeps its own `atob` head read and no hunk touches it; the only other `atob(` is the O10 validator call | P2 | Do not touch the sniffer | `src/images.ts` | `git diff -U0 -- src/images.ts` shows no hunk touching `sniffImageMimeType`; `rg -n "atob\(" src/images.ts` prints exactly `src/images.ts:303` (`atob(data)`) and `src/images.ts:537` (sniffer head read); `rg -n "const decoded = atob\(" src/images.ts` prints exactly one line | `## Evidence` row (O4) | verified |
| O5 | S7 | Scope bound: `Uint8Array.fromBase64` is not introduced (follow-up only, behind a probe) | P2 | Do not add it | none (constraint) | `rg -n "fromBase64" src/ test/` → no match (exit 1) | `## Evidence` row (O5) | verified |
| O6 | S10 | Invariant: no existing expectation changes; the deterministic gates stay clean | P3 | Run both gates in the foreground; append cases instead of editing them | `test/nan-images.test.ts` | `bun test` exits 0 with ≥721 pass / 0 fail; `bun run typecheck` exits 0; `git diff --numstat -- test/` shows 0 deletions for `test/nan-images.test.ts` | `## Evidence` row (O6) | verified |
| O7 | S2, S12, PE-001 | Constraint: no `package.json` bump; the release note goes inside the in-flight `[1.8.3]` section | P3 | Add the `CHANGELOG.md` entry under `## [1.8.3]`; leave `package.json` untouched | `CHANGELOG.md` | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `git diff --name-only` lists no `package.json`; `rg -n "issue #66" CHANGELOG.md` matches inside the 1.8.3 section | `## Evidence` row (O7) | verified |
| O8 | S1 (§7) | Use case: the repo states the decode fact where it documents image/API behaviour and the session is journaled | P3 | `AGENTS.md` bullet, `docs/LOGS.md` entry, this unit's `## Evidence`/`## Log` | `AGENTS.md`, `docs/LOGS.md`, this unit dir | `rg -n "issue #66" AGENTS.md docs/LOGS.md` both match | `## Evidence` row (O8) | verified |
| O9 | S1 (§6), PE-006 | Failure state: the edit path is byte-identical to the base for every valid payload, and the malformed-base64 behaviour is measured, fixed (O10) and reported rather than silently absorbed | P3 | Run the base-vs-change differential over the edit-path matrix; record what it found in `## Evidence` and D-66-03 | `docs/fix/issue-66-image-base64-decode/SPEC.md` | base (`f3b2d48` archive) vs change differential: identical FormData fields, part bytes and result objects across the 10-scenario matrix, the three malformed scenarios included | `## Evidence` row (O9) | verified |
| O10 | S1 (§6 differential), PE-006, PE-009 | Failure state: an `ImageContent` whose base64 is outside the standard alphabet or badly padded still fails locally with the same `DOMException`, its same message, and spends no request — what the base did and a bare `Buffer.from` dropped | P2 | Validate with `atob` in front of the native decode (native pass, no JS loop) | `src/images.ts` | `bun test test/nan-images.test.ts` exits 0 with the invalid-base64 group asserting `stopReason "error"`, a message containing `invalid characters`, and no request URL; the base-vs-change differential reports 10/10 identical scenarios | `## Evidence` row (O10) | verified |
| O11 | EXTERNAL VERIFY blocker 1, S10 | Invariant: the ratio guard is load-insensitive — the declared `bun test` gate is deterministic on a loaded runner — and the guard still fails on `f3b2d48` | P5 | Rework the guard: subject best-of-5 first, reference best-of-5, `loopMs / 2` bound, plus a structural source group | `test/nan-images.test.ts` | five consecutive `bun test` runs each exit 0 with ≥724 pass / 0 fail; a copy of the file in a `git archive f3b2d48` scratch exits non-zero with both new checks failing | `## Evidence` row (O11) | verified |
| O12 | EXTERNAL VERIFY advisory 2, PE-006 | Ledger truth: the `atob` message differs between the pinned runtimes (the behaviour does not) | P5 | Correct PE-006's "Identical" sentence with the measured matrix | `docs/fix/issue-66-image-base64-decode/SPEC.md` | `rg -n "Invalid character" docs/fix/issue-66-image-base64-decode/SPEC.md` matches the Node message | `## Evidence` row (O12) | verified |
| O13 | EXTERNAL VERIFY advisory 3, S6 | Docs truth: the sniffer reads 16 base64 characters, not 16 bytes | P5 | Correct the `AGENTS.md` clause | `AGENTS.md` | `rg -n "16-byte head" AGENTS.md` no match (exit 1); `rg -n "16 base64 characters" AGENTS.md` matches | `## Evidence` row (O13) | verified |
| O14 | EXTERNAL VERIFY advisory 1, S13 | Completeness: every `S#` carries a task row or a dated disposition | P5 | Record S13's disposition | `docs/fix/issue-66-image-base64-decode/SPEC.md` | `rg -n "disposition 2026-12-08" docs/fix/issue-66-image-base64-decode/SPEC.md` matches | `## Evidence` row (O14) | verified |
| O15 | EXTERNAL VERIFY advisory 4, S4 | Docs truth: the CHANGELOG's four-reference total follows from the figure printed beside it (4 × ~190 ms ≈ 760 ms) | P5 | Correct the clause; keep the measured `~190 ms` figures with their PE-002 provenance | `CHANGELOG.md` | `rg -n "most of a second" CHANGELOG.md` matches and `rg -n "more than a second" CHANGELOG.md` no match (exit 1) | `## Evidence` row (O15) | verified |

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-08 | PE-001 baseline (pre-change) | `f3b2d48` tree: `bun test` → **721 pass / 0 fail / 3939 expect / 53 files**; `bun run typecheck` → exit 0; `package.json` 1.8.3; npm latest 1.8.2 | ok |
| 2026-12-08 | P1 RED receipt (O2) | `bun test test/nan-images.test.ts` on the unmodified tree with the new cases appended → **42 pass / 1 fail**: ratio group `Expected: < 17.71` / `Received: 137.36` (in-process loop reference 177.11 ms against a 137.36 ms edit call); the byte-identity group passed pre-change by design (compatibility anchor) | ok |
| 2026-12-08 | PE-009, D-66-03 (guard choice) | `/tmp/nan66probe/strict-probe.mjs`: 2 MiB payload — loop 189.77 ms, `Buffer.from` alone 0.59 ms, regex scan 6.82 ms, `atob`+latin1 2.00 ms, `atob` validate + `Buffer.from(b64)` 1.01 ms; every path byte-identical; `atob` is the only faithful validator (`"AAAAA"` passes the regex, `atob` throws) | ok |
| 2026-12-08 | O1 | `bun test test/nan-images.test.ts` byte-identity group: 2 MiB and 2 MiB+1 patterned payloads (NUL and 0xFF present, verified by assertion) round-trip through the `Blob` with `Buffer.compare === 0`; part types stay `image/png` / `image/jpeg` | ok |
| 2026-12-08 | O2 | ratio group GREEN: the edit call decodes in a few ms against the in-process loop reference (190–375 ms), far below the frozen `loopMs / 10` bound; `rg -n "Uint8Array\.from\(atob" src/` → no match (exit 1) | ok |
| 2026-12-08 | O3 | `rg -n "must not assume a Node-only global" src/images.ts` → no match (exit 1); `rg -n 'from "node:buffer"' src/images.ts` → line 27 (`import { Buffer } from "node:buffer"`) | ok |
| 2026-12-08 | O4 | `rg -n "atob\(" src/images.ts` → `:303` `atob(data)` (the O10 validator) and `:537` `atob(base64.slice(0, 16))` (the sniffer); `rg -n "const decoded = atob\(" src/images.ts` → one line; `git diff -U0 -- src/images.ts` has no hunk touching the sniffer | ok |
| 2026-12-08 | O5 | `rg -n "fromBase64" src/ test/` → no match (exit 1) | ok |
| 2026-12-08 | O6 | `bun test` → **724 pass / 0 fail / 3963 expect / 53 files** (721 before, +3); `bun run typecheck` → exit 0; `git diff --numstat -- test/` → `59 0 test/nan-images.test.ts` (additions only) | ok |
| 2026-12-08 | O7 | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git status --porcelain` lists no `package.json`; `rg -n "issue #66" CHANGELOG.md` matches inside `[1.8.3]`, above `## [1.8.2]` | ok |
| 2026-12-08 | O8 | `rg -n "issue #66" AGENTS.md docs/LOGS.md` matches both; this unit's `## Evidence`/`## Log` completed | ok |
| 2026-12-08 | O9 differential (§6) | `/tmp/nan66probe/differential.ts` — 10 scenarios driven through the real `createNanImagesApi` on a `git archive f3b2d48` copy and on this tree (url, method, headers, form fields, per-part size/type/SHA-256, result `stopReason`/`errorMessage`/output hashes): `diff` exit 0, byte-identical. The first run, before O10, diverged on S9/S10 exactly as PE-006 describes — that is the difference O10 removes | ok |
| 2026-12-08 | O10 | `bun test test/nan-images.test.ts` invalid-base64 group: `AB-_`, `a===`, `!!!!` each yield `stopReason "error"`, a message containing `invalid characters`, and no request; the same group was RED on the first cut (`Received: "stop"`); differential 10/10 identical | ok |
| 2026-12-08 | O11 (correction batch) | `bun test` → **725 pass / 0 fail** in 7 consecutive foreground runs (5 at load average 3.9–4.6, 2 under 4 neutral CPU hogs taking it to 8.06 — the range where the old guard failed 4 of 10 runs); `bun test test/nan-images.test.ts` → 44 pass / 0 fail; the final file copied into a `git archive f3b2d48` scratch → **42 pass / 2 fail** (`Expected: < 22.14 / Received: 79.94` on the ratio group, `Expected to not contain: "Uint8Array.from(atob"` on the structural group) | ok |
| 2026-12-08 | O12 | `rg -n "Invalid character" docs/fix/issue-66-image-base64-decode/SPEC.md` → PE-006 (line 119) carries the Node 26.13.0 messages (`Invalid character`, `The string to be decoded is not correctly encoded.`), re-measured in this session against Bun 1.4.6 | ok |
| 2026-12-08 | O13 | `rg -n "16-byte head" AGENTS.md` → no match (exit 1); `rg -n "16 base64 characters" AGENTS.md` → line 883 | ok |
| 2026-12-08 | O14 | `rg -n "disposition 2026-12-08" docs/fix/issue-66-image-base64-decode/SPEC.md` → line 73 (the S13 row) | ok |
| 2026-12-08 | O15 | `rg -n "most of a second" CHANGELOG.md` → line 69; `rg -n "more than a second" CHANGELOG.md` → no match (exit 1) | ok |
| 2026-12-08 | O2/O6 re-run after the batch | `bun test test/nan-images.test.ts` → 44 pass / 0 fail; `rg -n "Uint8Array\.from\(atob" src/` → no match (exit 1); `bun run typecheck` → exit 0; `git diff --numstat f3b2d48 -- test/` → `150 0 test/nan-images.test.ts` (additions only — no base expectation touched); `git diff --stat cffcd36 -- src/` → empty (the batch changes no runtime byte, so the O9/O10 differential evidence stands) | ok |
| 2026-12-08 | one-shot batch F1–F3 (triage: advisory, owner consent) | F1: `src/images.ts` sniffer comment now "first 16 base64 characters (≈12 bytes)" — sibling of the AGENTS.md fix; `rg -n "first 16 bytes" src/images.ts` → no match (exit 1). F2: the `~190 ms` figures in `AGENTS.md`, `CHANGELOG.md` and the `src/images.ts` comment now carry the cold-run qualifier plus the 28–64 ms warmed range. F3: PE-002 carries the re-measurement note. Gates: `bun test` exit 0 (725 pass), `bun run typecheck` exit 0; `src/` wire untouched (comment-only), so the O9/O10 differential still stands | ok |

## Log

- 2026-12-08 — Intent resolved from state: issue #66 `OPEN`, `Status: proposal — not implemented`, loop still present at `src/images.ts:408`, no unit dir → **`proceed`**; S2 is consistent with state (`package.json` 1.8.3 unpublished, npm latest 1.8.2).
- 2026-12-08 — P0: ledgers frozen (`S1..S13`, `C1..C9`, `PE-001..PE-009`, `O1..O10`, scope notes / D-66-03) before the first line of code.
- 2026-12-08 — P1: RED corpus appended to `test/nan-images.test.ts` (byte identity + the ratio guard); on the base the ratio group fails (137 ms vs a 177 ms loop reference), the byte-identity group passes by design.
- 2026-12-08 — P2: `src/images.ts` imports `Buffer` from `node:buffer`, decodes with `Buffer.from(data, "base64")`, and the stale "no Buffer" comment is replaced by the measured rationale.
- 2026-12-08 — P2 correction (cut by the §6 differential, obligation O10): the pure-`Buffer.from` cut diverged from the base on invalid-alphabet/padded base64 — base failed locally, head sent the request. `atob` returns as a native validator in front of the decode; the invalid-base64 test was written RED (`Received: "stop"`) before the fix.
- 2026-12-08 — Measurement correction: PE-006's first text claimed `atob("abc")` throws. It does not, on either pinned runtime; the row now carries the measured matrix (`node --test` for Node 26.13.0, `atob.mjs` for Bun 1.4.6) and the correction is recorded instead of silently rewritten.
- 2026-12-08 — Validator corrections found while closing the ledger (recorded, not silently rewritten): O4/C4 said the file would keep exactly one `atob(`, but the O10 validator is itself an `atob(` call, so the check now names both sites (`:303` validator, `:537` sniffer); and the `AGENTS.md` bullet wrapped `issue` / `#66` across a line break, which made O8's `rg -n "issue #66"` miss the file — the bullet is now on one line.
- 2026-12-08 — P3: `CHANGELOG.md` entry inside `[1.8.3]`, `AGENTS.md` decode bullet, `docs/LOGS.md` session entry, this unit's Evidence/Log.
- 2026-12-08 — P4: both gates in the foreground (`bun test` 724 pass / 0 fail / 3963 expect / 53 files; `bun run typecheck` exit 0), base-vs-change differential byte-identical over 10 scenarios, every obligation flipped to `verified`. No `package.json` bump (S2).
- 2026-12-08 — Correction batch (external verify: NEEDS-DECISION, 1 blocker + 4 advisories): all five findings triaged — blocker plus advisories 1–3 and the `CHANGELOG.md` clause of advisory 4 fixed; advisory 4's run-dependent `~190 ms` figures kept with their PE-002 provenance (`n/a`, recorded here). Blocker root cause: the ratio guard timed one cold subject sample against a best-of-3 reference and ran the reference first, so its ~6 MiB of garbage landed inside the subject's window — `bun test` failed 4 of 10 head runs (724 → 723 pass) while `f3b2d48` stayed 3/3 green at 721 pass under the same load.
- 2026-12-08 — P5: the guard now times the subject first, best-of-5, against a best-of-5 reference with a `loopMs / 2` bound, and a structural group pins the source pair (no `Uint8Array.from(atob`, `Buffer.from(image.data, "base64")`) so regression detection no longer rests on a timing ratio — one threshold cannot separate the measured populations with margin on both sides (base `elapsed/loop` 0.64–1.30, head 0.012–0.067). RED on `f3b2d48`: 42 pass / 2 fail.
- 2026-12-08 — Validator corrections in this batch (recorded, not silently rewritten): C2/O2 said "less than a tenth" / `loopMs / 10`; the shipped bound is `loopMs / 2` with best-of-5 on both sides and the structural group joined the check.
- 2026-12-08 — one-shot batch F1–F3 (post-triage advisories, owner consent "Arregla F1-F3 y los demás ignoralos"): sniffer comment precision (F1), cold-run qualifiers on the `~190 ms` figures (F2), PE-002 re-measurement note (F3). F4 (external recheck) and F5 (`.gitignore` policy) left to the owner by instruction; no issue filed for any of them.
