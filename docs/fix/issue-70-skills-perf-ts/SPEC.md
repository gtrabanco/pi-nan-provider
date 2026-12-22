# Issue #70 — port the JS/TS performance-pattern skills from agentic-workflow #870/#871

https://github.com/gtrabanco/pi-nan-provider/issues/70

Baseline: `main` @ `80dd12d` (tree clean except the untracked `.pi/`),
`package.json` **1.8.3** — unpublished (`npm view @gtrabanco/pi-nan-provider
version` → `1.8.2`), `devDependencies` pinned to pi 1.8.0 / pi-ai 1.8.0,
TypeScript 7.0.2, Bun 1.4.6 / Node 26.13.0. Baseline gates on a pristine
`git archive HEAD` copy: `bun test` → **788 pass / 0 fail / 4483 expect / 60
files** (2.84 s at host load 8.68 on 6 cores); `bun run typecheck` → exit 0
(PE-001).

The issue is a tracking item that was **blocked** on two upstream proposals. Both
landed on 2026-12-08 (PE-002), and both skills exist in that repository's
`skills/` tree, so the blocker is gone and the unit applies the port.

**Outcome: two repo-local skills under `.pi/skills/` plus one structural suite.**
No `src/`, `scripts/`, catalog, README or `package.json` change: the skills
document this package's own hot paths, so they are contributor tooling, not a
shipped surface (D-70-01). The measurement that decides the location is in PE-003
and is worth reading before "fixing" the path to `skills/`.

## Objective

Port the two pattern skills that `agentic-workflow#870`/`#871` landed into this
repository as trimmed, adapted copies — at the location pi actually loads, with
this repository's measured issues as the examples.

## Why

The issue's decision (maintainer, 2026-12-07) was to wait for the upstream
skills instead of installing a third-party one, so the patterns have one source
of truth. Both upstream items landed on 2026-12-08, which unblocks the port; the
same patterns are what this package's own performance work (#64–#69, #77) taught
it, so the port turns a scattered record into guidance a contributor can load.

## User outcome

A contributor (or an agent) working on this package can ask for performance or
TypeScript guidance and get this tree's measurements and this tree's rules
instead of generic advice — and a user installing the npm package gets nothing
new, because the skills are contributor tooling.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #70"

- **S2** (issue title): "chore(skills): port the JS/TS performance-pattern skills
  from agentic-workflow #870/#871 once they land"

- **S3** (issue header): "**Type:** documentation / tooling · **Scope:** repo
  skills (location decided at PR time per pi's `docs/skills.md`) · **Bump:** none
  until code ships (docs/skills-only merges never publish) · **Status:**
  tracking — **blocked**; decision already made with the maintainer on 2026-12-07."

- **S4** (issue §Decision): "Do **not** install third-party performance skills
  into this repo today. Wait for gtrabanco/agentic-workflow#870 (JS/TS performance
  patterns skill) and #871 (advanced TypeScript patterns skill) to land **there**,
  then port a trimmed, adapted copy into this repository."

- **S5** (issue §Decision, rationale): "Rationale: the two big ecosystem
  alternatives (`wshobson/agents@typescript-advanced-types`, ~105K installs;
  `addyosmani/agent-skills@performance-optimization`, ~92K installs) were surveyed
  as reference material only — the first overlaps #871's scope, the second is
  web-centric (Core Web Vitals) and its methodology is already applied here
  (\"measure → fix → verify\"). Porting now would create a second source of truth
  for patterns that #870/#871 will codify for our style."

- **S6** (issue §"What the port must keep", bullet 1 and its sub-bullets):
  "Measured-pattern guidance relevant to Bun/Node extension hot paths, with **this
  audit's numbers** as the canonical examples (link the `perf(...)` issues from
  the same audit):" — "lazy serialization — compute evidence only when the
  consumer fires (payload fingerprint, token estimate);" — "memoization by object
  identity for pure per-request values;" — "native byte measurement
  (`Buffer.byteLength`) and native decode (`Buffer.from(b64,\"base64\")`) instead
  of per-character JS loops;" — "early-exit capture hooks; index-over-scan joins;
  one composition pass per served set."

- **S7** (issue §"What the port must keep", bullet 2): "TypeScript-side (#871):
  mapped/conditional typing guidance applied to `scripts/manual-overrides.ts` and
  `src/model-facts-core.ts` validation types; type-level tricks stay out of
  runtime checks (\"The One Rule\")."

- **S8** (issue §"What the port must drop / adapt", bullet 1): "Web-centric
  sections (#870 lists pooling, WeakRef/FinalizationRegistry, CWV) — none apply
  to this package."

- **S9** (issue §"What the port must drop / adapt", bullet 2): "Anything
  contradicting this repo's binding rules: no fabricated metadata, no
  `models.json` guesses, AGENTS.md's AI-sign policy for any committed skill text."

- **S10** (issue §Acceptance criteria, item 1): "- [ ] agentic-workflow#870 and
  #871 merged."

- **S11** (issue §Acceptance criteria, item 2): "- [ ] Adapted copies checked
  into this repo (location per pi's `docs/skills.md` at PR time), README(es.md)
  rows updated in the same PR if they become user-visible."

- **S12** (issue §Acceptance criteria, item 3): "- [ ] Examples cite this
  repository's measured issues, not the upstream skill's generic numbers."

- **S13** (issue §"Related issues from the same audit"): "gtrabanco/pi-nan-provider#64,
  #65, #66, #67, #68, #69" — the audit this port draws its numbers from.

## Acceptance criteria

| id  | S#           | Criterion                                                                                                                                                                                                                       | Check                                                                                                                                                                                                                                             |
| :-- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S10, S4      | The upstream blocker is gone: both proposals are closed **and** both skills exist in that repository's `skills/` tree.                                                                                                          | `gh issue view 870 --repo gtrabanco/agentic-workflow --json state` and the same for `871` both report `CLOSED`; `gh api repos/gtrabanco/agentic-workflow/contents/skills/performance-patterns` and `…/typescript-patterns` both list a `SKILL.md` |
| C2  | S11, S4      | Adapted copies are checked into this repository at the one project location pi 1.8.0 discovers, with valid frontmatter and resolvable references.                                                                               | `bun test test/issue-70-repo-skills.test.ts` exits 0 (location, frontmatter and link groups); the unit probe prints both names and zero diagnostics                                                                                               |
| C3  | S11, D-70-01 | The skills are contributor tooling, not a shipped surface: not in `package.json` `files`, no `pi.skills` manifest entry, no package-convention `skills/` directory — so neither README gains a row (they are not user-visible). | the suite's "repo-local" case exits 0; `git diff --name-only -- README.md README.es.md package.json` prints nothing                                                                                                                               |
| C4  | S6, S12      | The performance port carries **this** repository's measured patterns, each citing its issue and its recorded figure.                                                                                                            | the suite's citation case exits 0; `rg -c "185\.6 → 46\.9" AGENTS.md` prints `1` (the figure the skill quotes is the figure this repo recorded)                                                                                                   |
| C5  | S6, S12      | The six measured angles S6 names are present as rows: lazy serialization, identity memoization, native byte measurement/decode, early-exit capture, index-over-scan, one composition pass.                                      | `rg -n "P[1-7] " .pi/skills/performance-patterns/references/PATTERNS.md` matches each row; the suite exits 0                                                                                                                                      |
| C6  | S7           | The TypeScript port is grounded in the two files S7 names, and the runtime validator keeps its authority over type-level claims.                                                                                                | the suite's TypeScript case exits 0; `rg -n "model-facts-core\.ts                                                                                                                                                                                 | manual-overrides\.ts | validateDeclaration" .pi/skills/typescript-patterns` matches all three |
| C7  | S8           | The web-centric half of the upstream skills is absent.                                                                                                                                                                          | the suite's absence case exits 0, and its non-vacuity guard proves the corpus is non-empty                                                                                                                                                        |
| C8  | S9, D-70-02  | No fabricated metadata and no AI stamp: every figure in the skills traces to `AGENTS.md`/`CHANGELOG.md`, and no skill file carries an author/AI stamp.                                                                          | `rg -n "185\.6 → 46\.9                                                                                                                                                                                                                            | 689 → 211            | 253–1003                                                               | 0\.30–0\.52 | ~190 ms → ~1 ms" AGENTS.md CHANGELOG.md`matches;`rg -n "Generated by AI | Author: Pi | Co-authored-by" .pi/skills` no match (exit 1) |
| C9  | S1 (§6, §8)  | The deterministic gates stay clean and no existing expectation changes; the new suite is the only `test/` change.                                                                                                               | `bun test` exits 0 with 796 pass / 0 fail; `bun run typecheck` exits 0; `git status --porcelain -- test/` lists only the new file                                                                                                                 |
| C10 | S1 (§7), S13 | The repo records the skills where it documents internals, the session is journaled, and the projection is regenerated rather than hand-edited.                                                                                  | `rg -n "issue #70" AGENTS.md docs/LOGS.md` matches both; `agentic_workflow_run docs-generate --check` reports `0 stale`                                                                                                                           |

## Impact

- `bun test` gains one file and 8 cases (788 → 796 pass, 60 → 61 files).
- `bun run typecheck` compiles the new suite; `tsconfig.json` excludes `docs/`, so
  the probe and the unit ledgers never enter the gate.
- `.pi/skills/` becomes a tracked directory, and `.gitignore` keeps its runtime
  half untracked.
- No runtime behaviour, no wire byte, no catalog value, no npm package content,
  no README row and no version changes.

## Non-goals

- Not shipping the skills as package skills (D-70-01): no `files` entry, no
  `pi.skills` manifest entry, no root `skills/` directory, and therefore no README
  row.
- Not porting the upstream detector table or its `scripts/perf-benchmarks.mjs`
  gate (D-70-03) — that script does not exist here.
- Not porting the web-centric half (pooling, `WeakRef`/`FinalizationRegistry`,
  Core Web Vitals) or the upstream repository's own unit links (D-70-04).
- Not touching `src/`, `scripts/`, `CHANGELOG.md` or `package.json` (D-70-02).

## Future cost

A new measured pattern must land in `references/PATTERNS.md` with its issue and
its figure, and a new TypeScript rule in `references/TYPE_PATTERNS.md` with the
compile that proves it — the two are the maintenance surface. `test/issue-70-repo-skills.test.ts`
pins the structure, the location and five figures, so a stale or invented number
fails the suite instead of aging quietly.

## Applicable tests

| check                                                     | proves                                                                                                                                                                                                                     |
| :-------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/issue-70-repo-skills.test.ts` (8 cases)             | the two skills exist at the project location with loadable frontmatter, their links resolve, they are not shipped, their figures/citations are this repo's, the web-centric half is absent, and `AGENTS.md` points at them |
| `bench/issue-70-skills-perf-ts/probe.ts`                  | pi 1.8.0 loads both skills from `.pi/skills/` with zero diagnostics, and the workflow's eight-check skill screen passes the tree                                                                                           |
| `test/issue-72-readme-heading-parity.test.ts`             | the READMEs are untouched, so the EN↔ES parity pin still holds                                                                                                                                                             |
| `test/provider-factory.test.ts`, catalog and facts suites | unaffected — the change touches no provider or catalog code                                                                                                                                                                |

## Known pre-existing issues

- At host load 34.92 on 6 cores, `bun test` reported 786 pass / 2 fail: two
  `issue-77` cases that spawn a child process and exceeded bun's 5 s per-test
  timeout. On a pristine `80dd12d` copy at load 8.68 the same file passes, so the
  failure is host load, not the tree. The suite's wall time swings the same way
  (2.84 s quiet vs 11.0 s at load 13), which is why the budget is reported with the
  load beside it.
- `docs/fix/_TEMPLATE/SPEC.md` does not exist in this repository, so the unit doc
  was cut from the shapes the previous two units used and then brought onto the
  `unit-doc` legacy section list (`unit-doc validate` → 0 violations).
- `docs-generate --check` reports the projection as `degraded (no Docs site block
in AGENTS.md)` — pre-existing and unrelated to this unit.

## Tasks

- [x] P1 — Measure the loadable project-skill location on the pinned runtime
      and freeze the RED corpus before any copy lands (validator: `bun test
test/issue-70-repo-skills.test.ts` on a pristine `80dd12d` copy → 1 pass / 7
      fail)
- [x] P2 — Author both skills in scratch, screen them, then copy the tree into
      `.pi/skills/` (validator: `bun bench/issue-70-skills-perf-ts/probe.ts` → both
      names, zero diagnostics, `verdict: PASS`)
- [x] P3 — Wire the repo: the `AGENTS.md` section, the `.gitignore` rules and
      the session entry (validator: `rg -n "issue #70" AGENTS.md docs/LOGS.md` matches
      both)
- [x] P4 — Whole-unit verification (validator: `bun test` exits 0 with 796
      pass, `bun run typecheck` exits 0, `docs-generate --check` reports 0 stale)

## Scope notes

- **D-70-01 — the location is `.pi/skills/`, and it is not a package skill
  (PE-003).** pi's docs list `.agents/skills/` among the Agent Skills locations,
  but the pinned runtime is what loads skills: `loadSkills()` resolves the project
  directory as `<cwd>/<CONFIG_DIR_NAME>/skills` with `CONFIG_DIR_NAME = ".pi"`
  (`dist/config.js`), and the same call does **not** pick up a root `skills/`
  directory. The probe in `probe.ts` records both halves. Choosing `skills/`
  would have made the port unloadable in this workspace; choosing a shipped
  package skill would put two language-specific descriptions into every user's
  prompt, which is the exact leak the upstream skills avoid with
  `metadata.internal: true` (PE-007). So: repo-local, project location, nothing
  to ship — and therefore no README row (S11's condition "if they become
  user-visible" is false).
- **D-70-02 — no version bump and no `CHANGELOG.md` entry.** S3 says "Bump: none
  until code ships (docs/skills-only merges never publish)". `package.json` stays
  `1.8.3` (already ahead of npm's `1.8.2`), and a release record would claim a
  user-visible change that did not happen. This follows the same reasoning as
  `D-68-03`/`D-69-04`.
- **D-70-03 — the upstream detector table is dropped, not ported.** The upstream
  performance skill pairs its catalogue with six regular-expression detectors
  over source text and a `scripts/perf-benchmarks.mjs` gate. This port keeps the
  measured catalogue and drops the scan: a `.forEach(`/`.includes(`/`+ =` sweep
  over this tree reports hundreds of cold sites (and the upstream measurements
  themselves demote two of those detectors), while a script that does not exist
  here would be a broken instruction. S6 asks for the patterns, not the scanner;
  the skill says so in place instead of pretending to offer a sweep.
- **D-70-04 — the port is trimmed to what this package can act on.** Dropped
  from the upstream pages: browser and Core Web Vitals material (S8), the
  object-pooling/`WeakRef`/`FinalizationRegistry` sections (S8), Bifrost/OpenRouter
  reasoning-detail handling, and the upstream repository's own unit and issue
  references that do not resolve here. Kept: the measured catalogue, the
  equivalence-before-shipping rule, the noise-floor rule, and the "a rejected
  optimisation is a result" rule — the last three are what issue #69 and #52
  taught this repository.
- **D-70-05 — one extra file the issue did not name: `.gitignore`.** `.pi/`
  currently receives writer-side session artifacts (`/tmp`-style logs land in it
  during a session). Committing `.pi/skills/` makes that directory tracked, so
  the ignore rules keep runtime artifacts out of the tree while the skills stay
  committed. Without it the next `git add .pi` would commit a session log.
- **D-70-06 — the suite is structural, not a prose snapshot.** Wording changes
  freely; the cases pin the four things a later edit can silently break: the two
  directories exist with loadable frontmatter, every relative link resolves, the
  skills are not shipped, and the figures/citations a reviewer would quote are
  the ones this repo recorded. The measured-figure pins are deliberately exact:
  an invented number would replace them.
- Declared file set (C9's companion): `.pi/skills/performance-patterns/{SKILL.md,
references/PATTERNS.md}`, `.pi/skills/typescript-patterns/{SKILL.md,
references/TYPE_PATTERNS.md}`, `test/issue-70-repo-skills.test.ts`, `.gitignore`,
  `AGENTS.md`, `docs/LOGS.md`, and this unit dir (`SPEC.md`, `decisions.md`,
  `probe.ts`).

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                                                                                                                                                                                                                        | source                                                                                                                                                          | freshness               | affected-decision-or-obligation |
| :----- | :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- | :------------------------------ |
| PE-001 | measurement    | Baseline on a pristine `git archive HEAD` (`80dd12d`) copy: 788 pass / 0 fail / 4483 expect / 60 files, 2.84 s at host load 8.68 on 6 cores; `bun run typecheck` exit 0; `package.json` 1.8.3; npm latest 1.8.2. An earlier run on the live tree at load 34.92 reported 786/2 (two `issue-77` child-process timeouts) — the same file passes on the pristine copy at load 8.68, so the failures were host load, not the tree | `bun test`, `bun run typecheck`, `bun -e 'console.log(require("./package.json").version)'`, `bunx npm view @gtrabanco/pi-nan-provider version`, `/proc/loadavg` | 2026-12-09 (this unit)  | O9, C9                          |
| PE-002 | measurement    | Upstream #870 and #871 are `CLOSED` (2026-12-08T04:14Z and 2026-12-08T03:51Z) and the ported skills exist: `skills/performance-patterns/SKILL.md` (7 046 B) with two references, `skills/typescript-patterns/SKILL.md` (11 196 B) with three. Both declare `version: 5.0.1`, `metadata.internal: true`                                                                                                                       | `gh issue view 870/871 --repo gtrabanco/agentic-workflow --json state,closedAt`; `gh api repos/gtrabanco/agentic-workflow/contents/skills/<name>`               | 2026-12-09 (this unit)  | O1, C1                          |
| PE-003 | measurement    | pi 1.8.0 (pinned) discovers project skills at `<cwd>/.pi/skills`: a scratch fixture with `.pi/skills/demo` and `skills/other` returns `["demo"]` with zero diagnostics and never `other`; the same fixture under `.agents/skills/` returns nothing. Source: `dist/core/skills.js` `loadSkills()` → `resolve(cwd, CONFIG_DIR_NAME, "skills")`, `CONFIG_DIR_NAME = ".pi"`                                                      | `probe.ts` (this unit) against `node_modules/@earendil-works/pi-coding-agent` 1.8.0; `rg -n "CONFIG_DIR_NAME =" dist/config.js`                                 | 2026-12-09 (this unit)  | O2, C2, D-70-01                 |
| PE-004 | measurement    | The pinned compiler is TypeScript 7.0.2; `tsconfig.json` sets `strict`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `allowImportingTsExtensions`, `module: "Preserve"`, `moduleResolution: "bundler"`, `types: ["bun"]`, and does not set `erasableSyntaxOnly`; `src/` and `scripts/` contain no `enum`, value `namespace`, parameter property or `as any`                                                           | `bunx tsc --version`; `tsconfig.json`; `rg -n "^\s*(export )?(const )?enum                                                                                      | ^\s*(export )?namespace | constructor\((private           | public      | readonly                         | protected)             | as any" src scripts` → no match | 2026-12-09 (this tree) | O5, C6 |
| PE-005 | measurement    | The figures the performance port quotes are this repository's recorded measurements: 185.6 → 46.9 ms per turn at 562k tokens (#64), 689 → 211 ms at 4 800 turns × 19 200 rows (#67), 253–1003 ms per record on a 27 MB sidecar (#77), 0.30–0.52 ms for the shipped sanitizer with a −22 %…+17 % fused delta (#69), ~190 ms → ~1 ms for the 2 MiB base64 decode (#66)                                                         | `rg -n "185\.6                                                                                                                                                  | 689 ms                  | 253–1003                        | 0\.30–0\.52 | ~190 ms" AGENTS.md CHANGELOG.md` | 2026-12-09 (this tree) | O3, O4, C4, C8                  |
| PE-006 | pinned-code    | The repository's docs projection inventories package skills from `<root>/skills` only (`docs-generate/index.mjs:333-339`, runner 5.1.0-canary.20261207.1), so `.pi/skills/` correctly stays out of `docs/generated/code.md`; `docs-generate --check` reports `3 checked · 0 stale` on this tree                                                                                                                              | `agentic_workflow_run docs-generate --check`; the runner source cited above                                                                                     | 2026-12-09 (this tree)  | O10, C10, D-70-01               |
| PE-007 | pinned-code    | The upstream skills are repo-internal by design (`metadata.internal: true`, "keeps it out of the pi bundle" / "never offered to a target project"), which is the same reasoning that keeps this port out of `package.json` `files`                                                                                                                                                                                           | `skills/performance-patterns/SKILL.md` and `skills/typescript-patterns/SKILL.md` frontmatter, fetched from the upstream repository (PE-002)                     | 2026-12-09 (this unit)  | D-70-01, O2                     |
| PE-008 | measurement    | `TS2589` ("Type instantiation is excessively deep and possibly infinite") is what the pinned compiler emits for an unbounded recursive conditional (`type Unbounded<T> = T extends unknown ? Unbounded<[T]> : never`), and a tail-recursive accumulator with an explicit bound compiles: the claim in the TypeScript port is compiled, not recalled                                                                          | scratch `mktemp -d` compile with `node_modules/.bin/tsc --noEmit --strict` (7.0.2)                                                                              | 2026-12-09 (this unit)  | O5, C6                          |
| PE-009 | measurement    | `.pi/` is currently untracked and already holds a writer-side session artifact (`.pi/.session-*.log-session`), so committing `.pi/skills/` needs ignore rules for the runtime half                                                                                                                                                                                                                                           | `git status --porcelain` (`?? .pi/`); `ls -a .pi`                                                                                                               | 2026-12-09 (this tree)  | O10, D-70-05                    |
| PE-010 | measurement    | The eight-check skill screen (`SL-01`…`SL-08`: hidden comment, frontmatter tag, invisible codepoint, unpinned URL, credential/exfiltration shape, backslash path, dated currency claim, frontmatter flow scalar) passes on the ported tree with zero findings, and pi's loader returns both skills with zero diagnostics                                                                                                     | `probe.ts` against the workflow package's `skills/screen.mjs` and pi 1.8.0's `dist/core/skills.js`, run in scratch before the real tree                         | 2026-12-09 (this unit)  | O2, O6, C2, C7                  |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phase `P1` = RED corpus + fixtures, `P2` = the two skills, `P3` = repo wiring and docs, `P4` = whole-unit verification.

| obligation-id | authority-source             | affected-use-case-or-invariant                                                                                                                                                                                                                                       | phase | task                                                                                                  | implementation-owner                                                  | validator                                                                                                                                                                                                                      | required-evidence                                                                                                   | status                 |
| :------------ | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ | :--------------------- |
| O1            | S4, S10, PE-002              | Use case: the tracking item's own gate is met — both upstream proposals landed and both skills exist there, so the port is the issue's next step instead of a premature copy                                                                                         | P1    | Re-check both issue states and both skill trees before writing a line                                 | none (gate)                                                           | `gh issue view 870 --repo gtrabanco/agentic-workflow --json state` and the same for `871` both report `CLOSED`; both `skills/<name>/SKILL.md` exist                                                                            | `## Evidence` row (O1)                                                                                              | verified               |
| O2            | S11, PE-003, PE-010, D-70-01 | Invariant: the two skills are checked in at the one location pi 1.8.0 discovers, load with zero diagnostics, and pass the eight-check screen                                                                                                                         | P1    | Build both skills in scratch, run the loader and the screen, then copy the tree into `.pi/skills/`    | `.pi/skills/performance-patterns/`, `.pi/skills/typescript-patterns/` | `bun test test/issue-70-repo-skills.test.ts` exits 0 (location + frontmatter + links); `bun bench/issue-70-skills-perf-ts/probe.ts` prints both names and `diagnostics: []`                                                    | `## Evidence` row (O2)                                                                                              | verified               |
| O3            | S6, S12, PE-005              | Use case: a reader of the performance skill finds this repository's measured patterns — lazy serialization, identity memoization, native byte measurement/decode, early-exit capture, index-over-scan, one composition pass — each citing the issue that measured it | P2    | Write the twelve-row catalogue with the recorded figures and the before/after shapes                  | `.pi/skills/performance-patterns/references/PATTERNS.md`              | the suite's citation case exits 0 (issues 63–69, 77 present; five figures exact); `rg -c "^                                                                                                                                    | P[0-9]+ \|" .pi/skills/performance-patterns/references/PATTERNS.md`prints`12`                                       | `## Evidence` row (O3) | verified                                                             |
| O4            | S6, S12                      | Invariant: the measured catalogue keeps the two rows that are _not_ optimisations (the rejected fusion, the innocent estimator) — a rejected measurement is a result, and deleting it invites the same experiment again                                              | P2    | Keep P11/P12 with their measurements and the reason they lost                                         | `.pi/skills/performance-patterns/references/PATTERNS.md`              | `rg -n "P11                                                                                                                                                                                                                    | P12" .pi/skills/performance-patterns/references/PATTERNS.md` matches the table and both sections; the suite exits 0 | `## Evidence` row (O4) | verified                                                             |
| O5            | S7, PE-004, PE-008           | Use case: a change touching `scripts/manual-overrides.ts` or `src/model-facts-core.ts` finds guidance grounded in those two files, and no compiler claim that was not compiled                                                                                       | P2    | Write the eight-pattern page with the tree's own snippets; record the TS2589 compile                  | `.pi/skills/typescript-patterns/`                                     | the suite's TypeScript case exits 0; `rg -n "TS2589" .pi/skills/typescript-patterns` matches; `bun run typecheck` exits 0                                                                                                      | `## Evidence` row (O5)                                                                                              | verified               |
| O6            | S8, S9, PE-005, PE-010       | Invariant: no fabricated metadata and no ported web advice — every figure traces to `AGENTS.md`/`CHANGELOG.md`, the dropped topics are absent, and no skill file carries an author/AI stamp                                                                          | P2    | Trim the upstream pages; keep the citations local                                                     | both skills                                                           | the suite's absence case exits 0 (non-vacuity guarded); `rg -n "Core Web Vitals                                                                                                                                                | FinalizationRegistry                                                                                                | WeakRef                | object pooling" .pi/skills`no match (exit 1);`rg -n "Generated by AI | Author: Pi | Co-authored-by" .pi/skills` no match (exit 1) | `## Evidence` row (O6) | verified |
| O7            | S11, D-70-01                 | Use case: a user installing the npm package gets no contributor skills, and both READMEs stay untouched because nothing became user-visible                                                                                                                          | P3    | Leave `package.json`, `files`, `pi.skills` and both READMEs alone                                     | `package.json`, `README.md`, `README.es.md`                           | the suite's "repo-local" case exits 0; `git diff --name-only -- package.json README.md README.es.md` prints nothing; `bun test test/issue-72-readme-heading-parity.test.ts` exits 0                                            | `## Evidence` row (O7)                                                                                              | verified               |
| O8            | S1 (§7), D-70-05             | Use case: a contributor or the next agent finds the skills, and the tracked `.pi/skills/` cannot be swamped by runtime artifacts                                                                                                                                     | P3    | Add the `AGENTS.md` bullet and the `.gitignore` rules that keep `.pi/` runtime output out of the tree | `AGENTS.md`, `.gitignore`                                             | the suite's AGENTS case exits 0; `git status --porcelain -- .pi` lists only `.pi/skills/` paths; `bun bench/issue-70-skills-perf-ts/probe.ts` still prints both skills                                                         | `## Evidence` row (O8)                                                                                              | verified               |
| O9            | S1 (§6, §8), PE-001          | Invariant: both deterministic gates stay clean and no existing expectation changes — the new suite is the only `test/` change                                                                                                                                        | P4    | Run both gates in the foreground on the final tree                                                    | `test/issue-70-repo-skills.test.ts`                                   | `bun test` exits 0 with ≥788 pass / 0 fail; `bun run typecheck` exits 0; `git status --porcelain -- test/` lists only the new file                                                                                             | `## Evidence` row (O9)                                                                                              | verified               |
| O10           | S3, D-70-02, PE-006          | Invariant: nothing is published — no version bump, no `CHANGELOG.md` row, no hand-edited projection, and the docs checker stays green                                                                                                                                | P4    | Leave `package.json`/`CHANGELOG.md` alone; run the projection checker instead of editing it           | none (constraint)                                                     | `git status --porcelain -- package.json CHANGELOG.md CHANGELOG.es.md` prints nothing; `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `agentic_workflow_run docs-generate --check` reports `0 stale` | `## Evidence` row (O10)                                                                                             | verified               |
| O11           | S1 (§7)                      | Use case: the repo records the port where it documents internals, and the session is journaled so the next reader does not re-derive the upstream state                                                                                                              | P3    | Add the `AGENTS.md` bullet and the `docs/LOGS.md` entry                                               | `AGENTS.md`, `docs/LOGS.md`                                           | `rg -n "issue #70" AGENTS.md docs/LOGS.md` matches both                                                                                                                                                                        | `## Evidence` row (O11)                                                                                             | verified               |
| O12           | S1 (§3), PE-010              | Invariant: the new mechanic was validated on a throwaway tree before the real one — the skills were authored in `mktemp -d` and only copied in after the screen and the loader agreed                                                                                | P1    | Run the loader and the screen in scratch; copy on green                                               | `bench/issue-70-skills-perf-ts/probe.ts`                              | the probe's scratch record prints `verdict: PASS`, `findings: 0` and the two skill names before the copy; the scratch dir is removed after                                                                                     | `## Evidence` row (O12)                                                                                             | verified               |

## Evidence

| date       | work                            | proof                                                                                                                                                                                                                                                                                                                                                                                                                 | checks |
| :--------- | :------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-09 | PE-001 baseline                 | pristine `git archive 80dd12d` copy: `bun test` → **788 pass / 0 fail / 4483 expect / 60 files** (2.84 s at load 8.68); `bun run typecheck` exit 0; `package.json` 1.8.3; npm 1.8.2. Live-tree run at load 34.92 first reported 786/2 (`issue-77` child-process timeouts); the pristine copy at load 8.68 passed the same file, so the delta is host load                                                             | ok     |
| 2026-12-09 | O1 upstream gate                | `gh issue view` → #870 `CLOSED` 2026-12-08T04:14Z, #871 `CLOSED` 2026-12-08T03:51Z; `skills/performance-patterns` and `skills/typescript-patterns` both present with a `SKILL.md`                                                                                                                                                                                                                                     | ok     |
| 2026-12-09 | O12 fixtures first (§3)         | both skills written in `mktemp -d`; `probe.ts` there printed `pi loadSkills: ["typescript-patterns","performance-patterns"]`, `diagnostics: []`, screen `verdict: PASS`, `findings: 0`, all relative links resolving; the scratch tree was removed after the copy                                                                                                                                                     | ok     |
| 2026-12-09 | O2 location + load (foreground) | `bun bench/issue-70-skills-perf-ts/probe.ts` → skills `typescript-patterns`, `performance-patterns`, `diagnostics: []`, screen `verdict: PASS`; `bun test test/issue-70-repo-skills.test.ts` → 8 pass / 0 fail / 43 expect                                                                                                                                                                                            | ok     |
| 2026-12-09 | O1 (foreground)                 | #870 `CLOSED 2026-12-08T04:14:12Z`, #871 `CLOSED 2026-12-08T03:51:36Z`; `skills/performance-patterns/SKILL.md` 7 046 B, `skills/typescript-patterns/SKILL.md` 11 196 B                                                                                                                                                                                                                                                | ok     |
| 2026-12-09 | O3, O4 (foreground)             | `rg -c '^\| P[0-9]+ \|' .pi/skills/performance-patterns/references/PATTERNS.md` → `12`; `rg -c 'P11\|P12' …` → `6` (two table cells plus both sections, with the rejected-fusion and innocent-estimator records)                                                                                                                                                                                                      | ok     |
| 2026-12-09 | O5 (foreground)                 | `rg -c 'TS2589' .pi/skills/typescript-patterns/references/TYPE_PATTERNS.md` → `1` (the compiled receipt); the two contract files and `validateDeclaration` are cited in both the skill and the reference                                                                                                                                                                                                              | ok     |
| 2026-12-09 | O6 (foreground)                 | dropped topics: `rg -n "Core Web Vitals\|FinalizationRegistry\|WeakRef\|object pooling" .pi/skills` → no match, exit 1; AI stamp: `rg -n "Generated by AI\|Author: Pi\|Co-authored-by" .pi/skills` → no match, exit 1; figures: the five pins match 6 lines across `AGENTS.md`/`CHANGELOG.md`                                                                                                                         | ok     |
| 2026-12-09 | O7 (foreground)                 | `git diff --name-only -- package.json README.md README.es.md` → no output; `bun test test/issue-72-readme-heading-parity.test.ts` → 4 pass / 0 fail                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-09 | O8 (foreground)                 | `git status --porcelain --untracked-files=all -- .pi` → exactly the four skill files, no session artifact; `probe.ts` still resolves 2 skills                                                                                                                                                                                                                                                                         | ok     |
| 2026-12-09 | O10 (foreground)                | `git status --porcelain -- package.json CHANGELOG.md` → no output; `package.json` version `1.8.3`; `docs-generate --check` → `Files: 3 checked · 0 missing · 0 stale · 0 orphaned`, `verdict: PASS`                                                                                                                                                                                                                   | ok     |
| 2026-12-09 | O11 (foreground)                | `rg -n "issue #70" AGENTS.md docs/LOGS.md` → 3 matches (the `AGENTS.md` section heading plus two lines of the session entry)                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-09 | O9 (foreground)                 | `bun test` → **796 pass / 0 fail / 4526 expect / 61 files** (4.61 s at host load 6.71; 11.00 s at load 13.07 in the same session, and the pristine base copy measured 7.68 s at load 6.08 — the swing is host load, and the base comparison is on the same window); `bun run typecheck` → exit 0; `git status --porcelain -- test/` → only `test/issue-70-repo-skills.test.ts` (untracked at that point, added whole) | ok     |
| 2026-12-09 | RED receipt (base tree)         | the finished suite copied onto a pristine `80dd12d` copy → **1 pass / 7 fail**: the seven property cases fail (no skills dir, no AGENTS section, empty corpus caught by the non-vacuity guard) and the repo-local guard passes because it is true on the base tree as well                                                                                                                                            | ok     |

## Progress log

- 2026-12-09 — Intent resolved from state before acting: issue #70 `OPEN`, label
  `documentation`, no unit dir, status "tracking — blocked" on upstream #870/#871;
  both are `CLOSED` (2026-12-08) and both skills exist upstream (PE-002) → the
  blocker is gone, so the verb is **proceed** with the port (not "continue": there
  is no prior unit to continue).
- 2026-12-09 — P0: ledgers cut (`S1..S13`, `C1..C10`, `PE-001..PE-010`,
  `O1..O12`, `decisions.md` with the path-protection records). The suite was
  authored before this doc existed and was RED on the unmodified tree; the cut is
  recorded here rather than presented as a pre-code freeze (same disclosure as
  issue #72).
- 2026-12-09 — P1: location measured, not assumed (PE-003). A first probe against
  `.agents/skills/` returned nothing on pi 1.8.0, which is why the port uses
  `.pi/skills/`; the probe now records both halves.
- 2026-12-09 — P1→P2: the four skill files were copied from the validated scratch
  tree into `.pi/skills/`; the suite went 7 fail / 1 pass → 1 fail (the
  `AGENTS.md` case, which came with the P3 wiring) → 8 pass once the section was
  written.
- 2026-12-09 — P3: `AGENTS.md` gained the "Repo skills (issue #70)" section;
  `.gitignore` gained the `.pi/*` + `!.pi/skills/` pair so the now-tracked
  directory does not swallow the writer-side session artifact that already sits
  there; the session entry was appended to `docs/LOGS.md` (this repo's only
  journal carrier — there is no `.agentic-workflow/journal/`, so the entry is the
  narrative block the previous 61 entries use, not a fragment; the mechanical
  `log render` block belongs to the session-close hook, which is not installed
  here).
- 2026-12-09 — **Defect the gate caught, recorded**: the suite's frontmatter
  parser indexed a `Record<string, string>` under `noUncheckedIndexedAccess`, so
  `bun run typecheck` failed twice (string|undefined through a record read). Fixed
  by making the parser return a `Map` and reading fields with `?? ""`; the suite
  stayed green. The gate was not relaxed.
- 2026-12-09 — **Ledger status correction, recorded**: the cut filled the
  `status` column ahead of the runs. Before any validator ran it was reset to
  `planned`, and each of the twelve rows flipped to `verified` only after its
  command ran in the foreground with the result recorded above. The deviation is
  named here rather than smoothed over.
- 2026-12-09 — **Document-shape correction, recorded**: the unit doc was cut
  from the shape the two previous units used (which predates the current
  `unit-doc` grammar), and `unit-doc validate` refused it with 13 missing
  sections. It now carries the `legacy` section list (Objective, Why, User
  outcome, Acceptance criteria, Impact, Non-goals, Future cost, Applicable tests,
  Known pre-existing issues, Tasks, Evidence, Progress log, Next, References) and
  `unit-doc validate` answers `{"ok": true, "violations": []}`. The phase bullets
  were rewritten to the `- [x] P<n> — label` grammar the parser reads (the bold
  form parsed as zero phases: `phase-lint` → `BLOCKED: no-phases`), and
  `phase-lint` now answers `verdict PASS` with `6/6` on each of P1–P4. Both
  corrections were found by the deterministic checkers, not by eye.
- 2026-12-09 — P4: `bun test` 796 pass / 0 fail / 4526 expect / 61 files;
  `bun run typecheck` exit 0; `docs-generate --check` PASS; `probe.ts` prints both
  skills, zero diagnostics, screen PASS; `unit-doc validate` and `phase-lint`
  clean. Handoff to the owner as the external verifier; no PR was opened (the
  owner asked for the diff).

## Next

- Owner verdict on **PR #83** (`docs/70-skills-perf-ts` → `main`, commits
  `8a779ce`, `3d72472`, `0828b76`, `f413dbe`, 11 files, +1559/−0, `MERGEABLE`).
  The pre-push gate ran the full set locally and passed (catalog regen, 796 pass,
  typecheck).
- On approval: merge. The body carries `Closes #70`, so the issue closes on merge;
  nothing in this unit needs a second unit.
- The upstream items are already closed and are cited, never mutated.

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/70
- Upstream: `gtrabanco/agentic-workflow` `skills/performance-patterns` and
  `skills/typescript-patterns` (v5.0.1, `metadata.internal: true`), issues #870
  and #871, both closed 2026-12-08
- The audit this port draws its numbers from: issues #64, #65, #66, #67, #68, #69,
  #77 in this repository
- pi skill discovery: `node_modules/@earendil-works/pi-coding-agent/dist/core/skills.js`
  (`loadSkills`), `dist/config.js` (`CONFIG_DIR_NAME`), pi 1.8.0
- The workflow's skill screen: `skills/screen.mjs` in
  `@gtrabanco/agentic-workflow` (`SL-01`…`SL-08`)
