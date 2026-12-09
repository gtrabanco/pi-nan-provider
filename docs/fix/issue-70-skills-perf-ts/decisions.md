# Decisions — issue #70

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue and the
records for every protected file this unit touches.

## Decision log

`justification | path | phase | date | owner | reason`

justification | .pi/skills/performance-patterns/SKILL.md | P2 | 2026-12-09 | execute-phase | the adapted performance catalogue S6 asks for, at the location pi discovers (PE-003)
justification | .pi/skills/performance-patterns/references/PATTERNS.md | P2 | 2026-12-09 | execute-phase | the twelve measured rows, each citing this repository's issue and figure (PE-005)
justification | .pi/skills/typescript-patterns/SKILL.md | P2 | 2026-12-09 | execute-phase | the TypeScript-side port S7 asks for, scoped to the two files it names (PE-004)
justification | .pi/skills/typescript-patterns/references/TYPE_PATTERNS.md | P2 | 2026-12-09 | execute-phase | the long form of T1–T8 with the tree's own snippets and the compiled TS2589 receipt (PE-008)
justification | .gitignore | P3 | 2026-12-09 | execute-phase | committing `.pi/skills/` makes the directory tracked; the rules keep writer-side session artifacts out (PE-009)
justification | AGENTS.md | P3 | 2026-12-09 | execute-phase | states where the repo skills live and what they cover, where the repo documents internals
justification | docs/LOGS.md | P3 | 2026-12-09 | execute-phase | session entry for this unit

## Path protection records

`test/issue-70-repo-skills.test.ts` is a new protected path (`**/*.test.*`),
authored RED-first before the skills existed in the tree.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-70-repo-skills.test.ts | P1 | 2026-12-09 | execute-phase | The unit's corpus: S10/S4 (the upstream gate is met), S11 (the copies exist at the location pi loads, with resolvable references), S6/S12 (the measured patterns and their figures), S7 (the TypeScript guidance is grounded in the two named files), S8 (the web-centric half is absent) and S9 (no fabricated metadata) are frozen here. It was written before the copies landed and fails on the unmodified tree (7 fail / 1 pass, the pass being the vacuity-guarded absence case), which is the RED receipt.
approval | test/issue-70-repo-skills.test.ts | P1 | 2026-12-09 | human-owner | Owner instruction S1 ("Apply to this repository: issue #70") authorizes applying the issue, whose acceptance criteria are structural (a location, a provenance and an absence), so the corpus is the only way they can be pinned instead of asserted.
```

---

## D-70-01 — `.pi/skills/`, not `skills/` and not a shipped package skill

The issue leaves the location open ("location decided at PR time per pi's
`docs/skills.md`"). Measured on the pinned runtime: `loadSkills()` resolves the
project directory as `<cwd>/.pi/skills` (`CONFIG_DIR_NAME = ".pi"`) and does not
read a root `skills/` directory; `.agents/skills/` returned nothing at all. A root
`skills/` directory is package-convention only — it would have been inventoried by
`docs-generate` and loaded only by an installed package, i.e. exactly the wrong
half of the trade: unloadable here, shipped there. Both upstream skills are
`metadata.internal: true` for the same reason this port is not in
`package.json` `files`: the patterns are about one language and one runtime, and a
shipped skill would put that on every target project.

## D-70-02 — no version bump, no changelog row

S3 says "Bump: none until code ships (docs/skills-only merges never publish)". The
package is at `1.8.3` (npm serves `1.8.2`), so the publish gate is already
satisfied by the in-flight release; a `CHANGELOG` row would describe a change no
user can receive. Same reasoning as `D-68-03` and `D-69-04`.

## D-70-03 — the detector table is dropped on purpose

The upstream performance skill pairs its catalogue with six text-grep detectors
and a `scripts/perf-benchmarks.mjs` gate. This port keeps the catalogue and drops
the scan: the script does not exist here (a skill must not instruct a command that
would fail), and two of those detectors are demoted by the upstream measurements
themselves. The skill states the consequence — these patterns are judged, not
grepped — instead of offering a sweep it cannot run.

## D-70-04 — what "trimmed" means, file by file

Dropped: browser and Core Web Vitals material, object pooling, `WeakRef`,
`FinalizationRegistry`, the upstream repository's unit links and its bench script.
Kept: the measured catalogue, the equivalence-first rule, the noise-floor rule,
and "a rejected optimisation is a result" — the three that issue #69 and issue #52
taught this repository, and the reason P11/P12 exist at all.

## D-70-05 — `.gitignore` for the runtime half of `.pi/`

`.pi/` already receives a writer-side session artifact during a session
(`.pi/.session-*.log-session`). Committing `.pi/skills/` makes the directory
tracked, so the ignore rules keep those artifacts untracked while the skills stay
committed. The rules are scoped to `.pi/*` with a re-include for `.pi/skills/`;
nothing else in the tree is affected.

## D-70-06 — the suite pins structure, not prose

Wording is free to change. The cases pin what a later edit can silently break:
the two directories with loadable frontmatter, every relative link resolving, the
skills not being shipped, the figures/citations a reviewer would quote, and the
dropped-topic absence with a non-vacuity guard. An exact figure pin is deliberate:
if a number changes, the skill and the test move together, which is the only way
"no fabricated numbers" stays true.
