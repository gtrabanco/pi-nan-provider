# Decisions — issue #73 (configurable reasoning-only breaker threshold + provider scope)

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes.

## Decision log

`justification | path | phase | date | owner | reason`

justification | test/issue-73-configurable-reasoning-breaker.test.ts | P1 | 2026-12-17 | execute-phase | new acceptance suite authored RED-first: config resolution (default/env/invalid/0/persisted), configurable guard threshold, disable path, provider scope, provider-build wiring and export-surface pins
justification | src/nan-state.ts | P2 | 2026-12-17 | execute-phase | persisted `reasoningBreakerThreshold` entry and env/persisted/default resolution live here per issue #73 S3c-1
justification | src/reasoning-only-stream-guard.ts | P2 | 2026-12-17 | execute-phase | guard factory takes the resolved threshold and bounds the rewrite by the serving provider per S3c-2/S4a
justification | src/provider-factory.ts | P2 | 2026-12-17 | execute-phase | resolves the threshold once per provider build and wires it plus `config.id` into both api entries per S3c-2/S4b
justification | README.md, README.es.md, AGENTS.md | P3 | 2026-12-17 | execute-phase | document the env var, persisted key, disable value, precedence and provider scope; keep the README mirrors and the repo's verified-facts bullet current
justification | .changesets/ | P3 | 2026-12-17 | execute-phase | PATCH changeset fragment for the released behaviour change (S3c-6)

## Path protection records

`test/issue-73-configurable-reasoning-breaker.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-73-configurable-reasoning-breaker.test.ts | P1 | 2026-12-17 | execute-phase | Acceptance suite for issue #73: default/env/invalid/0/persisted threshold resolution, configurable guard threshold and disable path, provider-scope invariant, provider-build resolution and export-surface pin. Written before implementation and failing on the unmodified tree for the requested reasons.
approval | test/issue-73-configurable-reasoning-breaker.test.ts | P1 | 2026-12-17 | human-owner | Owner instruction S1 ("Apply to this repository: issue #73") authorizes applying the issue addendum and correction, whose S3c-5 requires a RED corpus first.
```

---

## D-73-01 — Persisted key is `reasoningBreakerThreshold` in `nan-provider.json`

S3a names the file and precedence, not the JSON key. `mediaMcp` is the existing
boolean toggle in `NanProviderState`; `reasoningBreakerThreshold` is its numeric
sibling. `0` disables, a non-negative integer ≥ 1 sets the trip point, and any
other persisted value is treated as absent (default 2). This avoids inventing a
string-mode toggle where a number carries both the threshold and the disable
state.

## D-73-02 — Invalid explicit env falls back to 2, not to persisted

S3a says "integer ≥ 1, invalid → default 2" for the env var; S3c-1 says
precedence env > persisted > default. An explicitly set but malformed env var is
an invalid override: falling through to a persisted value would make the
documented "invalid → default 2" false for any host that also persisted a value.
Blank/absent env is not explicit, so it falls through to persisted then default.

## D-73-03 — `0`/`off` disables the breaker, not the rewrite

The #21 marker guard still rewrites a reasoning-only cut to a retryable error
(the guard's original job); disabling the #63 breaker only removes the
non-retryable transition. The consecutive count still advances and resets per
model so the internal state stays consistent, and the retryable message prints
the attempt number without an `of 0` denominator.

## D-73-04 — Provider scope uses `config.id`, with the terminal message as a fallback

The wrapper chain is structurally confined to models created by
`createNanCompatibleProvider`, but S4b asks for a pinned invariant. Both api
entries receive `providerId: config.id`; the guard skips the rewrite and the
breaker entirely when an explicit `model.provider` differs from that id, and at
rewrite time also skips when the terminal `message.provider` differs. Synthetic
legacy unit fixtures that omit `model.provider` keep working (their terminal
message carries `provider: "nan"`), while a foreign provider's model always
carries its own provider id.

## D-73-06 — Style matched manually; no repo-wide formatter commit

`bun fmt` on this clone rewrites 243 baseline files (the repo is not formatted
with the installed Bun formatter), and the pre-push gate runs only catalog
regeneration, tests and typecheck. Running it would bury a ~200-line behavior
change under thousands of unrelated formatting edits. The touched files keep the
repo's existing tab/line-width style by hand; `C9`/`O10` were amended before any
verification ran.

## D-73-07 — Keep the `docs/fix` unit shape; the canary validator wants `docs/features`

`unit-doc validate` on this unit refused with missing `Objective`/`Why`/`User outcome`/`Impact`/... sections because the resolved canary targets the newer
`docs/features/<slug>` template. Every `docs/fix` unit in this repo has the same
shape (issue #103 recorded the same refusal, D-103-12), so the ledgers keep the
repo's established shapes instead of creating a second documentation tree.

## D-73-05 — The printed breaker bound is collision-safe for every threshold

Issue #63's O3 invariant must survive a configurable threshold: a threshold of
499 would print `500`, which pi-ai's retryable status-code pattern matches. The
printed "at least N times" bound starts at `threshold + 1` and steps down until
it is not in `{429, 500, 502, 503, 504, 520, 524, 525}`. The value stays a
truthful lower bound (the actual consecutive count is at least `threshold + 1`
≥ printed bound), and the default threshold 2 still prints `3`.
