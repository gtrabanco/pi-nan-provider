# Issue #89 — sanitizer: minted tool_call ids without collision with gateway-planted ids

https://github.com/gtrabanco/pi-nan-provider/issues/89 (audit run-1, LOW `sanitizer-duplicate-tool-call-ids`)

Baseline: `origin/main` @ `8992730`, `package.json` 1.9.2 (1.9.3 in flight on PR #92;
shared bump to the next free patch lands with this unit's PR). `devDependencies`
pi-ai / pi-coding-agent 1.9.0, Bun 1.4.6 / Node 26.13.0.

## Verbatim request (frozen)

- **S1** — owner instruction (verbatim): `Apply to this repository: triage and fix
  those that deserve to fix but understand the context before fix and check you
  haven't broke another different thing, if you have done, start the loop again
  until you fixed full symbol/related stuff`
- **S2** — issue §Tareas bullet 1 (verbatim): `Test primero: transcript con planted
  collision (id plantado en messages[2], llamada vacía read en messages[6]) → ids
  distintos en el wire y cada resultado ligado a su llamada; correr
  assertNoEmptyToolIds (test/issue-52-empty-tool-call-ids.test.ts L100) sobre ese
  transcript — hoy esa aserción solo se ejercita en escenarios sin planted id.`
- **S3** — bullet 2: `En reconcileToolCalls: recolectar TODOS los ids del transcript
  (plantados y minteados) y, si el mint colisiona, derivar un desambiguador
  determinista y estable ante append del historial (sufijo numérico libre más
  pequeño, o fold determinista del propio id en colisión).`
- **S4** — bullet 3: `Prohibido: contador global o aleatoriedad (invalidan la caché
  de prefijo del gateway en cada replay) y plegar el tool_call_id de la respuesta
  (está vacío justo cuando corre esa rama, así que no desambigua).`
- **S5** — bullet 4: `El recolector cabe en la pasada existente (sin segunda vuelta
  del payload). Verificar con bun bench/issue-64-per-turn-serialization/bench.ts,
  bun bench/issue-69-sanitizer-single-pass/bench.ts y su diff-probe.ts que las
  cifras se sostienen y que todo caso SIN colisión sale byte-idéntico (el
  diferencial debe tolerar diferencia solo en transcripts con planted collision).`
- **S6** — bullet 5: `Suites que NO se tocan: test/openai-compat-sanitizer.test.ts
  (byte-identical) y test/issue-52-empty-tool-call-ids.test.ts siguen en verde; el
  nuevo comportamiento entra como caso adicional.`
- **S7** — bullet 6: `Bump de versión en el mismo PR (siguiente patch libre al
  fusionar).` (amended 2026-12-11 by the owner instruction recorded as S10:
  no version change — the unpublished `1.9.3` already carries the work.)
- **S9** — owner directive (verbatim, 2026-12-10, amending this unit after the
  PR #95 external-verify receipt): `Arregla 2 y 3 en esta unidad, reporta lo
  que falte en #917 sobre el número 5` — bound against the immediately
  preceding findings table: "2" = receipt advisory 1 (result-echoed real ids
  still collide), "3" = receipt advisory 2 (the dangling "S8" citation in this
  SPEC's Log), "5" = the agentic-workflow legacy ledger row (unit-doc validate
  vs this repo's SPEC shape).
- **S10** — owner instruction (verbatim, 2026-12-11, amending S7): `Apply to
  this repository: issue #91 don't update version in package.json` — the rule
  this unit inherited from #91 ("bump in the same PR") no longer applies, so
  the version line is left untouched by both units.

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S2 | The planted-collision transcript (planted id in messages[2], empty `read` call in messages[6]) produces distinct wire ids with every result bound to its call | the corpus `planted-collision` group exits 0, including `assertNoEmptyToolIds`-equivalent invariants run on the repaired transcript |
| C2 | S3 | Every id on the wire (planted and minted) is collected across the whole transcript; a colliding mint gets a deterministic disambiguator | the dedup group exits 0 (collision renamed deterministically, two phantoms with the same shape get distinct ids) |
| C3 | S4 | Replay-stability: the same transcript sanitizes to byte-identical output on every replay; no counter, no randomness, result ids untouched | the stability group exits 0 (5 replays byte-identical) |
| C4 | S5 | No second walk: the collector rides the existing pass; benches and the differential hold, with differences confined to collision transcripts | `bun bench/issue-69-sanitizer-single-pass/bench.ts` exits 0 with figures within the measured envelope; `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` prints identical receipts for every non-collision case |
| C5 | S6 | The frozen suites stay byte-identical and green | `git diff origin/main...HEAD -- test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` prints nothing; both suites exit 0 |
| C6 | S7, S10 | Version policy: this unit does not move the version — the unpublished `1.9.3` carries it | `git diff origin/main -- package.json` prints nothing; `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-11 per S10; the pre-amendment "moves to the next free patch" wording is superseded) |
| C7 | S1 | Both READMEs document the no-collision guarantee, mirrored, and AGENTS.md records the verified-facts bullet | `rg -c "issues/89" README.md README.es.md` matches `2`/`2`; heading-parity diff exits 0; `rg -c "#89" AGENTS.md` matches `2` |
| C8 | S9 ("2") | An empty-id call whose ANSWERING RESULT echoes a real id already announced earlier in the history yields unique wire ids: the call yields with the smallest free numeric suffix, the real `tool_call_id` is never rewritten, and the frozen #52 contract holds | the new `echo` group of `test/issue-89-minted-id-collision.test.ts` exits 0; `git diff origin/main...HEAD -- test/issue-52-empty-tool-call-ids.test.ts test/openai-compat-sanitizer.test.ts` prints nothing; `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` exits 0 |
| C9 | S9 ("3") | The SPEC's Log cites the version amendment by its dated owner directive instead of a dangling "S8" | `rg -n "S8\)" docs/fix/issue-89-minted-id-collision/SPEC.md` prints nothing; `rg -c "S9" docs/fix/issue-89-minted-id-collision/SPEC.md` matches `2` or more |

## Scope notes

- **D-89-01 — the disambiguator is a smallest-free-numeric-suffix on the minted
  id, applied in reconcile order.** `call_<name>_<msgIdx>_<callIdx>` colliding
  with a collected id becomes `call_<name>_<msgIdx>_<callIdx>-2`, then `-3`…
  stable under append (positions are stable while the history only appends) and
  deterministic (no counter, no randomness — S4). The result's `tool_call_id` is
  rewritten to the same value so binding stays exact (a renamed call keeps its
  own result; it is never folded into the planted call's result).
- **D-89-02 — the collector is transcript-wide and order-free.** All ids seen so
  far — planted, real, already-minted — feed one `Set` that lives for the whole
  `reconcileToolCalls` pass; a later assistant message's mint checks it. A
  planted id that duplicates an earlier real id stays untouched (real ids are
  never rewritten — the #52 contract); the later mint yields.
- **D-89-04 — adopted ids yield only to ids announced EARLIER (walk-order
  scoping; S9).** A result-echoed real id adopted by an empty-id call is
  repairable on the CALL side only: the real `tool_call_id` is never rewritten
  (the #52 contract). The adoption collision check runs against a walk-order
  set (ids output by the repair walk up to and including the current message),
  NOT the transcript-wide seed — an id first announced AFTER the adopting call
  must not block adoption, or clean out-of-order transcripts would change bytes
  nobody asked to change. On collision the call folds to the same
  smallest-free-numeric-suffix ladder, derived from the id alone; the answering
  result keeps the echoed id (it now names the announced call that owns it —
  the gateway's own echo defect, unfixable without rewriting a real id). Mints
  keep the transcript-wide seed (D-89-02, unchanged).
- **D-89-03 — non-collision transcripts stay byte-identical.** No id minted on a
  clean transcript can collide with anything (positions are unique per mint), so
  the Set only changes output when a planted id actually collides. The §3
  differential is expected byte-identical outside collision cases — verified, not
  assumed.

## Tasks

- **P1** — RED corpus `test/issue-89-minted-id-collision.test.ts`: planted
  collision, disambiguator determinism, replay stability, result binding
  (validator: exits non-zero on the pre-change tree on the collision cases)
- **P2** — `src/openai-compat-sanitizer.ts`: transcript-wide id collection +
  smallest-free-suffix disambiguator in the existing pass (validator: corpus
  green, C4/C5 hold)
- **P4** (S9, cut 2026-12-10) — RED echo group in
  `test/issue-89-minted-id-collision.test.ts`: echoed real id on the phantom's
  result, result never rewritten, adopted-vs-mint collision, walk-order
  scoping pin, replay stability (validator: the echo group exits non-zero on
  the pre-P5 tree)
- **P5** (S9) — `src/openai-compat-sanitizer.ts`: walk-order adoption collision
  check + suffix fold in `repairToolCall` (validator: echo group green, C8's
  frozen-suite and diff-probe checks hold)
- **P6** (S9) — docs + ledger fold: AGENTS.md bullet and README EN/ES sanitizer
  bullets extended with the adopted-id rule; CHANGELOG 1.9.3 section gains the
  echo clause; this SPEC's Log "S8" citation fixed; external-verify advisories
  get dated fold notes (validators: C8 docs counts, C9)

### Planning evidence

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | pinned-code | The defect reproduces: planted `call_read_6_0` (messages[2], 2 calls) + empty `read` call at messages[6] → wire ids `[call_read_6_0, call_ping_9, call_read_6_0]`, duplicate, schema-valid, silent | verifier probe 2026-12-10 against `src/openai-compat-sanitizer.ts` on `8992730` | 2026-12-10 (re-proven) | O1, C1 |
| PE-002 | pinned-code | `reconcileToolCalls` keeps per-assistant `announced` state only; ids from earlier messages never reach the mint decision (`src/openai-compat-sanitizer.ts:282-346`) | same | 2026-12-10 | O2 |
| PE-003 | pinned-code | `assertNoEmptyToolIds` lives inside `test/issue-52-empty-tool-call-ids.test.ts:93` and its uniqueness assert (`new Set(callIds).size`) is exactly what the planted collision defeats — today it never runs over a collision transcript | `test/issue-52-empty-tool-call-ids.test.ts:93-102` | 2026-12-10 | O1 |
| PE-004 | repo-rule | `test/openai-compat-sanitizer.test.ts` and `test/issue-52-empty-tool-call-ids.test.ts` are frozen (issue #69: "stays byte-identical"; #52 suite untouched) | AGENTS.md #69 bullet; issue S6 | 2026-12-10 | O4 |
| PE-005 | measurement | `bun bench/issue-69-sanitizer-single-pass/bench.ts` and its `diff-probe.ts` are runnable on this clone and are the declared perf/equivalence validators | issue S5; `bench/issue-69-sanitizer-single-pass/` | 2026-12-10 | O3 |

### Obligations

| obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | S2, PE-001, PE-003 | Failure state: the planted-collision transcript yields distinct wire ids with every result bound to its call, all invariants of #52's `assertNoEmptyToolIds` holding | P1 | Write the RED corpus first (planted collision at the issue's exact indices; `assertNoEmptyToolIds`-equivalent invariants over the repaired transcript) | `test/issue-89-minted-id-collision.test.ts` | `bun test ./test/issue-89-minted-id-collision.test.ts` on `8992730` + corpus exits non-zero on the collision group | `## Evidence` row (O1) | verified |
| O2 | S3, S4, PE-002 | Invariant: transcript-wide collection + smallest-free-suffix disambiguator, deterministic and append-stable, no counter/randomness, result ids real→untouched, renamed call keeps its own result | P2 | Implement inside the existing pass | `src/openai-compat-sanitizer.ts` | corpus dedup + stability groups exit 0 (incl. 5-replay byte-identical) | `## Evidence` row (O2) | verified |
| O3 | S5, PE-005 | Compatibility invariant: benches hold and the differential is byte-identical outside collision transcripts | P2 | Run both bench validators after the change | `bench/issue-69-sanitizer-single-pass/{bench,diff-probe}.ts` | both exit 0 with the declared outcomes (identical receipts; figures within envelope) | `## Evidence` row (O3) | verified |
| O4 | S6, PE-004 | Compatibility invariant: the two frozen sanitizer suites stay byte-identical and green | P2 | Do not touch them; run both | none (constraint) | `git diff origin/main...HEAD -- test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` prints nothing; both suites exit 0 | `## Evidence` row (O4) | verified |
| O5 | S7, S10 | Version policy: no version change by this unit; the shared `1.9.3` release already carries it | P6 (with #91) | No bump — keep `1.9.3` | `package.json` | `git diff origin/main -- package.json` prints nothing; `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3` (amended 2026-12-11 per S10; the earlier "bump with the #91 unit" task is superseded) | `## Evidence` row (O5) | verified |
| O6 | S1 (repo rule: AGENTS.md README rules 1–2, feature-table row per shipped behaviour) | Docs surface: both READMEs carry the #89 behaviour — the feature-table row names the no-collision guarantee and the sanitizer section documents the transcript-wide collection, the numeric-suffix disambiguator, the result adopting it and replay byte-stability — mirrored EN↔ES with unchanged heading parity; AGENTS.md records the verified-facts bullet | P3 (docs, cut 2026-12-10 after the code shipped) | T3 | `README.md`, `README.es.md`, `AGENTS.md` | `rg -c "issues/89" README.md README.es.md` matches `2`/`2`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "#89" AGENTS.md` matches `2` | `## Evidence` row (O6) | verified |
| O7 | S9 ("2"), D-89-04 | Failure state: an echoed real id on the phantom's result no longer yields duplicate `tool_calls[].id`s — the call folds to the smallest free suffix, the real `tool_call_id` is never rewritten, a future-announced id does not block adoption, replays stay byte-identical | P4 → P5 | RED echo group first, then the walk-order check in `repairToolCall` | `test/issue-89-minted-id-collision.test.ts` (echo group), `src/openai-compat-sanitizer.ts` | echo group exits non-zero pre-P5 and 0 after; `git diff origin/main...HEAD -- test/issue-52-empty-tool-call-ids.test.ts test/openai-compat-sanitizer.test.ts` prints nothing; `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` exits 0 | `## Evidence` row (O7) | verified |
| O8 | S9 ("3") | Ledger truth: this SPEC's Log cites the version amendment by its dated owner directive; no dangling "S8)" remains | P6 | Fix the Log line | `docs/fix/issue-89-minted-id-collision/SPEC.md` | `rg -n "S8\)" docs/fix/issue-89-minted-id-collision/SPEC.md` prints nothing; `rg -c "S9" docs/fix/issue-89-minted-id-collision/SPEC.md` matches `2` or more | `## Evidence` row (O8) | verified |

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | O1 — RED corpus | `bun test ./test/issue-89-minted-id-collision.test.ts` on a `git archive 8992730` scratch tree + the corpus → **3 pass / 3 fail** (the three collision groups fail: distinct-ids, keeps-own-result, order-free collection; the clean-transcript/previous-behaviour pins pass), scratch removed | ok |
| 2026-12-10 | O2 — dedup + stability | corpus green on the change: 6/6 pass, including the 5-replay byte-identical stability group and the dash-in-name edge (mint `call_my-tool-2_3_0` vs planted `call_my-tool-2_6_0` disambiguated by digit increment, no double-suffix); the first implementation renamed a real id (`call_keep`) and was fixed before evidence — only MINTS collide their way into the branch | ok |
| 2026-12-10 | O3 — differential | `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` → identical across 4152 cases (shipped-vs-candidate, both post-change); a **base-vs-change** probe over the same 38 curated + 4000 seeded-fuzz cases → **4038/4038 byte-identical** (the #69 fuzz corpus happens to contain no planted collision — verified, not assumed); `bun bench/issue-69-sanitizer-single-pass/bench.ts` → sanitize medians 0.341/0.341/1.816 ms (equal or faster than the base side it measures in the same run); `bun bench/issue-64-per-turn-serialization/bench.ts` → 6.14/4.42 ms medians, RSS 2.75/0.75 MB, inside the PATTERNS.md envelope (5.2/3.0 ms at host load 3.05, 2.56/0.75 MB) | ok |
| 2026-12-10 | O4 — frozen suites | `git diff origin/main...HEAD -- test/openai-compat-sanitizer.test.ts test/issue-52-empty-tool-call-ids.test.ts` → empty; both suites exit 0 (30 pass incl. #52's 12) | ok |
| 2026-12-10 | O5 — version | `bun -e 'console.log(require("./package.json").version)'` → `1.9.3` (amended 2026-12-10: the owner collapsed PRs #92/#93 into one 1.9.3 release; validator re-pointed and re-run green) | ok |
| 2026-12-11 | O5 — no-bump invariant (S10) | `git diff origin/main -- package.json` → no output; `bun -e 'console.log(require("./package.json").version)'` → `1.9.3`; `npm view @gtrabanco/pi-nan-provider version` → `1.9.2` (1.9.3 still unpublished, so the release carrying this work is intact) | ok |
| 2026-12-10 | O6 — docs surface | `rg -c "issues/89" README.md README.es.md` → `2`/`2`; `rg -c "#89" AGENTS.md` → `2`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0 (no output). Closing pass also re-proved the defect and the fix independently: a scratch `git archive 8992730` tree + `probe.ts` prints base `[call_read_6_0, call_ping_9, call_read_6_0]` (`unique:false`) vs head `[call_read_6_0, call_ping_9, call_read_6_0-2]` (`unique:true`, `everyResultBound:true`, `replaysStable:true`); `diff-probe.ts` base-vs-change → identical across 4152 cases; `bench/issue-89` corpus 6/6 pass; `bun test` 849 pass / 0 fail; typecheck exit 0 | ok |
| 2026-12-10 | O7 — adopted-id fold (S9 "2") | RED first: echo group on the pre-P5 tree → 10 pass / 2 fail (the two adoption-collision cases; the ladder derives from the ADOPTED id, not the position mint) → GREEN after P5: `bun test ./test/issue-89-minted-id-collision.test.ts` → 12 pass / 0 fail (76 expect calls). `git diff origin/main...HEAD -- test/issue-52-empty-tool-call-ids.test.ts test/openai-compat-sanitizer.test.ts` → empty; both suites 33 pass / 0 fail. `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` → identical across 4152 cases, exit 0. `bun bench/issue-69-sanitizer-single-pass/bench.ts` + `bun bench/issue-64-per-turn-serialization/bench.ts` → exit 0, medians inside the recorded envelopes at host load ~18-22 (the #77 child-process timeout flaked under load and passes on retry — not change-caused, reproduced without the diff) | ok |
| 2026-12-10 | O8 — S9 reference (S9 "3") | `rg -n "S8\)" docs/fix/issue-89-minted-id-collision/SPEC.md` → no output; `rg -c "S9" docs/fix/issue-89-minted-id-collision/SPEC.md` → 7; the Log line now cites the dated owner directive verbatim | ok |

## Log

- 2026-12-10 — Unit dir cut after triage (defect re-proven by the verifier's own
  probe; PE-001). Ledgers frozen before implementation.
- 2026-12-10 — P1: corpus RED on `8992730` (3 pass / 3 fail, scratch copy).
- 2026-12-10 — P2: first implementation renamed a real id (`call_keep`) — #52's
  "a result whose call id is real is never rewritten" caught it in the frozen
  suite. Fixed: only a MINT (empty call id, no real result id) enters the
  disambiguator; hardening pass for dash-in-name ids. Corpus green, frozen
  suites untouched and green, differential byte-identical over 4038 cases.
- 2026-12-10 — Closing pass (docs surface never covered by the original cut):
  both READMEs gain the #89 behaviour (feature-table row + the third sanitizer
  bullet), EN↔ES mirrored with heading parity unchanged; AGENTS.md gains the
  verified-facts bullet. O6 cut and validated in the same pass. No version
  change — the owner directed 1.9.3 to remain unpublished until release, so
  this unit ships inside the same 1.9.3 (owner directive 2026-12-10: `continua
  pero no actualices versión, 1.9.3 aún no fue lanzada así que los cambios de
  esta issue van con 1.9.3`). Ledger state: O1–O6 verified,
  none planned/in-progress/deferred.
- 2026-12-10 — Correction batch (owner S9: "Arregla 2 y 3 en esta unidad"):
  receipt advisory A1 folded as D-89-04 (walk-order adoption-collision rule)
  with the echo group red-first (2 of its 6 cases failed on the pre-P5 tree —
  the two adoption-collision expectations, whose ladder derives from the
  ADOPTED id rather than the position mint; P5 turned them green), advisory
  A2 folded by citing the dated owner directive instead of the dangling citation. Frozen
  suites byte-identical and green, diff-probe identical across 4152 cases,
  benches inside their envelopes (host load ~18-22). Docs surfaces extended:
  README EN/ES gain the adopted-id bullet (3/3), AGENTS.md the Adoption
  clause, CHANGELOG 1.9.3 the echo clause. aw#917 report filed for the "5"
  item. Ledger: O7/O8 cut, validated and flipped to verified in the same
  batch. No version change — still 1.9.3 (owner 2026-12-10).
