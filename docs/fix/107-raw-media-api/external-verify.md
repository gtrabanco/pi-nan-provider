# EXTERNAL VERIFY — issue #107 (PR #108, programmatic media API)

Recorded 2026-12-12 by an external verification session (read-only protocol:
no commit, no push, no branch, no forge mutation; live tree untouched
throughout — `git status` clean before and after; all scratch trees under
`mktemp -d`, removed after use; no live probe, no quota spent). Governance
authority for this session: `AGENTS.md` §Reviewing changes / External
verification — this repository is the portable, ceremony-free review surface;
the routing targets named by the owner skill live only in the owner repo.

Verdict scope: full (no prior `EXTERNAL VERIFY` block existed for this unit).
Base `c601c4d` = `origin/main` (the unit's frozen baseline); head `c30f57d`
(local branch head, tree clean). PR #108 is OPEN and MERGEABLE with base
`main`; its remote head `96c3cd1` carries one additional log-only commit
(append to `docs/LOGS.md` only) beyond the reviewed head.

```
EXTERNAL VERIFY — base: c601c4d · head: c30f57d
Blockers: 0
Advisories: 3
  1. docs/fix/107-raw-media-api/SPEC.md (## Evidence) — the repo's own
     `verify` document verifier at the resolved pin
     (@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1) refuses this unit
     doc on `evidence-columns` (expects AC/What was run/Exit/Output/Verified-by).
     Pre-existing repo-wide drift: all 30+ unit docs in docs/fix/ fail the same
     check identically, so not change-caused; the validator the unit actually
     declares (`unit-doc validate`) re-runs green here. Advisory: the SPEC's
     Evidence table shape follows the repo's own convention, not the checker's.
  2. docs/fix/107-raw-media-api/SPEC.md (## Progress log, ## Next) — the
     pre-rebase commit shas (`4c10245`, `9e01a21`) no longer resolve on the
     branch; the rebase onto `c601c4d` is documented only in docs/LOGS.md
     (which carries the real range `b9481d31…c30f57d7`). Prose anchors moved,
     content correct. Advisory.
  3. PR head drift — the remote branch head (`96c3cd1`) is one log-only commit
     beyond the reviewed `c30f57d` (docs/LOGS.md append only, no code). The
     verdict's checks were run at `c30f57d`; the delta to the merge head is
     log-only and outside the gate by the repo's own pre-push policy. Advisory.
Known: 2 — each already owned by the unit's own record, counted once:
  1. src/nan-tools.ts (nanEmbed summary) — the base64 embed summary reports a
     string length as "dimensions" → owned by docs/fix/107-raw-media-api/SPEC.md
     "Known pre-existing issues" (recorded before this verdict, deliberately
     preserved by S3–S6's no-behaviour-change pin; pinned by the suite's
     embed-tool literal).
  2. The published /embeddings response schema types `embedding` as an array
     only while the request schema documents `base64` → owned by SPEC
     PE-006 / D-107-02 (upstream documentation gap; no live probe run —
     a pass-through does not justify quota).
Sibling sweep: clean — every surviving `nan_embed`/`nan_rerank`/`nanEmbed`/
`nanRerank` mention (README.md/README.es.md tool tables, src/nan-tool-defs.ts,
src/commands.ts, AGENTS.md #85 bullet, CHANGELOG historical rows) describes
the tool surface, which still behaves exactly as documented; no surface
asserts the old implementation shape (tools owning the POST) as current
truth — AGENTS.md:806-826 and CHANGELOG 1.10.1 state the new delegation.
Completeness: S1–S10 all resolved (S1–S8 to green code + tests re-run here,
S9 to the 1.10.1 bump with npm's newest published = 1.10.0, S10 to the
recorded Non-goals disposition); Obligations O1–O12 all `verified` with
validators re-run green in this session, including O1's RED corpus reproduced
in a mktemp scratch (base tree c601c4d + HEAD corpus → 0 pass / 1 fail /
1 error, `SyntaxError: Export named 'nanEmbedRaw' not found` — exactly the
recorded figures).
Spot check: `bun test test/issue-107-raw-media-api.test.ts` → match (18 pass /
0 fail / 51 expect calls, 698 ms — every recorded group green).
Verdict: VERIFIED
```

Full gates re-run at the head, matching the receipt exactly:

- `bun test` → **1038 pass / 0 fail / 6497 expect / 73 files** in 3.49 s at
  host load 3.31 (recorded: 1038 / 0 / 6497 / 73, 3.59 s at load 2.84).
- `bun run typecheck` → exit 0.
- Both prior media suites green and byte-untouched:
  `test/issue-85-native-media-tools.test.ts` + `test/issue-88-…` → 66 pass /
  0 fail; `git diff --name-only c601c4d HEAD` lists neither.
- C8's validators re-run: README EN/ES heading parity diff exit 0;
  `nanEmbedRaw` counts 4/4 across both READMEs; badges at 1.10.1 matching
  `package.json`; CHANGELOG carries `## [1.10.1] - 2026-12-12`;
  `rg -c "issue #107" AGENTS.md` → 1; `rg -c "issue-107-raw-media-api"
  test/decisions.md` → 1.
- §6 differential reproduced independently: a fresh 8-case probe over every
  behaviour the unit declares untouched (embed summary float + base64 quirk,
  both request bodies, Bearer header, rerank lines, `No results`, the no-key
  message, the capped 401) run against a `git archive c601c4d` scratch tree
  and against the head printed **byte-identical** JSON (0 lines differ).

Independent probes beyond the shipped suite (own derive-from-wording cases,
all green against the head; scratch removed after):

- S5's `encoding_format = "float"` default made explicit: the wire carries
  `encoding_format: "float"` (omission and explicit float stay
  distinguishable, per D-107-06), and `usage.total_tokens` surfaces beside
  `prompt_tokens` (the schema's `Usage`).
- S5's "single string or array": a single string reaches the wire as a
  string, never coerced to an array.
- S6's row shape: `results` rows are the gateway's rows verbatim (index,
  relevance_score, echoed document, `meta.billed_units.total_tokens`), with
  nothing added and duplicate documents forwarded in order, not deduped.

State note: the ledger-closing `unit-doc provenance` op writes a provenance
block into the SPEC; it was run, inspected, and reverted (`git checkout --`)
so the reviewed tree stayed byte-identical throughout.
