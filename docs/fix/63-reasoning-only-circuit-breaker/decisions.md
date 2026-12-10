# Decisions — issue #63

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue and the
records for every protected file this unit touches.

## Decision log

`justification | path | phase | date | owner | reason`

justification | test/issue-63-reasoning-only-circuit-breaker.test.ts | P1 | 2026-12-08 | execute-phase | new acceptance suite for issue #63 (RED corpus written before implementation; it carries the production reproducer as its first group)
justification | src/reasoning-only-stream-guard.ts | P2 | 2026-12-08 | execute-phase | the only file the issue scopes (S2/S3); the breaker, the bounded count and the two rewrites live there
justification | CHANGELOG.md | P3 | 2026-12-08 | execute-phase | the fix's entries ride in the existing `[1.8.3]` section (S9: this issue is part of 1.8.3; no new version header)
justification | README.md, README.es.md | P3 | 2026-12-08 | execute-phase | mirrors: the #21 features row and the reasoning-only note must describe the guard's new retryability contract (the badges stay `version-1.8.3-blue` — S9 forbids a version change)
justification | AGENTS.md | P3 | 2026-12-08 | execute-phase | the verified-facts #21 bullet is the repo's record of the guard's behaviour and must state the breaker

## Path protection records

`test/issue-63-reasoning-only-circuit-breaker.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-63-reasoning-only-circuit-breaker.test.ts | P1 | 2026-12-08 | execute-phase | The unit's acceptance suite: S6a (attempts 1–2 retryable), S6b (attempt N+1 non-retryable and actionable), S6c (both reset conditions), S7a (one counter for both entry points), S7c (non-retryability proven through pi-ai's own classifier), S7d (breaker transitions, wording selection, no interference with marker-less streams) and S8 (no unverifiable figures in the messages). Written before the implementation and failed on the unmodified tree for the breaker reason.
approval | test/issue-63-reasoning-only-circuit-breaker.test.ts | P1 | 2026-12-08 | human-owner | Owner instruction S1 ("Apply to this repository: issue #63") authorizes applying the issue, whose S3/S7d mandate a red-first sibling suite.
```

---

## D-63-01 — The threshold is an exported constant, not a configuration surface

S6a says "N configurable, default 2"; S6d says "no new configuration surface
(hard-coded N with a documented constant is fine for a first cut)". S6d is the
scope decision (A-01): `REASONING_ONLY_BREAKER_THRESHOLD = 2` is exported, so a
test can assert against it and a future release can turn it into a setting
without moving the behaviour's home. No env var, no `models.json` key, no pi
option.

## D-63-02 — The retryable branch keeps a pattern word; only the numbers go

S6b says "drop the \"timeout\" wording (or otherwise avoid
`RETRYABLE_PROVIDER_ERROR_PATTERN` matches)" **for the non-retryable branch**.
The retryable branch must stay retryable, so it keeps a word pi-ai's pattern
matches — "timed out" — deliberately and visibly, and C1 pins it through
`isRetryableAssistantError`. Dropping every pattern word from both branches would
have silently disabled the #21 retry behaviour.

S8's objection is to the numbers, not to the retryability: the marker carries
`reason` only (PE-007), so the "420 s / 45,000-reasoning-character" summary named
a limit the payload never reported. Both messages now describe the cut without
naming a limit.

## D-63-03 — The printed count is bounded so the wording cannot become retryable

pi-ai's pattern treats a bare `429|500|502|503|504|520|524|525` as retryable
(PE-002). A breaker message that prints the raw consecutive count collides with
that alternative the moment the count reaches one of those numbers — measured,
eight colliding counts of eleven candidates (PE-006). The consequence would be
exactly the bug this unit exists to fix: a latched breaker whose message is
retryable again.

Rejected: printing the raw count and hoping it never gets that high. A session
that keeps re-sending turns with the same failing context increments the count,
and the failure would be silent (a passing suite at counts 3–5, a burn at 500).

Chosen: print `min(consecutive, THRESHOLD + 1)` and phrase it "repeated at least
N times" — true at 3 and at 500, and by construction never a status code. C3
drives the breaker to all eight colliding counts and asserts non-retryability.

## D-63-04 — No sidecar for breaker rows

The issue asks for behaviour, not evidence capture (A-02). The repo's `.jsonl`
sidecars (`nan-http-attempts`, `nan-response-rays`, `nan-mid-convo-system`) exist
because an issue asked for them and named their shape; inventing a fourth here
would add an unrequested file surface and a per-stream write. The breaker's
observable output is the error message itself, which is what the operator acts on.

## D-63-05 (superseded by S9) — No version bump: this issue is part of 1.8.3

First pass: `AGENTS.md` §Version policy asks for a bump in every code-changing
PR, PATCH for fixes, aligned with the verified pi minor (1.8.x), and issue #63
carried no counter-instruction — so `package.json` went 1.8.3 → 1.8.4 with a
`[1.8.4]` CHANGELOG section and both README badges.

S9 overrides it: "no actualices la versión en el package.json este issue forma
parte de la versión 1.8.3". The premise checks out — `npm view
@gtrabanco/pi-nan-provider version` answers `1.8.2` on 2026-12-08, so 1.8.3 is
still unpublished and this fix rides in it. The 1.8.4 markers were reverted:
`package.json` stays 1.8.3, both badges stay `version-1.8.3-blue`, and the two
bullets moved into the existing `[1.8.3]` section (a `### Fixed` subsection
after `### Changed`, keep-a-changelog order, plus one `### Changed` bullet for
the message rewording). C10/O10 were rewritten to assert the no-bump contract
instead of the bump.

## D-63-06 — The outcome is recorded once per stream, at the terminal message

`result()` and the `"done"`/`"error"` iterator events all reach the same terminal
message, so a naive counter would increment three times per attempt and trip the
breaker on the second attempt. The per-stream decision is memoized, so the count
moves exactly once per stream.

The reset has to happen even when the rewrite does **not** apply: a marker-less
stream ends with `stop` or with a real `length`, and the rewrite returns early on
both. Recording before the `stopReason` check is what makes S6c's "first stream
without the marker" true — otherwise only successful marker-carrying streams
would ever move the counter.

---

## D-63-07 — Advisory triage from the external verify of 2026-12-08

The receipt (`external-verify.md`) shipped 2 blockers and 3 advisories. This is
the dated disposition of the advisories (S1: "triage and fix those that deserve
to fix"):

- **Advisory 2 (guard header stated the rewrite unconditioned) — FIXED.** The
  header sentence now conditions the retryable rewrite on
  `REASONING_ONLY_BREAKER_THRESHOLD`; the comment group in the unit's suite pins
  it (`classifies as retryable.` must be gone, `classifies as retryable for the
  first` must be present).
- **Advisory 1 (a model id containing a bare retryable status-code token, e.g.
  `qwen-500`, would make the breaker message retryable again) — wontfix,
  2026-12-08.** Out-of-domain: no current NaN chat id contains
  `429|500|502|503|504|520|524|525` as a bare token, so no realistic input
  fires it; sanitizing or omitting the id would distort the S6b wording, which
  must name the model. Re-open if NaN ever ships such an id (D-63-03 already
  bounds the printed count — the id is the only unbounded interpolation left).
- **Advisory 3 (`test/issue-35-debug-report.test.ts:126` still carries the old
  "420 s / 45,000-reasoning-character" message text) — wontfix, 2026-12-08.**
  The fixture simulates a pre-fix session transcript (that is what those
  sessions really contain) and still classifies as `transport`; rewriting it
  would erase historical coverage and change an existing expectation nobody
  asked to change.
