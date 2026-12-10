# Issue #49 — external verification receipts

## 2026-11-24

EXTERNAL VERIFY — base: 42c8de138cfb48b41eb08a44c95de8b5a1be1bc3 · head: e1a5a81b3a4820e24c6ae98960cf2a0c9ab594a8
Blockers: 1 — src/debug-report.ts:1249 (the artifact README template line `- Local absolute paths and pi-side exception text.` under `## What is never collected`): the sentence is unqualified, but the new opt-in flags embed raw transcripts whose `message.errorMessage` carries absolute local paths and pi-side exception text — only the `cwd` header is hashed. Reproducer (independent probe, scratch only): a session file with `errorMessage: "stream failed at $HOME/secret-transport/src/index.ts"` + `renderDebugReport(report, sessionsDir, { includePrompts: true })` → the rendered `sessions/<file>.jsonl` contains the raw `$HOME/...` path while the same render's `README.md` claims local absolute paths are never collected (the change's own fixture `test/issue-49-debug-report.test.ts:162` supplies exactly such a session and its include-prompts test at :404 embeds it). Base-vs-head: at `42c8de1` the same template said `- Raw file paths or worktree names **outside transcripts** (...)` — the claim was scoped and accurate (base's `git show 42c8de1:src/debug-report.ts`); the head rewrite dropped the `outside transcripts` qualifier, turning a conditional redaction rule absolute, and criterion C19's unqualified wording ("No artifact file carries a local absolute path, a pi-side exception text...") is likewise contradicted in the opt-in case. Smallest action: re-add the qualifier ("outside the opt-in `sessions/` transcripts") at src/debug-report.ts:1249 and align C19's wording.
Advisories: 6 — (1) src/debug-report.ts:476 doc comment still states the unconditional #44 truth ("the raw text reaches the report solely as `errors.jsonl`'s 200-character fragment plus its MD5 hash"); post-#49 that holds only for gateway error bodies (transport/local text never reaches the report — the module header at :18-23 was updated, this sibling was not); prose comment, behavior correct; smallest action: qualify it "gateway-body messages only". (2) test/issue-35-nan-debug-command.test.ts:254 asserts `usage_window.json` is absent under the retired fixed dir `nan-debug-report/`, so after the S18 rename the check is vacuously true (its sibling assertion at :265 was updated to `debugReportDirName(NOW)`); primary claim `calls === 0` still holds; smallest action: point the path at `debugReportDirName(NOW)`. (3) Ledger annotations false vs measured base: SPEC.md Evidence O20 row "(was 11: +2 ordered cases)" and O22 parenthetical "(+2 ordered cases in the #35 command suite)" and decisions.md path-protection record "Two cases added..." — base `42c8de1` runs `test/issue-35-nan-debug-command.test.ts` at 13 pass / 52 expect with test titles identical to head (head 13/52), so no cases were added there and the +37 differential only adds up without the "+2"; also PE-011 says the #35 unit docs are untracked but `git ls-files` shows them tracked (since 6f94715); validators all re-run green, annotations only. (4) O22's `planning-obligations.md` validator cell is not runnable verbatim: bare `git archive | tar -x` copy with no node_modules gives `bun test` exit 1 (106 pass / 33 fail / 33 errors) here; its evidenced form (node_modules symlinked, as the Evidence row documents) reproduces 530 pass / 0 fail / 3009 expect / 41 files + typecheck exit 0 exactly as recorded; smallest action: add the symlink step to the validator cell. (5) S20 verbatim lists `usage_window.json` "(+ si procede)" in the default zip; head excludes it unless `--all` (D-49-05, README, CHANGELOG) — a recorded, privacy-conservative decision citing S17, whose "no público, solo privado a NaN" bucket reads "in the artifact, don't publish", so the S17↔S20 direction deserves one owner confirmation. (6) The `cwd`-hashing guarantee disappeared from README.md, README.es.md, the artifact README and the AGENTS.md rewrite (behavior intact: `scrubSessionTranscript` still hashes it and `test/issue-49-debug-report.test.ts:404` pins it), and the root README's absolute "credentials ... never collected" predates this change (base-present, given raw transcripts).
Sibling sweep: list — src/debug-report.ts:476 (comment keeps the pre-#49 unconditional fragment truth); test/issue-35-nan-debug-command.test.ts:254 (old fixed report path); unit-ledger mentions of a base that never existed ("was 11"/"+2 ordered cases", see advisory 3); CHANGELOG.md:254 "MD5-truncated to 12 chars" sits under `## [1.5.3] - 2026-11-11` (release-scoped history, not a current-truth surface, not counted); no surviving mention of `nan-debug-report.zip`, `inflight_key`, `MD5[12]` or a default-in-zip `sessions/` outside those.
Completeness: S1–S31 resolved (C1–C26 checks re-run green here; O1–O22 all `verified` with re-run validators except O22's abbreviated cell, see advisory 4; recorded dispositions: S16's `cache-anomaly.ts` ray clause = SPEC scope note + PE-013 — the 429 case is served by the tap; S20's usage_window sub-item = D-49-05; S31 is scoped to C12/C13, its `size_unit`/`over_documented_limit` columns are neither implemented nor claimed); open ids: none.
Spot check: `bun test test/issue-49-debug-report.test.ts` → 15 pass / 0 fail / 85 expect → match (also `bun test` → 567 pass / 0 fail / 3187 expect / 44 files, `bun run typecheck` → exit 0, `bun test test/issue-49-http-attempts.test.ts` → 13/0/49, `bun test test/issue-49-nan-debug-command.test.ts` → 9/0/35, the four adjusted #35/#44 suites → 44 pass / 226 expect, README heading diff + `rg` validators → exit 0, all matching the Evidence rows; base `42c8de1` scratch copy → 530 pass / 0 fail / 3009 expect / 41 files, typecheck exit 0)
Verdict: NEEDS-DECISION (src/debug-report.ts:1249 unqualified "never collected" redaction claim, contradicted by `--include-prompts`)

### Verification notes (auditable trail)

- Declared commands re-run on head: `bun test` → 567 pass / 0 fail / 3187 expect / 44
  files; `bun run typecheck` → exit 0; per-suite counts above; O19 docs validator
  (`rg -q "nan-http-attempts" … && rg -q "include-prompts" … && rg -q "1.6.2" …`)
  → exit 0; README `^#{2,4} ` diff → exit 0; badges and `package.json` both `1.6.2`.
- Base side proved in `mktemp -d` scratch (git archive `42c8de1`, node_modules
  symlinked): 530 pass / 0 fail / 3009 expect / 41 files + typecheck exit 0 —
  head delta = exactly the 37 tests of the three new files (13+15+9); every
  adjusted #35/#44 suite keeps its base test count (8/13/9/14), zero base test lost.
- ~60 independent probes derived from the S# wording (two scratch scripts, not the
  change's corpus): S18 naming (dir `nan-debug-report-2026-11-19T13:45:02`,
  zip `…13-45-02.zip`), S21 flag parsing/implications, S19/S7/S8/S9/S10/S13
  attempt-tap rows via a scripted fake provider api (429+200 retry: headers
  whitelist drops `set-cookie`, `attempt_n` 1→2, response row `attempts: 2`,
  `created` observed, `payload_bytes` > 0 with no body stored, process-scoped
  counter names), S11/S12/S23/S26 report joins (gateway body → structured fields +
  `~`-scrubbed server message, transport text → null message/hash), S25 (no clear
  topic in any artifact file), S27 (16-char labels), S20 (default file set, no
  `sessions/`; tool stripping), S29 (artifact README process-scoped warning),
  C26 (zip entry parsing: `usage_window.json` absent by default, present under
  `--all`), `scrubHome` boundary (`/home/agent2` untouched). First pass showed 5
  failures; 4 were probe artifacts (fake home ≠ real `$HOME`, `usage_window.json`
  matched as README content, mis-set error-class expectation, over-strict
  transcript-content check) — the surviving one is the blocker above.
- Mutation paths: no change-introduced command writes to the live tree in this
  run — all report/zip/sidecar writes from probes went to `mktemp -d` scratch
  (removed), the base copies live in `/tmp` (removed after the receipt), and the
  declared gates (`bun test`, `bun run typecheck`) were run against the live tree
  as verification commands only. Live `git status` clean before and after; nothing
  committed, pushed, branched, or edited outside this receipt.

---

## Blockers-only recheck — 2026-12-09 (§9)

The receipt's single blocker (src/debug-report.ts:1249 — unqualified "never
collected" redaction claim contradicted by `--include-prompts`) was already
fixed upstream: `src/debug-report.ts:1261` now reads "Local absolute paths and
pi-side exception text — outside the opt-in `sessions/` transcripts, raw by
request: their `cwd` header is still MD5-hashed." — the qualifier the receipt
asked for. Recheck evidence (this date, foreground):

- `bun test test/issue-49-debug-report.test.ts test/issue-49-http-attempts.test.ts test/issue-49-nan-debug-command.test.ts` → 41 pass / 0 fail / 186 expect
- `bun test test/issue-35-debug-report.test.ts test/issue-44-nan-debug-interval.test.ts` → 22 pass / 0 fail / 151 expect (related surface intact)

Verdict after recheck: the blocker is closed; the receipt's open state is
resolved. No new findings were produced by this recheck (§9: a new finding
would go to the owner, and none was needed).
