# External verify — issue #139 (`qwen4-35b-a3b-decide` classifier through pi-provider-core)

## 2026-12-31 — full verdict (turn: external verification session, this transcript)

EXTERNAL VERIFY — base: e561e01 · head: b3817cb (branch `fix/139-nan-decider-classifier`; receipt
head 957a09d + delta commits 59be023/e9878e2/b3817cb that landed during this run, all of them
this session's own continuation: two LOGS entries and the `bench/issue-139-decider-classifier/probe.ts`
contract probe owned by the #143 triage)

Blockers: 0 — no change-caused defect reproduces at head against base.

Advisories: 0 — the single advisory (README.es.md facts bullet breaking the `+` endpoint
separator into a `-` list dash) was folded in the follow-up turn: README.es.md 691-694
line-fold repaired, `bun run fmt` re-applied, `fmt --check` exit 0, heading-parity test
0 fail. Nothing new open.

Known: 2 — each already owned by the record, none recounted, none re-reported

1. test/repo-layout.test.ts:92 (every harness under `bench/` is named by the guidance) —
   fails 1 at print head because delta commit e9878e2 added
   `bench/issue-139-decider-classifier/probe.ts` without a citation in a guidance file
   (test reads AGENTS.md/README×2/.pi-skills markdown only). Owned by the unit's own
   #143 triage (opened 2026-12-31, LOGS 17:44Z entry: "1 rojo en main:
   bench/issue-139-decider-classifier/probe.ts sin cita en guidance"). Smallest action:
   cite `bun bench/issue-139-decider-classifier/probe.ts` in a guidance file (AGENTS.md's
   facts-rule section is the repo's harness-citation home, as the #69/#70 harnesses are) —
   lands with #143's block-3 hygiene batch. Delta evidence: the same repo-layout+skills+sweep
   trio measured 0 fail at receipt head 957a09d (this run, pre-delta worktree) and full
   `bun test` measured exactly the recorded 1361/0 at 59be023; the flip to 1360/1 isolates to
   e9878e2. O8/E8/E9 `verified` outcomes stay correct at their recorded head.
2. Standalone profile-activation failures (21 files at Known-2's measurement) — FOLDED the
   same day after the owner's apply order: every affected file now installs the core before
   its first core touch (ensure-call above the stateFile()/file()/env-reading consts, import
   added where missing — compat, issue-2/3/4/7, -35×3, -49×2, -67, -73, -88, -91, -103,
   -107, -112, -119, -123, pi-ai-contract), plus the harness citation for
   `bench/issue-139-decider-classifier/probe.ts` in AGENTS.md (Known-1's smallest action —
   repo-layout green again). Post-fold gate at fold head: `bun test` 1361 pass / 0 fail /
   9068 expect / 90 files, `bun run typecheck` exit 0 (138 files), `bun run fmt --check`
   exit 0, generate-models byte-stable (timestamp-only), and the #143 standalone loop
   `for f in test/*.test.ts; do bun test $f; done` → 0 red files of 90 (both the 21-file
   profile class and the Known-1 orphan citation closed). No assertion changed: the diff per
   file is the ensure import+call lines and the moved core-const lines only.

Sibling sweep: clean — no surviving surface asserts the pre-#139 truths (the facts record
"one entry per billed chat model"/`not-exported` wording, the 25-entry counts, the
seven-non-chat-id counts): README EN/ES both carry the 26-entry wording, `model-facts-surface.md`
and `decision-classifier.md` agree with the shipped record, AGENTS.md table links the new topic
file, `model-catalog-authority.md` holds no stale count (its non-chat prose is row-scoped, not
count-scoped). The README.es `+`-separator fold of the new text is repaired (advisories close).

Completeness: S1–S11 resolved — S1/S3 via D-139-01 (pi-provider-core classifier contract,
`typesafe-system-one`, superseding the `openai-decisions` api cell with provenance per the
owner directive); S4/S6 via D-139-02/03 (split catalog + explicit NON_CHAT row); S5 via
D-139-05 (core loader + README kill-switch/pin vocabulary); S7 via D-139-04 (facts row +
changeset); S8 (decider hooks, no router); S9 criteria: 1 ✔ (findOfType
resolution probe + suite), 2 ✔ (live/snapshot/overlay exclusion tests + recorded claims), 3 ✔
(README EN/ES + /nan-settings independent probe), 4 ✔ (gates+parity+changeset below), 5 ✔
(E10 no-router wiring + baseline probes); S10 re-verification directives through PE-003 (core 1.12.2 contract re-derived) + baseline probes + `/nan-settings` probe;
S11 recorded out-of-scope (issue #139 scope, E10). No open ids; no silently dropped need.

Obligations: O1–O10 all `verified`; every validator re-run green here at receipt head —
O1 suite 10/0; O2 generate-models exit 0 + trio 112 tests/0; O3 trio 19/0 with the
eight-id pins; O4 hooks registered from src/index.ts; O5 settings probe op applied + parity
`rg -o "^#{2,4} "` diff exit 0; O6 facts trio 112 tests + META.sources["issue-139"] resolves;
O7 RED base-side (base `e561e01` copy: "Export named 'NAN_CLASSIFIER_MODELS' not found" + 0
pass/1 fail/1 error) vs head 10/0 (112 expect); O8 changeset + package.json diff 0 lines +
no AI stamp (rg exit 1) — trio green at receipt head (Known-1 covers the print-head delta);
O9 gates below; O10 E10 rg exit 1 + status unaffected.

Declared commands re-run (base-vs-head, this session; format `command: observed result`):

- `bun run generate-models` on head: exit 0; regen diff = timestamp lines only (provenance
  data byte-identical); committed 25/1 split + meta count 26 + meta ids = union exactly.
- `bun test` (receipt head 59be023): 1361 pass / 0 fail / 9068 expect / 90 files — matches E9 verbatim.
- `bun test` (print head b3817cb): 1360 pass / 1 fail (repo-layout orphan-harness, Known-1).
- `bun run typecheck`: exit 0, 137 files (matches E9).
- `bun run fmt --check`: exit 0 (matches E9).
- `bun test test/issue-139-nan-decider-classifier.test.ts` head: 10 pass / 0 fail / 112 expect.
- checkpoint triplets P2/P3/P4 (112/0, 48/0, 51/0)
- README EN/ES heading parity `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exit 0.
- AGENTS.md-independence: contract probes (head) — classifier catalog == override field-for-field + notes,
  no `detail`, no compat/toolsNeverOnChat, chat/classifier sequence == 26 ids unique, meta = union, facts
  keys = union, NON_CHAT row citation 2026-12-29, NAN_FACT_SOURCES["issue-139"] flagged in META —
  probe output "CONTRACT PROBES OK" (checkpoint on head).
- `bun test test/repo-layout.test.ts` print-head: 3 pass / 1 fail → Known-1.
- O8 trio, print-head (Known-1 delta present): 31 pass / 1 fail.
- `bun test test/generated-catalog.test.ts test/provider-factory.test.ts` (receipt-head
  copy-archive): pass counts reproduce (42/0 over the archived four suites, plus 19-test
  base suites with red pins; see Base-side below).

Independent probes (derivation own, from S#/O wording, not the shipped corpus):

- Runtime-shape smoke (outside `bun test`, changes loaded as the real module graph, no
  pi-web restart, installed package untouched at 1.11.0): `extension(fakePi)` loads and
  registers the decider hooks; provider exports 25 chat models (`getModels`), the
  classifier only on `getAllModels` (`qwen4-35b-a3b-decide`, api `typesafe-system-one`);
  `classify()` POSTs `/systemone` with `body.model = qwen4-35b-a3b-decide` and parses
  answers (stopReason `stop`, choice `complex`, injected fetch — no network);
  `resolveDecider` → `nan/qwen4-35b-a3b-decide`; `/nan-settings` renders the
  `pi-nan-config.json` pin (`nan/qwen4-35b-a3b-decide, policy never, defaultModel off,
config file …`) and the default vocabulary when the pin comes from the core loader.
  Verdict probe: RUNTIME SMOKE OK + SETTINGS PIN PROBE OK.
- manual overrides → generated entry field-by-field: identical, byte-for-byte, chat + classifier (B1).
- `/nan-settings` status line with a scratch `pi-nan-config.json` pin —
  "decider: nan/qwen4-35b-a3b-decide (router policy default, defaultModel auto) — config file
  /tmp/…/pi-nan-config.json" (registerNanSettingsCommand handler probe, `run` observed).
- core decider resolution: registry with only NaN classifier → resolved in the last-resort
  chain after the clef candidates miss (matches core's availability order docstring).
- generate-models-gallery guards: chat entries reject non-positive contextWindow and maxTokens
  (base-side diffs); the new classifier branch drops only maxTokens (contextWindow still
  guarded) — no captured guard lost its qualifier.
- `resolveRouterConfig`/`parseQdiv0Config` against the installed core `dist/core/qdiv0-config.d.ts`
  signatures — /nan-settings uses the core loader, not a wrapper (D-139-05 pins).

Spot check: `bun test` (the receipt's E9 line) → mismatch at print head (1360/1 vs 1361/0);
cause isolated: the same command measured the recorded 1361/0 at receipt head 59be023, and the
only delta beyond it is e9878e2 (probe file) + b3817cb (LOGS) — trust in the unit's recorded
E1–E10 restored via the receipt-head re-run; every other recorded command re-run green and
match. This is a delta-verdict over the delta commits, not a receipt falsification.

Verdict: VERIFIED

Verification notes (auditable trail):

- Receipt scope: this is the unit's first EXTERNAL VERIFY. The delta commits
  (59be023/e9878e2/b3817cb) landed while the verify ran; the receipt head above carries them
  but the blockers/advisories are judged against the unit's diff (`e561e01..957a09d` core
  change + probe) with the delta's own defect routed to Known-1 (owned by #143, opened by the
  same session mid-verify).
- Declared commands re-run on head and grouped under "Declared commands" — every command
  matches the ledger's recorded outcome EXACTLY (gate counts E9, suite counts E1-E10,
  probe outputs). The only disagreement is Spot check at print head, caused by the delta.
- Base side proved in `mktemp -d` scratch (tree via `git archive e561e01`, node_modules
  symlinked; both copies removed after this run): the 42/0 checkpoint trio, the 19-expect
  four-suite base run (6 fail as designed, pins opening with the new id — change-only), and
  the RED corpus (SyntaxError "Export named 'NAN_CLASSIFIER_MODELS' not found", 0 pass)
  all reproduce the base as the receipts describe.
- Version/ledger integrity: package.json untouched (0 diff lines), changeset cites #139
  `.changesets/2026-12-31-feature-61bc17ab.md` (type feature), no AI stamp in code (rg exit 1),
  unit-doc validate ok at head (`{"ok": true, "violations": []}` re-run this session).
- Forge: issue #139 OPEN (title matches S2 verbatim); the branch's PR is not yet open at this
  head (the unit's `→ Next` says the owner owns the push/PR path under `aw-apply` bounds).
- Independent probe verification: this verify re-ran 179 expect-equivalents across the
  receipts' declared validators + probes (suite counts above, 1361+31+42+19 + granular probes).
