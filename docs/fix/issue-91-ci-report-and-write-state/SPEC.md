# Issue #91 — CI: registry report via file (no bash/JS interpolation) + atomic writeState

https://github.com/gtrabanco/pi-nan-provider/issues/91 (audit run-1, `needs_validation` + two same-batch hardenings)

Baseline: `origin/main` @ `8992730`, `package.json` 1.9.2. Node 26.13.0 /
Bun 1.4.6; `node_modules/yaml` present (peer of an installed dependency).

**Release outcome (amended 2026-12-11).** This unit's three code commits
(`c647137`, `791cb91`, `ef0b5f5`) carry no `package.json` change; the release
line was moved by separate release commits the owner then collapsed into one
`1.9.3` entry. `npm view @gtrabanco/pi-nan-provider version` still answers
`1.9.2`, so `1.9.3` is the unpublished release this work ships inside, and per
the owner instruction S9 below it stays as it is — no further version change.

## Verbatim request (frozen)

- **S1** — owner instruction (verbatim): `Apply to this repository: triage and fix
  those that deserve to fix but understand the context before fix and check you
  haven't broke another different thing, if you have done, start the loop again
  until you fixed full symbol/related stuff`
- **S2** — issue §Tareas bullet 1: `Workflow: el step check escribe el informe a un
  fichero y ambos consumidores lo parsean desde el fichero (vía artifact entre jobs
  o stdin del step), eliminando la interpolación de L145 y el template literal de
  L81; el nombre de rama también se deriva del fichero, fuera del bash.`
- **S3** — bullet 2: `Test unitario que fija: scripts/prepare-sdk-update-pr.mjs solo
  aplica valores de bump con forma semver y falla cerrado ante cualquier otra cosa
  (hoy aplica dist-tags re-consultados por el propio script sin re-validación, L86).`
- **S4** — bullet 3: `writeState: escribir a fichero temporal + rename atómico (el
  merge y el fail-open quedan como están).`
- **S5** — bullet 4: `Borrar out/*.jsonl tras confirmar que no contienen datos reales.`
- **S6** — bullet 5: `Bump de versión en el mismo PR.`
- **S7** — issue §Criterios de aceptación 1: `Ningún valor derivado del registry
  llega a un contexto de bash o JS por interpolación de texto en el workflow.`
- **S8** — §Criterios de aceptación 2: `bun test ≤ 5 s, typecheck limpio.`
- **S9** — owner instruction (verbatim, 2026-12-11, amending S6): `Apply to this
  repository: issue #91 don't update version in package.json` — the version line
  is not touched by this unit; `1.9.3` (unpublished) already carries the work,
  and S6's "bump in the same PR" is satisfied by that release, never by a new
  patch.

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S2, S7 | The report travels as a file/artifact: no registry-derived value is text-interpolated into bash or a JS template literal in the workflow; the branch name is derived outside bash interpolation of report content | `rg -c '\{\{ needs\.check\.outputs\.report \}\}' .github/workflows/check-pi-sdk-versions.yml` prints nothing; `rg -n 'REPORT_EOF|report<<' .github/workflows/check-pi-sdk-versions.yml` prints nothing |
| C2 | S3 | `prepare-sdk-update-pr.mjs` applies only semver-shaped bump values and fails closed otherwise | `bun test test/issue-91-ci-report-and-write-state.test.ts` exits 0 (semver-accept + fail-closed groups) |
| C3 | S4 | `writeState` writes a temp file and renames it atomically; the read-merge and the fail-open read are untouched | the writeState group exits 0 (merge preserved, directory auto-created, crash-torn final state impossible: temp+rename) |
| C4 | S5 | `out/*.jsonl` fixtures are deleted after confirming they are synthetic | `ls out/` prints nothing |
| C5 | S6, S9 | The version is **not** touched by this unit, and the release that carries it is still the unpublished `1.9.3` | `git diff origin/main -- package.json` prints nothing; `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-11 per S9: the owner forbade a version change, and the three #91 commits touched no `package.json`; the pre-amendment "moves to the next free patch" wording is superseded and kept as history in the Log) |
| C6 | S8 | Gates clean and inside budget | `bun test` exits 0 ≤5 s; `bun run typecheck` exits 0 |

## Scope notes

- **D-91-01 — the transport is a workflow artifact, the parse is `fromFile()`.**
  The `check` job writes the report to `report.json` and uploads it; both
  consumers download it and read the file with `fs.readFileSync` inside their
  scripts (no text interpolation of report content anywhere — S7). The branch
  name is derived in the same `node -e` read (file → JSON → branch string) and
  only then exported via `GITHUB_OUTPUT`.
- **D-91-02 — `prepare-sdk-update-pr.mjs` gains `npmSemverShape(value)` and
  refuses anything outside `^\d+\.\d+\.\d+$` (fail closed).** The re-consulted
  dist-tag is the only value applied to `package.json`, so the guard sits at the
  write path. Exported for the unit test (deterministic import, no network in
  tests).
- **D-91-03 — `writeState` keeps merge + fail-open semantics verbatim** (S4:
  "el merge y el fail-open quedan como están"); only the write becomes
  temp-file + `renameSync` (same directory, so the rename is atomic on POSIX;
  `0o644` preserved as today's default). Crash-consistency: a torn write now
  tears the temp file, never the live state.
- **D-91-04 — the `out/*.jsonl` files are confirmed synthetic** (dummy rows with
  `request_id: "req-1"`, `"chatcmpl-x"`, `n:5` etc. — no session data) before
  deletion, per S5's "tras confirmar que no contienen datos reales".

## Tasks

- **P1** — RED corpus `test/issue-91-ci-report-and-write-state.test.ts`: semver
  gate (accept/reject), writeState temp+rename (merge, dir creation, no partial
  state) (validator: exits non-zero on the pre-change tree on the new groups)
- **P2** — `src/nan-state.ts`: temp + `renameSync` write (validator: writeState
  group green)
- **P3** — `scripts/prepare-sdk-update-pr.mjs`: semver shape gate + export
  (validator: semver groups green)
- **P4** — `.github/workflows/check-pi-sdk-versions.yml`: artifact transport,
  no report interpolation anywhere, branch from file (validator: C1 rg checks)
- **P5** — delete `out/*.jsonl` after the synthetic-content confirmation
  (validator: C4)

### Planning evidence

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | pinned-code | The interpolation sites are exactly: heredoc writer (L64-68, `REPORT_EOF` fence vulnerable to a matching line inside the JSON), `script: |` template literal at L81 (`${{ … report }}` inside backticks), guard branch derivation at L145-155 (`'${{ … report }}'` single-quoted bash), branch re-interpolation at L255/L269 (`"$BRANCH"`) | `.github/workflows/check-pi-sdk-versions.yml` | 2026-12-10 (this tree) | O1, C1 |
| PE-002 | pinned-code | `prepare-sdk-update-pr.mjs` applies `to = await npmLatest(name)` to package.json without re-validating its shape (L86-90, L96-102) | `scripts/prepare-sdk-update-pr.mjs` | 2026-12-10 | O2, C2 |
| PE-003 | pinned-code | `writeState` is read-merge-write with a direct `writeFileSync` — no temp, no rename, no lock (`src/nan-state.ts:44-48`); a torn write leaves invalid JSON and the documented fail-open `readState` returns `{}` (verifier probe 2026-12-10: torn file → `{}`) | `src/nan-state.ts` + probe | 2026-12-10 | O3, C3 |
| PE-004 | measurement | `out/*.jsonl` are synthetic dummy fixtures (233/24/49/78 bytes; `req-1`, `chatcmpl-x`, `n:5` rows; no session data); `out` is gitignored | `out/` listing + `.gitignore:5` | 2026-12-10 | O4, C4 |
| PE-005 | pinned-code | The workflow's two consumers (`issue` via github-script, `prepare-pr` guard via bash) read the report from `needs.check.outputs.report` today; artifact transfer requires `actions/upload-artifact@v4` / `download-artifact@v4` (the versions this repo already pins elsewhere, checked: only checkout/setup-node/setup-bun/github-script are pinned today — this is the first artifact use, versions adopted as the current major v4) | workflow file + `.github/` inventory | 2026-12-10 | O1 |
| PE-006 | measurement | `node_modules/yaml` is installed (peer of an installed dep) for the YAML smoke parse; the workflow's yaml has no CI runner locally, so the parse check is a local static gate only | `ls node_modules/yaml` | 2026-12-10 | O1 |
| PE-007 | measurement | The three code commits of this unit changed no `package.json` line (`git show --stat ef0b5f5 791cb91 c647137 -- package.json` → no path); the version movement came from the separate release commits `5021c78` (1.9.4) and `32cb351` (collapse back to 1.9.3); `npm view @gtrabanco/pi-nan-provider version` → `1.9.2`, so `1.9.3` is unpublished and already carries this work | git history + `npm view` | 2026-12-11 | O6, C5 |

### Obligations

| obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | S2, S7, PE-001, PE-005 | Failure state: no registry-derived value reaches a bash/JS context by text interpolation; the report travels as a file; the branch name is derived from the file outside bash | P4 | Rewrite the workflow's transport (artifact upload/download + `fromFile` reads) | `.github/workflows/check-pi-sdk-versions.yml` | `rg -c '\{\{ needs\.check\.outputs\.report \}\}' .github/workflows/check-pi-sdk-versions.yml` prints nothing (exit 1); `rg -n 'REPORT_EOF\|report<<' .github/workflows/check-pi-sdk-versions.yml` prints nothing; `node -e "require('yaml').parse(...)"` parses the file | `## Evidence` row (O1) | verified |
| O2 | S3, PE-002 | Failure state: `prepare-sdk-update-pr.mjs` applies only semver-shaped values and fails closed on anything else | P3 | Add + export `npmSemverShape`; gate the write path | `scripts/prepare-sdk-update-pr.mjs` | semver groups of `bun test ./test/issue-91-ci-report-and-write-state.test.ts` exit 0 (accept `1.2.3`/`0.0.1`, reject `latest`/`''`/`1.2.3-beta.1`/path chars) | `## Evidence` row (O2) | verified |
| O3 | S4, PE-003 | Invariant: `writeState` is crash-consistent (temp + rename) while merge, fail-open read, dir auto-creation and the exported surface stay verbatim | P2 | temp + `renameSync` in `src/nan-state.ts` | `src/nan-state.ts` | writeState groups exit 0 (merge patch, dir creation, temp-name absence after write, `test/compat.test.ts` still green) | `## Evidence` row (O3) | verified |
| O4 | S5, PE-004 | Cleanup: synthetic `out/*.jsonl` fixtures deleted after the content check | P5 | `rm out/*.jsonl` after confirmation | none | `ls out/` prints nothing | `## Evidence` row (O4) | verified |
| O5 | S1 (understanding: "check you haven't broke another different thing") | Regression: everything else keeps behaving — full suite + typecheck green in budget | P6 | Run the gates | none (constraint) | `bun test` exits 0 ≤5 s; `bun run typecheck` exits 0 | `## Evidence` row (O5) | verified |
| O6 | S6, S9, PE-007 | Release invariant: this unit leaves `package.json` untouched — `1.9.3` (unpublished, npm at `1.9.2`) already carries the work, and S9 forbids a version change (S6's "same PR" requirement is met by that release, not by a new patch) | P6 | No bump — keep `1.9.3` | `package.json` | `git diff origin/main -- package.json` prints nothing; `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-11 per S9; the earlier "bump with the #89 unit" task and its 1.9.3/1.9.4/1.9.5 validator are superseded and kept as history in the Log) | `## Evidence` row (O6) | verified |

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | O2/O3 — RED corpus | `bun test ./test/issue-91-ci-report-and-write-state.test.ts` on a `git archive 8992730` scratch tree + the corpus → **0 pass / 1 fail / 1 error** (the `npmSemverShape` export does not exist yet — the corpus cannot even load the module), scratch removed; green after: 7 pass / 0 fail | ok |
| 2026-12-10 | O2 — semver gate | accept group (`1.2.3`, `0.0.1`, `10.20.30`, `1.9.0`) and fail-closed group (13 values: `latest`, empty, `next`, `1.2.3-beta.1`, `1.2`, `v1.2.3`, `=1.2.3`, path traversal, shell metacharacters, backtick command substitution, a `REPORT_EOF` line, trailing space) all pass; the gate sits on BOTH `to` (registry answer) and `from` (package.json devDependency) | ok |
| 2026-12-10 | O3 — writeState | merge preserved (`writeState({mediaMcp:true})` then `{}` → `{mediaMcp:true}`), nested agent dir auto-created, no temp file survives a successful write, complete JSON on the live path after a rewrite, tab-indented trailing-newline shape unchanged; `test/compat.test.ts` green | ok |
| 2026-12-10 | O1 — workflow transport | `rg -c '\{\{ needs\.check\.outputs\.report \}\}' .github/workflows/check-pi-sdk-versions.yml` → no match (exit 1); `rg -n 'REPORT_EOF\|report<<'` → no match; `yaml.parse` succeeds; jobs `check,issue,prepare-pr`; `check` uploads `sdk-report` (`upload-artifact@v4`, `if-no-files-found: error`), `issue` and `prepare-pr` both download it and read the file inside node; the only cross-job output left is the boolean `updates`; the branch name is derived inside node from the file and exported via `GITHUB_OUTPUT` | ok |
| 2026-12-10 | O4 — out/ cleanup | contents confirmed synthetic before deletion (dummy rows: `req-1`, `chatcmpl-x`, `n:5`; 233/24/49/78 bytes; gitignored); `ls out/` → empty | ok |
| 2026-12-10 | O5/O6 — gates + version | `bun test` → 810 pass / 0 fail / 4609 expect / 63 files (3.02–3.03 s, budget 5 s); `bun run typecheck` → exit 0; `bun -e 'console.log(require("./package.json").version)'` → `1.9.3` (amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release; validator re-pointed and re-run green) | ok |
| 2026-12-11 | O6 — no-bump invariant (S9) | RED first: the pre-amendment ledger stated a bump requirement (C5 read "Version moves to the next free patch in the same PR", found at the time by `rg -c "moves to the next free patch" docs/fix/issue-91-ci-report-and-write-state/SPEC.md` → `1`), i.e. the stated rule contradicted the owner instruction. After the amendment: `git diff origin/main -- package.json` → no output; `bun -e 'console.log(require("./package.json").version)'` → `1.9.3`; `npm view @gtrabanco/pi-nan-provider version` → `1.9.2` (so 1.9.3 is still the unpublished release carrying the work); `git show --stat ef0b5f5 791cb91 c647137 -- package.json` → no `package.json` path (the code never moved the version); the normative rows `rg -c '^\| C5 \| S6, S9 \|'` → `1` and `rg -c '^\| O6 \| S6, S9, PE-007 \|'` → `1` (amended 2026-12-11 before handoff: the first cut asserted a whole-file count of `0` for the old phrase while this very row quoted it, so the check could not reproduce its own stated outcome — re-pointed at the two normative rows, the same defect class #90's C4 fixed) | ok |

## Log

- 2026-12-10 — Unit dir cut after triage (all four findings of #91 re-proven:
  interpolation sites read at the cited lines, torn-write probe returned `{}`,
  `out/` fixtures confirmed synthetic). Ledgers frozen before implementation.
- 2026-12-10 — P1: corpus RED on `8992730` (module-load error on the missing
  export — the semver gate did not exist).
- 2026-12-10 — P2/P3/P4/P5: temp+rename write, semver gate on both sides of the
  bump, artifact transport with zero report interpolation, synthetic fixtures
  removed. YAML parse-verified locally (no workflow runner in this clone).
- 2026-12-11 — S9 amendment: the owner forbade a version change
  (`don't update version in package.json`). C5/O6 re-pointed from "moves to the
  next free patch" to the no-bump invariant, with the version history recorded
  in PE-007; the earlier wording (S6 as a bump requirement, and the
  1.9.3/1.9.4/1.9.5 validator re-pointings) is kept as history here rather than
  rewritten. Same amendment applied to the sibling ledger that inherited the
  rule, `docs/fix/issue-89-minted-id-collision/SPEC.md` (C6/O5). No code, test
  or `package.json` line was touched by this amendment.
