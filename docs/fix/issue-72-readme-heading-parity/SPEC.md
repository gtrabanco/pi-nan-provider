# Issue #72 — README EN↔ES heading parity guard

https://github.com/gtrabanco/pi-nan-provider/issues/72

Baseline: `main` @ `e57eb59` (tree clean, `main == origin/main`), `package.json`
**1.8.3** — unpublished (`npm view @gtrabanco/pi-nan-provider version` →
`1.8.2`), Bun 1.4.6 / ripgrep 15.2.0, `.githooks/pre-push` active
(`core.hooksPath=.githooks`). Baseline gates on that tree: `bun test` → **784
pass / 0 fail / 4477 expect / 59 files** (3.15 s), `bun run typecheck` → exit 0
(PE-001).

**State resolution (before acting): `empty` then `proceed`.** Issue #72's
minimal action was already applied on `origin/main` — `1e5c5fd` (_docs: sync
CONTRIBUTING, READMEs and AGENTS with the shipped behavior_, 2026-12-08)
replaced `rg -o "^#{2,4} .*"` with `rg -o "^#{2,4} "` in AGENTS.md rule 3 and in
the pre-push checklist, as an advisory folded into issue #77's correction batch.
So the fix had **no release note and no pin**, and the issue still reads `OPEN`.
The owner then chose the branch of the proposal that ships work: "selected
guard" → this unit adds the regression pin and the CHANGELOG entry, and the PR
closes #72.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #72"

- **S2** (live instruction): "Create the PR"

- **S3** (live instruction, selected option): "Add the guard test, then open the
  PR" — detail: "I build test/issue-72-readme-heading-parity.test.ts (RED
  first): asserts both READMEs share the same `^#{2,4} ` heading-level sequence
  AND that AGENTS.md documents the level-only form in rule 3 + the checklist,
  never the `.*` text form. Test-only, rides unreleased 1.8.3 (no version bump),
  CHANGELOG bullet alongside. PR body ends with `Closes #72`."

- **S4** (issue #72 §Acción mínima): "cambiar el comando del checklist a la forma
  de estructura (`rg -o \"^#{2,4} \"` sin el `.*` de texto), que es la que ya
  validan las unidades."

- **S5** (issue #72 §Consecuencia si no se corrige): "cualquier agente que
  ejecute el checklist literal ve un fallo en un cambio sano y elige mal — o
  ignora el checklist completo (perdiendo los controles de badge/peer/rango que
  sí pasan), o \"arregla\" el README des-traduciendo encabezados y rompiendo el
  espejo EN↔ES."

### Dispositions

- **S4 is already satisfied** in the tree (`1e5c5fd`); the unit adds the pin and
  the release note the fix never got. No `AGENTS.md` edit is made (PE-002).
- **S2 is the delivery step**: one PR from `test/72-readme-heading-parity` to
  `main`, body ending with `Closes #72`.

## Acceptance criteria

| id  | S#      | Criterion                                                                                                                                                                                 | Check                                                                                                                                                                                                                |
| :-- | :------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S3, S5  | The guard is not vacuous: it fails when either defect returns — rule 3 (or the checklist) back on the `.*` text form, or one heading level shifted between the mirrors.                   | mutation receipts in `## Evidence`: rule-3 revert → 2 fail, checklist revert → 2 fail, one ES heading `###`→`####` → 1 fail; the untouched copies → 4 pass                                                           |
| C2  | S3, S4  | The tree satisfies the rule: both READMEs carry the same heading-level sequence, and `AGENTS.md` documents the level-only form in rule 3 and in the checklist with no `.*` form anywhere. | `bun test test/issue-72-readme-heading-parity.test.ts` exits 0 with 4 pass / 0 fail; `rg -n 'rg -o "\^#\{2,4\} \.\*"' AGENTS.md` → no match (exit 1)                                                                 |
| C3  | S3      | Test-only: no `src/`, `scripts/`, README, `AGENTS.md` or `package.json` change.                                                                                                           | `git diff --name-only e57eb59` lists exactly `CHANGELOG.md`, `test/issue-72-readme-heading-parity.test.ts` (and `docs/LOGS.md` if the session entry rides the PR)                                                    |
| C4  | S3      | No version bump; the release note lands inside the in-flight `[1.8.3]` section.                                                                                                           | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git diff --name-only e57eb59 -- package.json` empty; `rg -n "issues/72" CHANGELOG.md` matches a line below `## [1.8.3]` and above `## [1.8.2]` |
| C5  | S1, S2  | Delivery: a PR against `main` whose body ends with `Closes #72`.                                                                                                                          | `gh pr view <n> --json body` ends with `Closes #72`; `gh pr view <n> --json headRefName` → `test/72-readme-heading-parity`                                                                                           |
| C6  | S1 (§6) | Differential: the base suite is unchanged apart from the new file.                                                                                                                        | base `e57eb59` archive → 784 pass / 0 fail / 4477 expect / 59 files; branch → 788 pass / 0 fail / 4483 expect / 60 files (+4 tests, +6 expects, +1 file); `bun run typecheck` exit 0 on both                         |

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                                                                                                      | source                                                                                                                                                   | freshness              | affected-decision-or-obligation       |
| :----- | :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :------------------------------------ |
| PE-001 | measurement    | Baseline gates on `e57eb59`: 784 pass / 0 fail / 4477 expect / 59 files (3.15 s), typecheck exit 0, `package.json` 1.8.3, npm latest 1.8.2                                                                                                                                                                 | `git archive e57eb59` copy in `/tmp` with `node_modules` symlinked, then `bun test` + `bun run typecheck`; `npm view @gtrabanco/pi-nan-provider version` | 2026-12-09 (this unit) | O5, O6, C6                            |
| PE-002 | pinned-code    | The fix is already in the tree: `AGENTS.md:1196` carries `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` and `AGENTS.md:1229` the checklist item in the same form; the retired `.*` form survives only as a quotation in `docs/fix/issue-77-test-suite-budget/external-verify.md:21` | `git blame -L 1190,1200 AGENTS.md` → `1e5c5fd`; `git show 1e5c5fd -- AGENTS.md`; `git grep -n -e 'rg -o "^#{2,4} \.\*"'`                                 | 2026-12-09 (this tree) | O1, O2, C2                            |
| PE-003 | measurement    | The documented command's semantics equal an in-process `^#{2,4} ` line scan: `rg -o "^#{2,4} " README.md` printed 26 level prefixes per file at `e57eb59`, and `diff <(...) <(...)` exits 0 on the pair                                                                                                    | `rg -c '^#{2,4} ' README.md README.es.md` → 26 / 26; `bash -c "$(sed -n 1196p AGENTS.md)"` → exit 0                                                      | 2026-12-09 (this tree) | O1, O6 (the test needs no subprocess) |
| PE-004 | measurement    | The guard detects the defect: three mutations of the fixture copies (rule 3 `.*`, checklist `.*`, one ES heading level shifted) each fail exactly the intended cases; restored copies pass 4 / 0                                                                                                           | `/tmp/nan72-red.*` fixture runs (`bun test test/issue-72-readme-heading-parity.test.ts`)                                                                 | 2026-12-09 (this unit) | O1, O2, C1                            |
| PE-005 | pinned-code    | This repo has no `docs/fix/_TEMPLATE/` and no fix-index/roadmap emitter (`docs/*` is gitignored apart from `docs/LOGS.md`); the docs carriers are this unit dir plus the `docs/LOGS.md` session entry                                                                                                      | `ls docs/fix/_TEMPLATE` → ENOENT; `.gitignore` (`docs/*` + `!docs/LOGS.md`); `gh issue #72` triage comment "este repo no tiene fix-index/roadmap"        | 2026-12-09 (this tree) | O4, C4                                |
| PE-006 | pinned-code    | The guard must scan `AGENTS.md` only: the retired form is quoted, correctly, as history in issue #77's external-verify record, so a repo-wide scan would flag a file that must not be rewritten                                                                                                            | `git grep -n -e 'rg -o "^#{2,4} \.\*"'` → the one external-verify row                                                                                    | 2026-12-09 (this tree) | O1, O2                                |
| PE-007 | pinned-code    | `.githooks/pre-push` is active (`core.hooksPath=.githooks`) and will run catalog regen + `bun test` + `bun run typecheck` on the code commit; the log-only commit skips the gate                                                                                                                           | `git config --get core.hooksPath`; `.githooks/pre-push`; `.githooks/log-only-push.sh`                                                                    | 2026-12-09 (this tree) | O5                                    |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phase `P1` = RED corpus (scratch fixtures), `P2` = the guard + release note, `P3` = gates, differential and delivery.

| obligation-id | authority-source        | affected-use-case-or-invariant                                                                                                              | phase | task                                                                                                                           | implementation-owner                                          | validator                                                                                                                                                                        | required-evidence      | status   |
| :------------ | :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :---- | :----------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :------- |
| O1            | S3, S5, PE-003, PE-004  | Invariant: the two READMEs carry the same heading-level sequence, and the guard fails when one side shifts a level                          | P1    | Prove the parity case RED on a mutated fixture copy before writing the repo file                                               | `/tmp/nan72-red.*` fixture                                    | `bun test test/issue-72-readme-heading-parity.test.ts` on the mutated copy → 1 fail with the parity case named; on the untouched copy → 4 pass                                   | `## Evidence` row (O1) | verified |
| O2            | S3, S4, PE-002, PE-006  | Rule: `AGENTS.md` documents the level-only form in rule 3 and in the checklist, and carries no `^#{2,4} .*` text form                       | P1    | Prove both documentation cases RED on mutated copies, then pin the real file                                                   | `test/issue-72-readme-heading-parity.test.ts`                 | the same test exits 0 with 4 pass / 0 fail on this tree; rule-3 revert → 2 fail, checklist revert → 2 fail; `rg -n 'rg -o "\^#\{2,4\} \.\*"' AGENTS.md` → no match (exit 1)      | `## Evidence` row (O2) | verified |
| O3            | S3                      | Scope bound: test-only — no `src/`, `scripts/`, README, `AGENTS.md` or `package.json` change                                                | P2    | Add the test file and the CHANGELOG bullet; touch nothing else                                                                 | `test/issue-72-readme-heading-parity.test.ts`, `CHANGELOG.md` | `git diff --name-only e57eb59` lists exactly `CHANGELOG.md` + the test file (+ `docs/LOGS.md` when the session entry rides the PR)                                               | `## Evidence` row (O3) | verified |
| O4            | S3, PE-005              | Constraint: no version bump; the release note goes inside the in-flight `[1.8.3]` section; docs carriers are this unit dir + `docs/LOGS.md` | P2    | Add the `CHANGELOG.md` entry under `## [1.8.3]`; leave `package.json` untouched; write this unit dir; append the session entry | `CHANGELOG.md`, this unit dir, `docs/LOGS.md`                 | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git diff --name-only e57eb59 -- package.json` empty; `rg -n "issues/72" CHANGELOG.md` matches inside 1.8.3 | `## Evidence` row (O4) | verified |
| O5            | S1 (§6), PE-001, PE-007 | Compatibility invariant: no existing expectation changes; the deterministic gates stay clean, including the pre-push gate                   | P3    | Run both gates in the foreground and let the active pre-push hook run them again                                               | `test/issue-72-readme-heading-parity.test.ts`                 | branch `bun test` exits 0 with 788 pass / 0 fail / 4483 expect / 60 files; `bun run typecheck` exit 0; base archive 784 / 0 / 4477 / 59 (the delta is exactly +4 / +6 / +1)      | `## Evidence` row (O5) | verified |
| O6            | S1, S2, PE-001          | Delivery: one PR from `test/72-readme-heading-parity` to `main`, body ending with `Closes #72`                                              | P3    | Push the branch and open the PR                                                                                                | `docs/fix/issue-72-readme-heading-parity/SPEC.md`             | `gh pr view <n> --json body,headRefName` → body ends with `Closes #72`, head `test/72-readme-heading-parity`                                                                     | `## Evidence` row (O6) | verified |

## Evidence

| date       | work                                 | proof                                                                                                                                                                                                                                                                               | checks   |
| :--------- | :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------- |
| 2026-12-09 | PE-001 baseline (`e57eb59` archive)  | `bun test` → 784 pass / 0 fail / 4477 expect / 59 files (3.15 s); `bun run typecheck` → exit 0; `package.json` 1.8.3; npm latest 1.8.2                                                                                                                                              | ok       |
| 2026-12-09 | O1/O2 RED receipts (scratch fixture) | untouched copies → 4 pass / 0 fail; rule-3 `.*` revert → **2 fail** (rule 3 + retired-form cases); checklist `.*` revert → **2 fail** (checklist + retired-form cases); one ES heading `###`→`####` → **1 fail** (parity case, `diff` shows `2c2`)                                  | ok       |
| 2026-12-09 | O2 GREEN on the real tree            | `bun test test/issue-72-readme-heading-parity.test.ts` → 4 pass / 0 fail / 6 expect                                                                                                                                                                                                 | ok       |
| 2026-12-09 | O2 validator (retired form absent)   | `rg -n 'rg -o "\^#\{2,4\} \.\*"' AGENTS.md` → no match (exit 1)                                                                                                                                                                                                                     | ok       |
| 2026-12-09 | O3 scope                             | `git diff --name-only e57eb59` → `CHANGELOG.md`, `docs/LOGS.md`, `test/issue-72-readme-heading-parity.test.ts` — no `src/`, `scripts/`, README, `AGENTS.md` or `package.json`                                                                                                       | ok       |
| 2026-12-09 | O4 release note                      | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git diff --name-only e57eb59 -- package.json` → 0 lines; `rg -n "issues/72" CHANGELOG.md` → line 170, between `## [1.8.3]` (line 8) and `## [1.8.2]` (line 247)                                               | ok       |
| 2026-12-09 | O5 gates                             | branch `bun test` → 788 pass / 0 fail / 4483 expect / 60 files (2.90 s); `bun run typecheck` → exit 0; base archive 784 / 0 / 4477 / 59; the active `.githooks/pre-push` re-ran catalog regen + suite + typecheck green on the code push, and skipped the gate on the log-only push | ok       |
| 2026-12-09 | O6 delivery                          | PR [#82](https://github.com/gtrabanco/pi-nan-provider/pull/82): `gh pr view 82 --json headRefName` → `test/72-readme-heading-parity`, base `main`, `MERGEABLE`; body's last non-empty line → `Closes #72`                                                                           | ok       |
| 2026-12-09 | Fixture recipe (reproducible)        | scratch copy: `cp AGENTS.md README.md README.es.md test/... /tmp/dir`; mutations — `sed -i 's                                                                                                                                                                                       | \^#{2,4} | \^#{2,4} .* | '`on the rule-3 line, the same on the checklist line, and`sed -i '0,/^### /s//#### /' README.es.md`; the scratch dirs were removed after the receipts (`/tmp/nan72-red._`, `/tmp/nan72-base._`) | ok  |

## Log

- 2026-12-09 — Intent resolved from state: issue #72 `OPEN` but already fixed on `origin/main` by `1e5c5fd` (zero pending commits, clean tree) → **`empty`**; reported with the search receipt; owner then chose the guard branch → **`proceed`**.
- 2026-12-09 — P1: the guard fixture was proven RED in `/tmp/nan72-red.*` against three mutations before the repo file was written (O1, O2). **Recorded deviation, not hidden**: the ledgers below were cut after that scratch proof but **before** the commit and before any ledger-driven status; the working tree held only the uncommitted test file at that moment.
- 2026-12-09 — P2: `test/issue-72-readme-heading-parity.test.ts` (4 cases, in-process, no subprocess, no network) and the `CHANGELOG.md` bullet under `[1.8.3]`; `AGENTS.md` untouched.
- 2026-12-09 — P3: `bun test` 788 pass / 0 fail / 4483 expect / 60 files (2.90 s), `bun run typecheck` exit 0, base-vs-branch delta exactly +4 tests / +6 expects / +1 file.
- 2026-12-09 — Delivery: commit `74b8c2d` (test + CHANGELOG) and `8706a34` (session entry) on `test/72-readme-heading-parity`; PR **#82** open against `main` (`MERGEABLE`), body ends with `Closes #72`. Every obligation flipped to `verified` only after its validator ran in the foreground; no self-approval, no merge.
- 2026-12-09 — Scratch removed after the receipts: `/tmp/nan72-red.*`, `/tmp/nan72-base.*`, the saved fixture backups and `/tmp/nan72-base-path`. The mutation recipe is recorded in `## Evidence` so the RED proof can be reproduced.
