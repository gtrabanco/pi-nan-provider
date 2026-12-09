# Decisions — issue #69

Decision log for this unit. The frozen decisions live in `SPEC.md`; this file
records the ones taken while applying the issue.

No protected path (`**/*.test.*`) changes in this unit — the outcome is a
`wontfix` that ships no code — so there are no path-protection records to keep.

## Decision log

`justification | path | phase | date | owner | reason`

justification | AGENTS.md | P4 | 2026-12-09 | execute-phase | states the measured cost of the sanitizer and the rejected fused attempt where the repo documents internals (D-69-05)
justification | docs/LOGS.md | P4 | 2026-12-09 | execute-phase | session entry for this unit (D-69-05)

---

## D-69-01 — the lookahead reads the source list, and that is provably equivalent

The shipped `reconcileToolCalls` gathers a result's `tool_call_id` from the
*sanitized* array (`src/openai-compat-sanitizer.ts:305-312`). `sanitizeMessage`
returns every non-`assistant` message **unchanged, same object**
(`:198`, `if (message.role !== "assistant") return message;`), so a `tool`
message's `role` and `tool_call_id` are identical on both sides of the map. The
candidate therefore reads them from the incoming list, which is the only list it
has while it is sanitizing.

Rejected: keeping the sanitized array around and running the lookahead on it.
That is the second walk in disguise — the map would still allocate a full
sanitized list before the reconcile pass touched it.

## D-69-02 — the candidate keeps the binding window positional

`announced` (the ids the last assistant message announced) and `cursor` (how many
results have answered them) reset on every message that is neither an assistant
announcing calls nor a result answering them — the same three reset sites the
shipped loop has, now collapsed into one branch. A result is dropped only when its
`tool_call_id` is empty **and** no announced call is left to bind it to; that is
the only schema-valid outcome and it is unchanged.

## D-69-03 — the candidate adds no export, no option, no configuration

`SanitizerOptions`, `sanitizeOpenAICompatPayload`,
`wrapApiForStrictSanitization` and every repair rule are identical in both
versions. The candidate folds the private `reconcileToolCalls` into the loop and
keeps `repairToolCall` as a named helper, because the repair rules are the part S7
says must stay legible.

## D-69-04 — no version bump, and none is due

S9 asks for a PATCH bump for a code change. This unit ships **no code**, so
nothing is released: `package.json` stays `1.8.3` (already ahead of npm's `1.8.2`)
and `CHANGELOG.md` does not move, because a rejected proposal is not a release
record. Had the change shipped, the same no-bump reasoning as `D-68-03` would have
applied — the in-flight `[1.8.3]` section already satisfies the publish gate,
which compares `package.json` against `npm view`.

Flagged for the verifier: this is the one place where the applied work reads
differently from S9's literal words. It costs one edit to flip
(`package.json` + both README badges + a `[1.8.4]` section), and nothing depends
on the marker.

## D-69-05 — the READMEs stay untouched, on purpose

There is no user-visible behaviour to document: no payload byte, repair rule,
drop or option changes, because no code changes. The README tables describe
features and commands — the sanitizer section documents *which* shapes it corrects,
not how many times it walks the list — so a row for this would document a
difference that does not exist, and both READMEs must stay mirrors. The durable
fact (the measured cost, the rejected attempt) lands in `AGENTS.md`, which is
where this repo records internals and their numbers, plus `docs/LOGS.md`.

## D-69-06 — S10's "PR description" half is not applicable in this session

The owner instruction is "Apply to this repository: issue #69" under a workflow
that hands the diff to the owner as the external verifier, so this unit opens no
PR and writes no forge text. The benchmark S10 requires is measured, recorded in
`SPEC.md`'s `## Outcome`, and reproducible with `bench.ts` — exactly the artifact a
PR description would quote.

## D-69-07 — the bench measures the sanitizer, not the whole wrapper chain

`bench.ts` times `sanitizeOpenAICompatPayload` (and `+ JSON.stringify`) on its own,
because that is the unit the issue names and the only one the change would touch.
The wrapper chain's own cost is #64's measured territory (`AGENTS.md`, #64 bullet:
185.6 → 46.9 ms per turn at 562k tokens); mixing the two would hide a
sub-millisecond step inside a 47 ms constant. The bench asserts it is timing real
work before it times anything: the message count must survive, no tool id may be
empty after sanitizing, and the candidate's bytes must equal the shipped module's —
a benchmark that silently timed an early return would be worse than no benchmark.

## D-69-08 — the fused pass is rejected; the candidate stays as evidence

**The measurement refuted the premise.** On this tree the shipped two-walk
sanitizer costs **0.30–0.52 ms** median per turn (0.22–0.35 ms in the
least-interrupted run) on the wire shape of a 488k-token / 1200-message payload,
and 1.45–1.91 ms even on an array-heavy shape pi-ai never produces — not the
issue's `~9.2 ms`. The fused candidate's delta on the realistic shape flipped sign
across six 40-round runs (+0.2 %, +1.6 %, +17.2 %, −21.5 %, −21.7 %, −27.9 % — the
same code, a host loaded 5.8–11.1 on 6 cores), and it was consistently **slower**
on the array-heavy shape (1.45–1.91 ms shipped → 1.85–2.06 ms fused). The absolute
prize is ≤0.05 ms at best.

Two of the issue's own rules decide it:

- **S10** — "success is ~3 ms, failure to achieve it is a valid `wontfix` close".
  There is no ~3 ms to reach: the whole step is under 0.5 ms.
- **S7** — "Do not degrade clarity for ~3 ms … keep the two passes and drop this
  issue". Trading a two-function design — where the split documents two concerns,
  schema conformance and id reconciliation — for ≤0.05 ms, inside this host's noise
  floor, is precisely the trade S7 forbids.

So `src/` is untouched. The candidate ships as
`docs/fix/issue-69-sanitizer-single-pass/single-pass-candidate.ts`, with a banner
saying it is rejected and not imported by `src/`, `test/` or `scripts/`. With it
ship the two harnesses that make the decision checkable instead of remembered:
`diff-probe.ts` (proves equivalence over 4152 cases) and `bench.ts` (measures both
modules on three shapes, with a self-check that the work is real).

**To reverse it** — after the payload shapes, the engine version or the machine
change enough to make the fused walk win: run `diff-probe.ts` (must print
`identical`), run `bench.ts` on a quiet host (the winner must beat the noise floor
on the wire shape), then copy the candidate over `src/openai-compat-sanitizer.ts`
and re-run both gates. Nothing else has to be rediscovered.

**An earlier decision in this unit, corrected in place:** the plan cut at P0 said
"fuse the two walks in `src/`" (D-69-03 sentence about
`reconcileToolCalls` disappearing from the shipped module, criteria C2/C3, and
obligation rows O1/O2). The measurement arrived before any `src/` edit, so the
shipped tree never carried the change; the criteria table was left frozen so the
unmet bar stays visible, `## Outcome` maps each criterion to what happened, and
O1/O2/O9 were rewritten with the reason. That correction is recorded in `SPEC.md`
`## Log` rather than hidden in this file's history.
