# External verify — issue #105 (pi 1.10.0 / pi-ai 1.10.0 adoption, the pi-sdk-reverify skill, Part C)

- base: e2baa4fa527889da6460f4f3614f9175a151c15b (`origin/main` @ package 1.9.5, devDeps 1.9.1)
- head: 965e9d0ea45df7b83665b22166584a5cef00f309 (branch `feat/105-pi-sdk-1-10-0`)
- verifier run: 2026-12-12 (UTC), strictly read-only against the live tree; scratch work under `/tmp/verify105` with `npm pack`, removed after (no live-tree mutation, no forge mutation, no code change proposed)

```
EXTERNAL VERIFY — base: e2baa4f · head: 965e9d0
Blockers: 0
Advisories: 1
  1. AGENTS.md:640 (the #3 classifier bullet) still describes the rewrite as a
     "chars/3.47 estimate" — D-105-02 (S10) changed the estimator to UTF-8 bytes
     (ESTIMATED_BYTES_PER_TOKEN), so the unit is stale on a non-ASCII payload
     (bytes ≥ code units; the divisor and the conservative direction are
     unchanged and ASCII is identical, verified by differential). Base-present
     prose in a surface the change rewrote around but not at this line;
     scope-matched precedent: issue-58 receipt, advisory 3 (base-present stale
     AGENTS prose → advisory, not blocker). Smallest action: one word swap in
     the #3 bullet when AGENTS.md is next open. The chars/3.47 mentions in the
     CHANGELOG 0.6.x-era entries (lines 2025/2078) are release-scoped history
     describing what shipped then and are not counted.
Known: 0
Sibling sweep: clean — no surviving ESTIMATED_CHARS_PER_TOKEN anywhere (rg exit 1);
  no surviving "within the verified 1.9.x line" outside the removed range's own
  narration and the SPEC's verbatim frozen request; no surviving "eight-check"
  or "two repo-local skills"/"both skills" (AGENTS.md now says nine-check /
  three skills, matching PE-105-07's SL-01…SL-09); no version-1.9.5 badge in
  either README; `registerPendingNamespace` appears nowhere in src/. The skill
  is not in the READMEs by design (unshipped `.pi/`, same as the two #70 skills).
Completeness: S1–S14 resolved — S1/S2 by an independent npm-pack+cmp diff of
  1.9.1 vs 1.10.0 in scratch (all 14 consumed pi-ai files byte-identical; only
  dist/index.d.ts adds the AnthropicMessagesSettings re-export; composer,
  model-resolver, config byte-identical; the pi-coding-agent deltas are exactly
  registerPendingNamespace/getPendingNamespaces + getResourcePathKey + the
  PendingNamespace type and its reachesTools note), S13 by registry (1.10.1 →
  E404, dist-tags.latest = 1.10.0); the #58 trigger files are byte-identical,
  so the no-probe decision (S14) is correct by the record's own rule — zero
  quota is the receipt, confirmed by the bunfig network guard staying live;
  no open S# and no ledger row outside `verified` (O1–O12 all re-ran green).
Spot check: bun test ./test/context-overflow-classifier.test.ts
  ./test/issue-52-empty-tool-call-ids.test.ts ./test/issue-18-cold-cache-524.test.ts
  → 37 pass / 0 fail (receipt row O7: 37 pass / 0 fail) — match. Full gate
  independently reproduced: bun test 1020 pass / 0 fail / 72 files in 3.42 s
  (O10: 3.48 s), typecheck exit 0, repo-layout + skills probe PASS.
Verdict: VERIFIED
```

## Verifier's own probes (the shipped tests are evidence of the writer, not of the request)

- **Tarball diff (S2/PE-105-02/03), re-derived from scratch.** `npm pack`
  1.9.1 and 1.10.0 of both host packages into a temp dir, `cmp` per consumed
  path. Result matches the change's claim exactly: every pi-ai file in
  `references/CONSUMED_SURFACE.md` byte-identical except `dist/index.d.ts`
  (one added type re-export); pi-coding-agent `provider-composer.js`,
  `model-resolver.js`, `config.js` byte-identical; the only diffs sit in
  `core/extensions/loader.js` (pending-namespace machinery + dedup import) and
  `core/extensions/types.d.ts` (`registerPendingNamespace`, `PendingNamespace`,
  the `reachesTools` note that S14 declines to adopt).
- **Estimator differential (D-105-02), derived from the S10 wording, not from
  the shipped tests.** ASCII context: estimate 58 = old char estimate 58.
  CJK/emoji context: byte estimate 79 > old char estimate 67 (271 bytes vs 232
  code units) — ASCII byte-identical, non-ASCII raises in the direction the
  classifier rewires an overflow. Constant exported as
  `ESTIMATED_BYTES_PER_TOKEN = 3.47`; the old name is unresolvable everywhere.
- **Retry/overflow invariants, run against the installed 1.10.0 runtime
  directly** (not through the shipped contract file): NaN's generic 400 is
  non-retryable and not an overflow; "Stream ended without finish_reason" and
  "upstream_error: upstream SSE stream failed" are retryable — the three pinned
  invariants hold on the new baseline.
- **S13**: `npm view @earendil-works/pi-ai@1.10.1` → E404;
  `dist-tags.latest` → 1.10.0.
- **Contract-text qualifier check** over every removed/rewritten sentence in
  AGENTS.md and the test headers: the version-policy example keeps its
  quantifier ("would claim verification against a pi 1.11 that does not
  exist"); "Rules for both…a figure from this repo, not from memory" survives
  in "Rules for all three" with the evidence form deliberately widened to
  "measurement or its command" (S6's procedure wording) — no lost qualifier, no
  flipped modality found.

Spot-check note for the next run: receipts O1–O12 re-ran green unchanged; since no corrections landed after this receipt, a re-run on this unit is a no-delta full verdict only if new commits touch the change's claims.

## Correction record — advisory 1 folded (2026-12-12, owner request)

Advisory 1 (AGENTS.md:640) and the two sibling test comments were repaired the
same day by owner request, in one batch:

- `AGENTS.md:640` — the #3 classifier bullet now reads "bytes/3.47 estimate,
  the UTF-8 byte metric `payload_bytes` records since #105".
- `test/issue-3-model-switch-overflow.test.ts` — `CHARS_PER_TOKEN` renamed
  `BYTES_PER_TOKEN` (comment rewritten; fixtures are ASCII, so byte length
  equals char length and every expectation is arithmetically identical).
  Path-protection row recorded in this unit's `decisions.md`.
- `test/2026-12-09-arregla-todos.test.ts:53` — the inline comment now says
  "bytes/3.47 (ASCII: chars == bytes)".

Post-repair sweep: `rg "chars/3\.47|CHARS_PER_TOKEN" src test scripts README.md
README.es.md AGENTS.md` → no match (the two CHANGELOG 0.6.x-era mentions stand
as release-scoped history). Gate after the repair: `bun test` 1,020 pass / 0
fail, `bun run typecheck` exit 0, the three touched suites re-ran green (22
pass). The advisory is closed; no blocker ever existed.
