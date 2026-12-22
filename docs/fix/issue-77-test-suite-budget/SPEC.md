# Issue #77 — test-suite budget + log-only pre-push gate

https://github.com/gtrabanco/pi-nan-provider/issues/77

Baseline: `main` @ `33ef131` (PR #76 merged, tree clean), `package.json` 1.8.3
(unreleased — npm serves 1.8.2), `devDependencies` pinned to pi 1.8.0 / pi-ai
1.8.0, Bun 1.4.6.

This unit applies issue #77 (the suite must stop costing ~68 s per run, with the
budget rule recorded in `AGENTS.md`) and the owner's addendum (S2): the local
pre-push gate skips its checks when the pushed range only touches the session
log, because a `/log-session` push cannot change code.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #77"

- **S2** (live instruction): "Y que los tests al hacer git push solo se ejecuten
  si ha cambiado el código, no hace falta correr tests si se hace un
  `/log-session` y solo estoy subiendo el log"

- **S3** (issue #77 §Criterios de aceptación propuestos, verbatim):
  1. "`bun test` → 0 fail y wall ≤ 5 s en foreground."
  2. "`bun run typecheck` sigue en exit 0."
  3. "Ningún corpus de fallo congelado eliminado: la lista de guardas de arriba
     sigue en verde (RED→GREEN verificable)."
  4. "La regla del presupuesto vive en AGENTS.md con la cláusula de excepción
     motivada."
  5. "Diferencial: los suites tocados conservan sus expectativas originales
     (solo cambia el setup/tiempo)."

- **S4** (issue #77 §Qué NO se puede eliminar, verbatim): "Los **corpora de
  fallo congelados** (reproducers RED→GREEN): issue #2 (stream truncado), #3
  (overflow), #16 (thinking map), #21/#63 (reasoning-only), #35/#49
  (debug/attempts), #52 (tool-call ids), #58 (mid-convo)." — "Los **contract
  pins de pi-ai** (`pi-ai-1-*-contract`, `pi-ai-1-8-0-contract`) — son la red
  que avisa cuando pi actualiza mecanismos." — "El **diferencial base-vs-change**
  de las unidades vivas (issue #64/#65 harnesses)." — "Optimizar **sí**; cambiar
  expectativas para que pasen, **nunca**."

- **S5** (issue #77 §Propuesta de la regla, verbatim):

  ```md
  ## Test-suite budget

  `bun test` completo debe terminar en ≤ 5 s (medido en foreground, sin carga
  excepcional). Nueva aserción que lo rompa: optimiza el setup o pide una
  excepción motivada al owner — nunca elimines un reproducer de fallo congelado
  para cumplir el presupuesto.
  ```

- **S6** (issue #77 §Gate de pre-push, verbatim): "Se está añadiendo un hook
  local `.githooks/pre-push` … que corre los checks deterministas de CI en local
  y **bloquea el push** si fallan — ojo: con la suite a 68 s, cada push costará
  ~1 minuto hasta que esta issue baje el tiempo."

## Assumptions (stated, not requested)

- **A-01** — S2's "solo si ha cambiado el código" is implemented as a strict
  whitelist of log paths (`docs/LOGS.md`, `.agentic-workflow/journal/**`).
  Everything else — README, CHANGELOG, `AGENTS.md`, any file under `src/`,
  `test/`, `scripts/`, `.githooks/` — keeps the full gate. A whitelist is the
  conservative direction: an unknown path runs the tests.
- **A-02** — The parallel runner is opt-in through the documented command
  (`bun run test`), never through `bunfig.toml`: measured, Bun 1.4.6 accepts
  `[test] parallel` and silently ignores it (PE-004). `bun test` keeps working
  serially for a single-file debug run.
  _(Superseded 2026-12-08 by the P3 measurement — external-verify blocker 4: no
  parallel command ships, `package.json` was never changed, `bun run test` runs
  serial `bun test`, and AGENTS.md §Test-suite budget says to keep it that way.
  The rest of the assumption — `bunfig.toml [test] parallel` is ignored — still
  holds.)_
- **A-03** — No version bump: issue #77 rides in the still-unreleased 1.8.3, the
  same disposition issue #63 took (`npm view` → 1.8.2).
- **A-04** — The sidecar files are bounded evidence, not an archive: keeping the
  newest ~90 % of the cap after a compaction is acceptable and documented,
  because it is what makes the append O(1) amortized instead of O(file) per
  record. No row field changes (S4).

## Acceptance criteria

| id  | S#                           | Criterion                                                                                                                                                                                                                        | Check                                                                                                                                                                                               |
| :-- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S3.1                     | The suite is green and its wall time is measured against the budget in the foreground: every cut-time test still runs (746 at cut, 767 at the recheck), 0 fail, and the wall is ≤ 5 s with the documented command.               | `bun test` exits 0 with `767 pass / 0 fail` and a reported wall ≤ 5 s (best of 3 runs, foreground)                                                                                                  |
| C2  | S3.2                         | Typecheck stays clean.                                                                                                                                                                                                           | `bun run typecheck` exits 0                                                                                                                                                                         |
| C3  | S3.3, S4                     | No frozen-failure corpus or contract pin is removed or edited; `test/` gains files, loses none.                                                                                                                                  | `git diff --name-status 33ef131 -- test/` lists only `A`/`M` rows for the new issue-77 suites; `bun test` still reports 746+ tests and 0 fail                                                       |
| C4  | S1, S4                       | The three bounded sidecars stop rewriting themselves on every record: after reaching the cap, a full 50k-line file compacts once per ~10 % of the cap, not once per append; the hard cap and the newest-row contract still hold. | `bun test test/issue-77-sidecar-compaction.test.ts` exits 0 (plan arithmetic + real-fs row/oldest-row observables)                                                                                  |
| C5  | S3.5, S4                     | The three sinks keep their existing public contract and their existing suites are byte-identical and green (no expectation edited).                                                                                              | `git diff 33ef131 -- test/issue-35-s11-response-rays.test.ts test/issue-49-http-attempts.test.ts test/issue-58-mid-convo-system.test.ts` prints nothing; `bun test` exits 0                         |
| C6  | S1 (triage §Sospechas 1), S4 | The suite never writes evidence rows into the developer's real agent dir: the preloaded isolation points `PI_CODING_AGENT_DIR` at a per-process temp dir, and a full suite run leaves the real sidecar files untouched.          | `bun test test/issue-77-agent-dir-isolation.test.ts` exits 0; the suite-run receipt records the real sidecars' byte sizes unchanged                                                                 |
| C7  | S2                           | A push whose changed paths are all log paths skips catalog regeneration, tests and typecheck, and exits 0 with a visible skip notice.                                                                                            | `bun test test/issue-77-pre-push-log-only.test.ts` exits 0, `log-only push skips the gate` group (scratch git repo, real hook invocation)                                                           |
| C8  | S2                           | Any non-log path in the pushed range runs the full gate; an undecidable range (new remote branch, unknown remote sha, deleted-only ref) runs the full gate.                                                                      | same file, `non-log push runs the gate` + `undecidable range runs the gate` groups                                                                                                                  |
| C9  | S3.4, S2                     | `AGENTS.md` carries the test-suite budget rule (S5 text with the motivated-exception clause), the log-only gate rule and the log-path list; both README mirrors document the new commands and stay heading-aligned.              | `rg -n "Test-suite budget\|log-only" AGENTS.md` matches; `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` prints nothing (issue #72: heading text differs by translation)      |
| C10 | S3.5, S6                     | Differential: the serial command and the full gate path keep their previous behaviour — a code-changing push still runs catalog + tests + typecheck, and `bun test` serial still passes; the sidecar record shape is unchanged.  | `bun test` exit 0 (serial); `bun test test/issue-77-pre-push-log-only.test.ts` `code push runs the full gate` group; the sink differential writes byte-identical row shapes against the base commit |

## Scope notes

- **The cost was not in the test bodies.** Base measurement: 746 pass / 71.9 s
  wall, `user 12.6 s + sys 13.7 s`; per-file durations sum to 69.8 s and the top
  three files (`larger-models`, `pi-ai-1-5-1-contract`, `issue-16`) hold 60 %.
  Isolating the agent dir turns `larger-models` from 20.2 s into 0.3–3.2 s, which
  is the signature of the sidecar sink, not of the assertions (PE-001…PE-003).
- **The compaction bug is a product bug, not a test-only one.** Every real
  session pays it once its attempts sidecar reaches 50 000 lines: measured
  253–1003 ms _per record_ on the maintainer's file. The fix belongs to `src/`.
- **The parallel runner is a command, not a config file** (A-02, PE-004;
  superseded 2026-12-08 — no parallel command ships, the documented command is
  serial `bun test`, see the A-02 note).
- **Nothing here touches a frozen corpus.** No test expectation is edited; the
  new suites are additive.

## Evidence

| date       | work                                                                  | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | checks |
| :--------- | :-------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-08 | PE-001 baseline (pre-change)                                          | tree at `33ef131`: `bun test` → **746 pass / 0 fail / 4087 expect / 54 files**, wall **71.90 s** (`user 12.6 s + sys 13.7 s`); per-file durations sum 69.75 s (`larger-models` 20.17 s, `pi-ai-1-5-1-contract` 12.18 s, `issue-16` 9.80 s); host load 18.7 on 6 cores                                                                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | O4 RED receipt                                                        | the compaction corpus run against a **shim over the base sinks** (`git archive 33ef131` + a `sidecarCompactionPlan` returning the base arithmetic): **4 pass / 4 fail** — plan `50 000 → 50 000` instead of `45 000`, and the 11th record with cap 10 kept 10 rows starting at 2 instead of 9 rows starting at 3; the pre-existing cap/newest invariants stayed green                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | O6 RED receipt                                                        | base tree, one wire suite (`bun test test/issue-4-token-usage.test.ts`): the developer's real `~/.pi/agent/nan-http-attempts.jsonl` **changed** (27 111 462 → 27 110 903 bytes, mtime moved 1796755975 → 1796755981) — the suite wrote fake evidence into real evidence                                                                                                                                                                                                                                                                                                                                                           | ok     |
| 2026-12-08 | O7, O8 RED receipt                                                    | base hook: the two `log-only push skips the gate` cases **fail** (the gate ran and exited non-zero) while the five gate-expected cases pass — the corpus measures the requested property, not the harness                                                                                                                                                                                                                                                                                                                                                                                                                         | ok     |
| 2026-12-08 | O4, O5                                                                | `bun test test/issue-77-sidecar-compaction.test.ts` → **8 pass / 0 fail**; the three existing sink suites → **45 pass / 0 fail**; `git diff 33ef131 -- test/issue-35-s11-response-rays.test.ts test/issue-49-http-attempts.test.ts test/issue-58-mid-convo-system.test.ts` prints nothing                                                                                                                                                                                                                                                                                                                                         | ok     |
| 2026-12-08 | O6                                                                    | `bun test test/issue-77-agent-dir-isolation.test.ts` → **5 pass / 0 fail** (temp dir, pi resolves through it, cleanup-delete stays inside, removable, and a child-process provider turn lands in the isolation); a full suite run left `nan-http-attempts.jsonl` at **45 449 lines before and after**                                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | O7, O8                                                                | `bun test test/issue-77-pre-push-log-only.test.ts` → **7 pass / 0 fail**; the real hook on this repository with the log range `f8ef09e..80dd2b3` printed `pre-push: log-only push — skipping the catalog check, tests and typecheck.` and exited 0; `.githooks/log-only-push.sh` on a code range (`8b5591f..f8ef09e`) exited 1                                                                                                                                                                                                                                                                                                    | ok     |
| 2026-12-08 | O10 differential                                                      | base-vs-change sidecar differential (same records, cap 100, all three sinks) → `diff -r` **IDENTICAL**; `bun test` serial → 766 pass / 0 fail; the `code push runs the full gate` case is green                                                                                                                                                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-08 | O1 budget (**open**)                                                  | `bun test` best of 6 runs across two windows → **6.23 s** (8.01 / 7.63 / 7.69 at load ~7.5, then 6.59 / 6.23 / 6.24 at load ~5.7), 766 pass / 0 fail, 6 cores shared with other work; `bun test --parallel` → 13.2–15.7 s (module reload per file); the issue's target is **5 s → not met**, and the series tracks the host load rather than the suite                                                                                                                                                                                                                                                                            | open   |
| 2026-12-08 | O2, O3                                                                | `bun test` → **766 pass / 0 fail / 4393 expect / 57 files** (746 + 20 new); `bun run typecheck` exit 0; `git diff --name-status 33ef131 -- test/` lists only five `A` rows                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-08 | O9, O11                                                               | `rg -c "Test-suite budget" AGENTS.md` → `1`; `rg -c "log-only" AGENTS.md` → `2`; README heading levels aligned (`diff` empty); `package.json` prints `1.8.3`; no `1.8.4` in package/CHANGELOG/READMEs/AGENTS; `[1.8.3]` carries `issues/77` × 1                                                                                                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-08 | O12                                                                   | the ten frozen guard suites: `git diff 33ef131 -- …` → **0 lines**; full suite 0 fail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | catalog idempotence                                                   | `bun run generate-models` → exit 0; the diff is the `generated …` header line and `fetchedAt:`, which the hook ignores                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ok     |
| 2026-12-08 | external-verify correction — blocker 1 (RED)                          | scratch copy of head with `REAL_AGENT_DIR` redirected plus a foreign writer appending every 50 ms: the size/mtime assertion → **4 pass / 1 fail** at `test/issue-77-agent-dir-isolation.test.ts:99` — the check races a writer the suite does not own                                                                                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | external-verify correction — blocker 1 (GREEN)                        | the same scratch conditions with the canary corpus → **5 pass / 0 fail** while 39 foreign rows landed in the redirected real dir; live corpus `5 pass / 0 fail`; full suite `767 pass / 0 fail`                                                                                                                                                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-08 | external-verify correction — blocker 2                                | `CONTRIBUTING.md` §Pre-push gate now states the log-only skip and no longer claims “every push pays ~68 s”; the gate itself re-verified: log-only range → skip notice + exit 0, code range → exit 1                                                                                                                                                                                                                                                                                                                                                                                                                               | ok     |
| 2026-12-08 | external-verify correction — blocker 4                                | supersession recorded where each stale claim lives (`decisions.md` decision row, `SPEC.md` A-02 and scope note, `planning-obligations.md` Notes); `rg -n "bun test --parallel" docs/fix/issue-77-test-suite-budget/` now shows every hit carrying its supersession                                                                                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-08 | external-verify correction — advisory (manual hook run)               | held-open pty probe: base `33ef131` exits in 0.04 s, HEAD `a41b170` **BLOCKED** in `cat`, working tree exits in 0.02 s; new corpus case `an empty ref list … runs the gate` green → hook corpus **8 pass / 0 fail**                                                                                                                                                                                                                                                                                                                                                                                                               | ok     |
| 2026-12-08 | external-verify correction — advisories                               | AGENTS README heading check compares levels only and passes; both READMEs carry the #77 Features row plus the gate/budget note; `src/jsonl-sink.ts` compaction prose corrected (5 000 free appends, the 5 001st triggers the next); `src/mid-convo-system.ts` keeps its issue #35 S11 cross-reference                                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-08 | correction-batch gates                                                | `bun test` → **767 pass / 0 fail** (9.3 s, load ~7); `bun run typecheck` exit 0; O5/O12 diffs 0 lines; O10 row-shape differential base vs head **IDENTICAL** (cap 3 + 7 records, all three sinks)                                                                                                                                                                                                                                                                                                                                                                                                                                 | ok     |
| 2026-12-08 | O1 budget (**fixed**, owner instruction)                              | root cause of the overrun: the host's global `commit.gpgsign` charged **424 ms** per fixture commit in the hook corpus against **13 ms** with `--no-gpg-sign` at the same load ~1.0 — seven commits ≈ 2.9 s of signatures no assertion reads (and a locked key would have failed the corpus outright). With the flag: hook corpus **8 pass / 0 fail in 0.44 s** (was 4.61 s) and `bun test` → **767 pass / 0 fail in 2.99 / 2.99 / 3.14 s** (best of 3, foreground, load ~1.7). The corpus's ranges, paths, hook invocations and assertions are unchanged, so O2's five `A` rows still hold and the ≤ 5 s rule is met with margin | ok     |
| 2026-12-08 | O2, C1 ledger text (fixed)                                            | the `746 pass` literals in O2's invariant + validator and in C1 are rewritten count-independently (“the count only grows”, 746 → 767) so a literal re-run reproduces the row instead of naming a number the suite outgrew; statuses untouched                                                                                                                                                                                                                                                                                                                                                                                     | ok     |
| 2026-12-08 | protection ledger (fixed)                                             | a `SUPERSEDES` row now carries the isolation test's real property (canary attribution) next to the frozen “byte- and mtime-identical” row, which stays as a dated record                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-11 | O1 budget (quiet-window re-measurement, #90 correction batch 2 / O10) | after the O8 timeout correction (the #77 child-process case's explicit 60 s ceiling) the wall reproduces under the rule's own condition — foreground, load ≤ 2: best of 6 runs **2.99–3.40 s** (3.40/3.17/3.18 at load 0.4–1.0; 3.16/2.99/3.15 at load 0.8–1.5), 859 pass / 0 fail each, `user` 3.6 s. Under load 12–28 the wall reads 8.1–19.2 s — the series tracks the host load, exactly as the 2026-12-08 series did; the rule's "without exceptional load" condition is what bounds the measurement                                                                                                                         | ok     |
| 2026-12-08 | ledgers versioned (fixed)                                             | `git add -f docs/fix/issue-77-test-suite-budget/` — the five unit ledgers plus this receipt are tracked, so a fresh clone can audit the verdict; `.gitignore` records the escape hatch (issue-35 precedent)                                                                                                                                                                                                                                                                                                                                                                                                                       | ok     |

## Log

- 2026-12-08 — Intent resolved from state (`continue`); ledgers cut before code
  (`SPEC.md`, `planning-evidence.md` PE-001…PE-011, `planning-obligations.md`
  O1…O12, `decisions.md` with the three path-protection records).
- 2026-12-08 — RED corpus written and proven RED twice for the sink fix (missing
  module, then 4 failures against a shim over the base sinks), once for the
  isolation (the base tree rewrites the real sidecar) and once for the hook (the
  two log-only cases).
- 2026-12-08 — P2: `src/jsonl-sink.ts` (new) + the three sink delegations;
  `test/agent-dir-isolation.ts` + `bunfig.toml`; `.githooks/log-only-push.sh` +
  the hook prelude.
- 2026-12-08 — P3 measurement changed one decision: `bun test --parallel` was
  measured **slower** than serial on this host (16.1 s vs 7.8 s; `--parallel`
  implies `--isolate`), and `[test] parallel` in `bunfig.toml` is ignored by Bun
  1.4.6, so the documented command stays `bun test` and the `package.json` script
  was reverted. AGENTS.md records the measurement so it is not re-litigated.
- 2026-12-08 — Commits: `8b5591f` (sidecars) → `7df2b26` (isolation) →
  `07b01e3` (hook) → `f8ef09e` (docs) → `80dd2b3` (session log). No version bump
  (1.8.3 still unreleased, npm serves 1.8.2).
- 2026-12-08 — Handoff: O1 (the 5 s budget) stays open — best measured 6.23 s, the
  issue's target is 5 s, and this host never dropped below load 7 on 6 cores. The
  remaining cost is the spawn-bound hook corpus (3.1 s) plus per-file module
  loads; both options are written down for the owner instead of guessed at.
- 2026-12-08 — **External-verify correction batch (first)** on the 2026-12-08
  receipt: blockers 1, 2 and 4 fixed, blocker 3 (≤ 5 s) left open for the owner.
  Blocker 1 was red-first (foreign writer → 4/1) and is now attributed through a
  canary the fixture reports (5/0 under the same writer); blocker 2 synced
  `CONTRIBUTING.md`; blocker 4 superseded the parallel-command claims in place
  instead of rewriting the frozen rows. Advisories folded in the same batch: the
  manual-run TTY guard in `.githooks/pre-push`, the heading-level README check,
  both README mirrors, the compaction prose off-by-one and the dropped issue #35
  S11 cross-reference.
- 2026-12-08 — Two records deliberately NOT rewritten: the
  `path-protection-records@1` row for `test/issue-77-agent-dir-isolation.test.ts`
  still describes the P1 corpus (“byte- and mtime-identical”) — historically true
  for that revision, superseded by the canary attribution — and O6's byte-size
  validator half, which can only be evaluated while no live session writes the
  developer's sidecars (the deterministic half is the canary scan). Both are
  noted here rather than edited out of the frozen ledgers.
- 2026-12-08 — Second correction batch (owner: “fix 1, 2, 3 y 4”): the
  supersession the bullet above describes now exists as its own
  `path-protection-records@1` row, O1 flips to `verified` on a measured
  2.99–3.14 s, O2's and C1's `746` literals become count-independent, and the
  unit's five ledgers plus the receipt are force-tracked so a clone can audit
  them. Deliberately NOT done, owner's list: the TTY branch of the hook guard
  stays without an automated test (a pty is not portable: `script` is
  util-linux-only, `python3` is not a declared dependency), and O6's byte-size
  validator half stays as written (it is unfixable by design without a canary,
  and the preload already covers every in-process write).
