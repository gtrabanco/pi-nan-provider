# Issue #55 — external verify receipt

## 2026-11-28

EXTERNAL VERIFY — base: 07e8382 (PR #55 head, `chore/pi-sdk-1.7.0`) · head: 134a2a8
Commits under review: `227cbfe` (fix + pins), `134a2a8` (docs/release).

Blockers: 0 in the shipped code. 1 disclosed process blocker against the order
in force: **the §5 ledgers for this change were cut after the code existed**, so
this unit is not a §5 pre-execution plan. The unit doc and ledgers were authored
at `07e8382`+ and every row says so (D-55-01); they are a verification ledger,
not a plan that existed before the work. The order's §4 ("never run this repo's
own machinery on its own surgery") and §5 ("freeze the ledgers before the first
line of code") could not both be honoured for a change whose code was already
committed, so the owner's answer — "Check if all stuff is implemented, if none,
do it but idempotency" — was applied literally: verify every claim, repair only
what is missing, and record the ledgers honestly as retrospective.
Expected owner verdict on that point; nothing else is open.

Advisories: 5 — (1) `src/images.ts:196` — `validateNanImageSize` rejects a
non-string only by accident (`.trim()` on a non-string throws a `TypeError`
rather than the rule message); `resolveNanImageSize` gates on `typeof === "string"`
before calling it, so no path reaches it today — latent only, smallest action:
`String(value)` coercion or a guard. (2) `src/images.ts:232` —
`resolveNanImageSize` treats a whitespace-only `size` as absent and falls through
to `aspectRatio`; codemode already trims and rejects empty strings
(`execute.js:227-231`), so this is unreachable from the supported caller and is
the right defensive default — recorded, no action. (3) `NAN_ASPECT_RATIO_SIZES`
covers 7 ratios, so pi's documented `aspectRatio: "4:1"`-style values fail
locally with the supported list instead of being approximated — a deliberate
scope choice (D-54-04 upstream), but a user asking for `2:1` gets an error rather
than the nearest canvas; a future MINOR could add the 2:1 / 1:2 canvases
(`1536x768`, `768x1536`, both inside the envelope), which needs an owner call
because NaN documents no ratio list at all. (4) `test/pi-ai-1-7-0-contract.test.ts`
pins "no budget field when `maxTokens` is absent", while the README's earlier
sentence ("pi-ai clamps the outgoing budget to the room left") describes the agent
loop, not the provider call under test — the AGENTS bullet now records where the
clamp actually lives (`buildBaseOptions`, Anthropic/Bedrock); the README sentence
is still true for a real session and was left alone rather than rewritten under an
idempotency order. (5) `docs/` is gitignored, so this unit's ledgers, the
`docs/LOGS.md` entry and the #54 decisions file ship only on disk — the same
state as #47/#49; history cannot show them.

Sibling sweep: clean — no surviving claim that `size` sides must be multiples of
1024 (README EN/ES, CHANGELOG 1.7.1, AGENTS.md all say grid), no stale "1.7.0"
badge (both READMEs 1.7.1, `package.json` 1.7.1, CHANGELOG 1.7.1 on top of 1.7.0),
no code path left reading `metadata.size` differently than before, and no test
asserting the retired `1024x3072` sample.

Completeness: S1 and S2 resolved (C1–C8 all satisfied on head; O1–O8 all
`verified` with validators re-run in the foreground, receipts in the unit's
`## Evidence`). S3 is the `cache-anomaly.ts` supporting quote for O6.

Spot check: `bun test` → 613 pass / 0 fail / 3352 expect / 46 files → match;
`bun run typecheck` → exit 0 → match; `bun test test/nan-images.test.ts` →
36 pass / 0 fail / 107 expect; `bun test test/pi-ai-1-7-0-contract.test.ts` →
7 pass / 0 fail / 30 expect; `bun test test/issue-35-cache-anomaly-capture.test.ts`
→ 16 pass / 0 fail / 38 expect; baseline `07e8382` worktree (node_modules
symlinked) → 606 pass / 0 fail / 3323 expect / 46 files, delta = exactly the 7
added cases; `git diff --name-only 07e8382 -- src/` → `src/images.ts` alone;
ratio differential over 14 values against a `07e8382` worktree → `diffs: 0`.

Verdict: VERIFIED (code) — with the one disclosed process blocker above for the
owner to rule on.

### Verification notes (auditable trail)

- Probes were independent of the change's own corpus: NaN's `openapi.json` `size`
  description was fetched and diffed against the code's wording; the ratio table
  was exercised directly over 14 values on both trees; the image request bodies
  were captured through an injected `fetch` on both trees (`size`/`aspectRatio`
  dropped before, carried now, `metadata.size` unchanged, `2K` now fails before
  any request); the attribution gate was evaluated over the 4 settings shapes ×
  3 env shapes on both trees; `cf-ray` handling was read from the wrapper and
  pinned with an empty-header attempt.
- Mutation paths: every scratch tree lived in `mktemp -d` and was removed; both
  `git worktree` copies were removed and `git worktree prune` run; three scratch
  directories left by earlier sessions (`/tmp/journal-idempotent-*`) were removed
  after confirming they held only `docs/LOGS.md` fixtures and were not created by
  this session. No command ran against the live repository except the declared
  gates and the commits.

## 2026-11-28 (second full verdict — no corrections since the first receipt)

EXTERNAL VERIFY — base: f7f5523 (`origin/main`) · head: 134a2a8
Scope: the full PR (`chore/pi-sdk-1.7.0`, 5 realign commits + the review unit's
2 correction commits) against `origin/main`, not the `07e8382`-relative delta
the first receipt used. Head is the sha the first receipt examined, so no
corrections landed since: full verdict, once.

Blockers: 0.

Advisories: 5, carried unchanged from the 2026-11-28 receipt above (1) the
latent non-string `validateNanImageSize` entry path, unreachable from the
supported caller — re-probed independently: pi 1.7 codemode rejects a
non-string `size`/`aspectRatio` before the provider
(`execute.js:228` value-type check), and `resolveNanImageSize` gates on
`typeof === "string"`, so `size: 2048` degrades to `undefined` silently but
cannot reach the code from any supported surface; (2) whitespace-only values
degrade to the next precedence tier (verified: `"   "` → aspectRatio);
(3) unsupported ratios (`2:1`, `21/9`) error with the supported list instead of
approximating — deliberate scope, candidate for a future MINOR;
(4) README clamp sentence describes the agent loop, not the bare provider call;
(5) `docs/` is gitignored, so ledgers ship only on disk.

Sibling sweep: clean — no stale `1024x3072` outside the CHANGELOG's historical
statement of the bug; no "multiple of 1024" claim outside those historical
statements (CHANGELOG 1.7.1, AGENTS.md grid note); no stale badge/heading
(README EN/ES both `1.7.1`, `package.json` 1.7.1, CHANGELOG `[1.7.1]` over
`[1.7.0]`); both `Attribution header` / `Native image models` Features rows
rewritten in the same terms in both languages; the only `enableInstallTelemetry`
sentence left claiming pi 1.7 still has telemetry is CHANGELOG:564 inside the
historical `[1.6.0]` entry, accurate at its release date.
Received/removed-sentence qualifier check (AGENTS.md, README EN/ES,
comment blocks): every removed sentence's replacement preserves the
quantifiers — the telemetry gate went from conditional-on-a-1.6-setting to
conditional-on-env-with-1.6-fallback (same switch, correct host scoping); the
#49 sentence "onResponse fires only after that loop" was replaced by the 1.7
truth (fires per attempt, error responses included) with the tap-still-needed
reason intact; the image-`size` sentence moved from `metadata.size`-only to the
three-tier precedence including the old path as the lowest tier — no lost
qualifier on a binding rule; prose-only verdicts at most.

Completeness: S1, S2 and S3 resolved — C1–C8 / O1–O8 all re-run green here
(see below); all 8 obligations are `verified` in the unit's ledger; the first
receipt's single disclosed process item (ledgers cut after the code, owner
verdict pending) is resolved by D-55-01 + the owner's recorded answer and
PE-003 (prose-only workflow confirmed): the ledgers are honestly stamped
retrospective, nothing presents itself as pre-execution.

Independent probes: `1024x1008` → accepted verbatim (grid, the S2 example);
`768x772` off-grid → names the grid; `240x256`/`1552x256`/`0x256` → name the
range; `256x768` (exactly 1:3) → accepted at the inclusive boundary;
`256x800`, `1536x384` → name the ratio; `1K`/`2K` (pi's own examples) → fail
locally with the envelope rule; `auto` (and whitespace) → accepted;
`32:18` → `1536x864`, `21/9`/`2:1`/`0:1` → throw with the supported list;
precedence size > aspectRatio > metadata.size held both on the resolver and on
captured request bodies through an injected `fetch` (5 requests, `size` shown
in the body exactly as documented, absent key when nothing given — NaN defaults
`1024x1024` per its own docs); a 6th case (`size: "2K"`) made no request: 5
requests recorded. Attribution gate matrix re-run over the 3 settings shapes ×
4 env shapes (opt-out 1/yes/false-empty, legacy 1.6 false → off, pi-1.7
settings object sans telemetry key → on).

Spot check: `bun test` → 613 pass / 0 fail / 3352 expect / 46 files → match
with the first receipt's reported output; `bun run typecheck` → exit 0 →
match; whole-PR `git diff origin/main..HEAD --numstat -- test/` → additions
only (44, 94, 283 adding files; `193/1` the single substitution in
`test/nan-images.test.ts`), zero deletions anywhere in the tree (`
--diff-filter=D` → empty).

Mutation-path disclosure: `src/images.ts` now makes real image requests; my
probe ran it only with an injected `fetchImpl` in a `/tmp/mktemp`-equivalent
scratch file — no live gateway call, no probe request spent. No mutating
command from the change was executed. All scratch probes removed after the run.

Verdict: VERIFIED
