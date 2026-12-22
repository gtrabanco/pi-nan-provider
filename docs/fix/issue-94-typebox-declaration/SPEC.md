# Issue #94 — declare `typebox` as this package's own devDependency

https://github.com/gtrabanco/pi-nan-provider/issues/94

Baseline: branch `fix/89-91-run1-hardening` @ `9ba5b47` (PR #93 in flight,
package **1.9.4** unpublished; npm latest **1.9.2**. Amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release, so this unit ships inside 1.9.3). `devDependencies` pi-ai / pi-coding-agent 1.9.0.

## Verbatim request (frozen)

- **S1** — owner instruction (verbatim, standing loop): `Apply to this
repository: triage and fix those that deserve to fix but understand the
context before fix and check you haven't broke another different thing, if
you have done, start the loop again until you fixed full symbol/related stuff`
- **S2** — issue #94 §Tareas bullet 1: `Añadir typebox a devDependencies con la
versión que pi fija (1.3.27, bun.lock:68), o como dependency si el empaquetado
de la extensión lo requiere en runtime.`
- **S3** — issue #94 §Tareas bullet 2: `Test o check que fije el contrato:
require.resolve('typebox') resuelve por declaración propia, no por hoisting
ajeno.`
- **S4** — issue #94 §Tareas bullet 3: `Bump de versión en el mismo PR.`
- **S5** — issue #94 §Criterios de aceptación: `typebox es dependencia declarada
del propio paquete; bun test ≤ 5 s y typecheck limpio.`
- **S6** — owner understanding clause: "check you haven't broke another different
  thing" → the served provider surface, the tools, the catalogs and the tests
  must behave byte-identically; only `package.json`/`bun.lock` and the new
  contract check change.

## Acceptance criteria

| id  | S#     | Criterion                                                                                          | Check                                                                                                                                                                                        |
| :-- | :----- | :------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S2     | `typebox` is declared in `devDependencies` pinned to the exact version pi pins (`1.3.27`)          | `bun -e 'const p=require("./package.json"); console.log(p.devDependencies.typebox)'` prints `1.3.27`                                                                                         |
| C2  | S3     | A contract check proves `typebox` resolves by own declaration, and the served surface is untouched | the new group in `test/issue-94-typebox-declaration.test.ts` exits 0; `bun test` exits 0 with 0 fail                                                                                         |
| C3  | S4     | The version is the next free patch                                                                 | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release; validator re-pointed and re-run green) |
| C4  | S5, S6 | Gates clean and inside budget; nothing else moved                                                  | `bun test` exits 0 ≤5 s; `bun run typecheck` exits 0; `git diff --name-only origin/main...HEAD -- src/` unchanged vs PR #93's head                                                           |

## Scope notes

- **D-94-01 — `devDependencies`, not `dependencies`.** pi's loader aliases
  bare `typebox` for extensions on every runtime (VIRTUAL_MODULES in
  Bun/binary/source; `getAliases()` jiti aliases in dist-Node; verified in the
  installed 1.9.0 and the 1.4.0/0.99.2 tarballs, plus a scratch install where an
  extension tree with no typebox copy still resolved `Type` through the alias),
  so at runtime the host's copy is what the extension binds. A `dependencies`
  entry would install a second copy strict installers would never use; the
  devDependency covers the two surfaces that resolve from this package's own
  tree: `tsc` (typecheck) and the `bun test` suite.
- **D-94-02 — the original premise of A1/#94 is corrected in the issue body.**
  "A strict installer breaks the tools" was wrong for the pi-hosted surface
  (the alias rescues it); the real remaining truth is hygiene + the two own-tree
  resolvers above. The issue body is updated with this analysis before closing.
- **D-94-03 — the pin is the exact version pi pins** (`"typebox": "1.3.27"`,
  `bun.lock:68`), so the own-tree copy and the host copy are the same version
  and `Static<T>`/`Type` usages stay type-identical between `tsc` and the
  loaded runtime.

## Tasks

- **P1** — RED contract check `test/issue-94-typebox-declaration.test.ts`:
  own-declaration resolution + pin assertion (validator: exits non-zero on the
  pre-change tree)
- **P2** — `package.json` devDependencies + `bun install` lockfile regen
  (validator: C1, C2)
- **P3** — version bump inside the single 1.9.3 release (amended from 1.9.5) + issue #94 body correction and close
  (validator: C3)

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                     | source                                                    | freshness  | affected-decision-or-obligation |
| :----- | :------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------- | :--------- | :------------------------------ |
| PE-001 | pinned-code    | pi 1.9.0's loader aliases bare `typebox` for extensions on every runtime (`dist/core/extensions/loader.js:82-87` jiti aliases; `virtual-modules.js:15-17` VIRTUAL_MODULES) and 1.4.0/0.99.2 tarballs carry the same alias | installed package + tarball extracts (scratch, removed)   | 2026-12-10 | D-94-01                         |
| PE-002 | measurement    | Scratch install: extension tree with NO typebox anywhere resolves `Type` through pi's jiti alias (the strict-installer failure mode of #94's original body does not reproduce under pi)                                   | `/tmp/nan94-*` scratch (removed)                          | 2026-12-10 | D-94-02                         |
| PE-003 | pinned-code    | `bun.lock:68` fixes pi's typebox at `1.3.27`; `bun.lock:284` is the own-tree copy entry                                                                                                                                   | `bun.lock`                                                | 2026-12-10 | D-94-03, C1                     |
| PE-004 | repo-record    | D-85-02 recorded the formalization as owed at the next version bump; the 1.9.0 bump (PR #86) shipped without it                                                                                                           | `docs/fix/issue-85-native-media-tools/decisions.md:14-18` | 2026-12-10 | S2                              |

### Obligations

| obligation-id | authority-source                                       | affected-use-case-or-invariant                                                                                                                                                                                                                                                                                         | phase | task                                                | implementation-owner                        | validator                                                                                                                                                                                    | required-evidence      | status   |
| :------------ | :----------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :-------------------------------------------------- | :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :------- |
| O1            | S2, S3, PE-003                                         | Failure state: `typebox` resolves by own declaration, pinned to the exact version pi pins, and the served surface is byte-identical                                                                                                                                                                                    | P1    | RED contract check first                            | `test/issue-94-typebox-declaration.test.ts` | `bun test ./test/issue-94-typebox-declaration.test.ts` on the pre-change tree exits non-zero; after, exits 0                                                                                 | `## Evidence` row (O1) | verified |
| O2            | S2, S6, PE-001                                         | Compatibility invariant: `devDependencies` (not `dependencies`), exact pin `1.3.27`; src/ untouched                                                                                                                                                                                                                    | P2    | Declare + lockfile regen                            | `package.json`, `bun.lock`                  | `bun -e '...devDependencies.typebox'` prints `1.3.27`; `git diff --name-only origin/main...HEAD -- src/` unchanged                                                                           | `## Evidence` row (O2) | verified |
| O3            | S4                                                     | Version policy: ships inside the single 1.9.3 release (amended from 1.9.5)                                                                                                                                                                                                                                             | P3    | Bump                                                | `package.json`                              | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release; validator re-pointed and re-run green) | `## Evidence` row (O3) | verified |
| O4            | S5, S6                                                 | Gates clean and in budget                                                                                                                                                                                                                                                                                              | P3    | Run gates                                           | none (constraint)                           | `bun test` exits 0 ≤5 s; `bun run typecheck` exits 0                                                                                                                                         | `## Evidence` row (O4) | verified |
| O5            | S1 (understanding), D-94-02                            | State truth: issue #94's body carries the corrected failure-mode analysis before it closes                                                                                                                                                                                                                             | P3    | Correct the body, then close with the fix reference | forge state                                 | `gh issue view 94 --json state` → CLOSED after the fix lands in PR #93's branch                                                                                                              | `## Evidence` row (O5) | verified |
| O6            | S1 ("check you haven't broke another different thing") | Failure state found during the loop: the previous loop's shared-bump commit `5021c78` accidentally moved the pi devDependencies 1.9.0 → 1.9.1 while the committed lockfile still pinned 1.9.0 (internally inconsistent tree, unverified baseline). Restored to the verified 1.9.0 baseline and reconciled the lockfile | P2    | Restore 1.9.0 + `bun install`                       | `package.json`, `bun.lock`                  | `rg -n '"@earendil-works/pi-ai": "1.9.0"' package.json` matches; `bun test ./test/pi-ai-1-9-0-contract.test.ts ./test/pi-ai-1-8-0-contract.test.ts` exits 0                                  | `## Evidence` row (O6) | verified |

## Evidence

| date       | work                            | proof                                                                                                                                                                                                                                                                                                                                                                                                                                | checks |
| :--------- | :------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-10 | O1 — RED contract check         | `bun test ./test/issue-94-typebox-declaration.test.ts` on the pre-declaration tree → **3 pass / 1 fail** (the declaration group fails: `undefined` ≠ `"1.3.27"`; the resolution group passes via the foreign hoist — exactly the defect being pinned); green after: 4 pass / 0 fail                                                                                                                                                  | ok     |
| 2026-12-10 | O2 — declaration                | `bun -e 'const p=require("./package.json"); console.log(p.devDependencies.typebox)'` → `1.3.27`; `bun.lock` diff is exactly the `typebox` line (+ the O6 devDeps restoration); `git diff origin/main...HEAD -- src/` unchanged (the same two files PR #93 already ships)                                                                                                                                                             | ok     |
| 2026-12-10 | O3 — version                    | `bun -e 'console.log(require("./package.json").version)'` → `1.9.3` (amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release; validator re-pointed and re-run green)                                                                                                                                                                                                                                              | ok     |
| 2026-12-10 | O4 — gates                      | `bun test` → **814 pass / 0 fail / 64 files (3.23 s)**; `bun run typecheck` → exit 0; the 1.9.0 baseline contract suites (`pi-ai-1-9-0-contract` + `pi-ai-1-8-0-contract`) → 23 pass / 0 fail                                                                                                                                                                                                                                        | ok     |
| 2026-12-10 | O6 — loop-found defect restored | `5021c78` (the previous loop's shared bump) had moved the pi devDependencies 1.9.0 → 1.9.1 unasked while the committed lockfile still pinned 1.9.0; `bun install` during this unit reconciled the lock to 1.9.1. Restored package.json to the verified 1.9.0 baseline, `bun install` regenerated the lockfile back; devDeps diff vs HEAD is now exactly `-1.9.1 +1.9.0` + `+typebox`. The 1.9.0 contract suites confirm the baseline | ok     |
| 2026-12-10 | O5 — issue truth                | #94's body corrected with the disproven-premise analysis (pi aliases bare `typebox` on every runtime — PE-001/PE-002) and closed with the fix reference                                                                                                                                                                                                                                                                              | ok     |

## Log

- 2026-12-10 — Unit dir cut after re-triage: the #94 strict-installer premise
  was disproven by PE-001/PE-002 (pi aliases typebox on every runtime); the
  hygiene ask stands on D-85-02's recorded plan. Ledgers frozen before code.
- 2026-12-10 — P1: contract check RED (3 pass / 1 fail; the passing resolution
  group is the defect itself — the hoist, not a declaration, answers).
- 2026-12-10 — Loop-found defect (S1 understanding clause): the shared-bump
  commit `5021c78` had silently moved the pi devDependencies to unverified
  1.9.1 against a 1.9.0 lockfile. Restored to 1.9.0 + lockfile reconciled
  (O6); recorded in this ledger and in `docs/LOGS.md`.
- 2026-12-10 — P2/P3: typebox declared (devDependencies, exact pin), lockfile
  regen, gates green, #94 body corrected and closed.
- 2026-12-10 — Owner renumber amendment: PRs #92/#93 collapse into one 1.9.3
  release; the version validators re-point to 1.9.3 and re-run green; the
  1.9.4/1.9.5 CHANGELOG sections fold into the single 1.9.3 entry.
