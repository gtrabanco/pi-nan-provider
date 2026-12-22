# Issue #105 — pi 1.10.0 / pi-ai 1.10.0 adoption, the `pi-sdk-reverify` skill, and the Part C performance decisions

https://github.com/gtrabanco/pi-nan-provider/issues/105

Baseline: `main` @ `e2baa4f`, package **1.9.5** (npm `latest` = 1.9.5), devDependencies
pi / pi-ai **1.9.1**, `bun test` 1,011 pass in 4.02 s, `bun run typecheck` exit 0.

## Verbatim request (frozen)

Quoted from the issue body, unedited (Spanish as written by the owner).

- **S1** — "**Veredicto global de la verificación: nada de lo que este paquete
  consume cambia.** Sin workarounds que eliminar, sin optimizaciones que adoptar,
  sin sondas live necesarias. La adopción es de nuevo \"deps + versión + contrato\",
  igual que #45/#54/#56/#84."
- **S2** — "`compat.js`, `index.js`, `models.js`, `api/openai-completions.js`,
  `api/simple-options.js`, `utils/transcript.js`, `utils/overflow.js`,
  `utils/retry.js`, `utils/identity.js`, `env-api-keys.js`, `types.d.ts`,
  `models.d.ts`, `compat.d.ts`, `providers/compat-schema.js` — todos idénticos
  byte a byte. … **Contrato #58 intacto:** `utils/transcript.js` y
  `api/openai-completions.js` byte-idénticos ⇒ el trigger de re-verificación de
  las sondas mid-convo de AGENTS.md NO se dispara … **Cero cuota gastada.**"
- **S3** — "**Empírico:** la suite completa y el typecheck pasan con devDeps
  1.10.0 sin tocar `src/` ni `scripts/`. Los pins floor existentes en
  `test/pi-ai-1-9-0-contract.test.ts` (`PI_AI_VERSION >= 1.9.0`, `VERSION` en
  `[1.9.0, 2.0.0)`) ya pasan con 1.10.0." plus "**BREAKING**: `codemode`
  `reachesTools` devuelve `[]`; sustituido por `pi.registerPendingNamespace(...)`
  … **No aplica.**"
- **S4** — issue §A.5 checklist, verbatim:
  - "`devDependencies` pi-ai/pi-coding-agent 1.9.1 → 1.10.0"
  - "`package.json` version → `1.10.0` (alineación MINOR con la línea pi 1.10.0,
    política de versiones de AGENTS.md; peer se queda en `^1.4.0`)"
  - "`test/pi-ai-1-10-0-contract.test.ts` (nuevo, RED-first contra 1.9.1): floor
    pins + invariantes NaN de retry/overflow re-pinneados sobre el runtime 1.10.0;
    los pins \"within the verified 1.9.x line\" de `pi-ai-1-9-0-contract.test.ts`
    se re-puntean a floor (`>= 1.9.0`) con su motivo en el header"
  - "READMEs EN+ES: badge `version-1.10.0-blue` + línea \"verified against pi
    1.10.0 / pi-ai 1.10.0\"; paridad de encabezados"
  - "CHANGELOG.md: entrada `## [1.10.0]` con los hallazgos de la verificación
    (diff de tarballs + gate empírico)"
  - "AGENTS.md: entrada \"pi 1.10.0 / pi-ai 1.10.0 compat\" + reetiquetar el
    bullet 1.9.1 como \"the baseline before 1.10.0\""
  - "Gate: `bun test`, `bun run typecheck`; paridad README EN↔ES"
- **S5** — issue §B.1: "`.pi/skills/pi-sdk-reverify/SKILL.md` (+ `references/` si
  hace falta), repo-local como las otras dos de #70: no se shippea … **Extensión
  deliberada del corpus de #70**: `EXPECTED_SKILLS` en
  `test/issue-70-repo-skills.test.ts` pasa de 2 a 3 skills con el motivo
  registrado en el test y en las decisiones de la unidad … El `AGENTS.md` §Repo
  skills gana su bullet. Debe pasar el screen SL-01…SL-09 … `repo-layout.test.ts`
  sigue aplicando".
- **S6** — issue §B.2, verbatim: "**Capas que la skill debe abordar en cada
  release (el procedure)**" — the ten numbered layers (resolve the release,
  tarball diff, #58 trigger, #8 loader contract, `ExtensionAPI` surface +
  compat keys, empirical gate, breaking changes, version decision, adoption
  checklist, registry).
- **S7** — issue §B.3: "La skill no solo verifica: **propone**. En cada release
  debe emitir tres listas con motivo, no un veredicto binario: **Adoptar ahora**
  … **Adoptar luego** … **No aplica** — con el motivo escrito".
- **S8** — issue §B.4: the NaN capability sweep — "**Compat keys nuevas** de
  pi-ai (`getCompat`/`compat-schema.js`) … **Fixes de providers terceros que NaN
  podría estar sufriendo** … **Features de plataforma** … **`rank`/`label` de
  modelos (pi 1.9.0, aún sin adoptar)**".
- **S9** — issue §B.5, verbatim: "C1 La skill existe en
  `.pi/skills/pi-sdk-reverify/` con SKILL.md válido … y pasa el screen SL-01…SL-09";
  "C2 `EXPECTED_SKILLS` extendida a 3 con el motivo registrado; `bun
bench/issue-70-skills-perf-ts/probe.ts` la muestra cargada y PASS"; "C3 La skill
  codifica las 10 capas de §B.2 y la postura proactiva de §B.3/§B.4 como
  procedure verificable"; "C4 `AGENTS.md` §Repo skills documentada con el bullet
  de la tercera skill"; "C5 `bun test` ≤ 5 s, typecheck limpio, `repo-layout`
  verde".
- **S10** — issue §C.2.1: "**`estimateRequestTokens` mide en chars, no en bytes
  (P3 a medias)** … `src/context-overflow-classifier.ts` serializa
  (`JSON.stringify`) y divide `.length` … mientras `src/http-attempts.ts:327`
  mide `payload_bytes` con `Buffer.byteLength` … Acción: dentro de la adopción de
  1.10.0, o bien unificar a bytes (`Buffer.byteLength`) re-midiendo el ratio, o
  documentar en el sitio por qué chars es la unidad elegida. Requiere medida
  (P12: nunca mover un umbral sin re-derivarla)."
- **S11** — issue §C.2.2/§C.2.3: "`memoSignature` serializa el último mensaje
  cuando no es objeto … Cosmético; solo tocar si se abre el fichero por otro
  motivo." and "no cambiar código por un run."
- **S12** — issue "Orden de ejecución propuesto": "1. Parte B primero (skill) … 2. Parte A (adopción 1.10.0) usando la skill … 3. Parte C decisión 1 (chars vs
  bytes) en la misma pasada. 4. Un solo PR con todo: bump de versión a `1.10.0`
  (política MINOR), skill, contrato, READMEs, CHANGELOG, AGENTS.md; gates en
  verde antes de push."
- **S13** — issue header: "**No existe 1.10.1** — la URL `releases/1.10.1` da
  404 y npm no publica ese número; el release es 1.10.0 … resolver el release por
  npm primero, la web después."

### Out of scope (frozen)

- **S14** — issue §A.3: `registerPendingNamespace`, GPT-6.3 Astra and llama.cpp
  thinking are **not adopted** (each with its stated reason). No live probe is
  run for this unit (S1/S2).

### Assumptions (marked, not requirements)

- **A1** — This repo's unit-doc shape (`SPEC.md` + `planning-evidence.md` +
  `planning-obligations.md` under `docs/fix/<issue>-<topic>/`) is the one this
  change follows, per the #103 record: the canary `unit-doc validate` expects
  `docs/features/<slug>` and refuses a `docs/fix` unit it did not create.
- **A2** — "se re-puntean a floor (`>= 1.9.0`)" is read as: drop the
  `[1.9.0, 2.0.0)` upper bound and rename the 1.9.0 suite's pi-coding-agent
  case, matching the repo's "floor checks, not equality pins" convention (#84);
  the new 1.10.0 suite owns the `>= 1.10.0` floors.
- **A3** — S10's branch choice is **unify to bytes**: the 3.47 divisor was
  derived from the archived payload's bytes (#52), ASCII is unchanged because
  UTF-8 byte length equals UTF-16 code-unit length there, and non-ASCII becomes
  the metric `payload_bytes` already records (larger, i.e. the safe direction).
  The re-derivation is the #52 byte measurement, not a new guess.
- **A4** — The skill uses `1.10.0` as its worked example because the screen
  rejects an unpinned URL; the procedure tells the reader to substitute the
  release being verified.

## Context

The issue is one unit with three parts. Part B (the skill) is written first, as
the issue orders, so the 1.10.0 adoption is the first release the skill records.
Part A is the adoption itself (deps, version, contract test, docs). Part C is the
one code decision the audit left open (S10) plus two explicit no-ops (S11).

## Decisions (frozen at cut, cited by the obligations below)

- **D-105-01 — adopt 1.10.0 as a MINOR, peer range untouched (S1–S4).**
  `devDependencies` move to `1.10.0`, `package.json` becomes `1.10.0` because pi
  shipped a minor the release is verified against, and `peerDependencies` stays
  `^1.4.0` because nothing in this change needs 1.10.0 at runtime.
- **D-105-02 — the estimator measures UTF-8 bytes, not UTF-16 code units
  (S10).** `estimateRequestTokens` sums `Buffer.byteLength(..., "utf8")` for the
  system prompt and the serialized tools/messages, keeping the byte-derived
  3.47 divisor; the exported constant is renamed `ESTIMATED_BYTES_PER_TOKEN` so
  the name states the unit. ASCII transcripts are byte-identical to before;
  non-ASCII becomes the metric `payload_bytes` records. The #52 measurement
  (2,170,428 bytes / 561,307 tokens = 3.867 bytes/token) is the re-derivation:
  3.47 over-estimates by 11.4 %, which is the direction that rewrites a genuine
  overflow rather than letting it wedge.
- **D-105-03 — the skill is the third repo-local skill, and it stays
  unshipped (S5/S9).** `EXPECTED_SKILLS` grows to three with the reason recorded
  in the test; `.pi/` stays outside `package.json` `files` and there is no
  `pi.skills` entry.
- **D-105-04 — the 1.9.0 contract's pi-coding-agent pin becomes a floor
  (S3/S4).** The case is renamed and loses its `< 2.0.0` upper bound; the new
  1.10.0 suite carries `>= 1.10.0` floors.
- **D-105-05 — the version-policy example moves with the release (S4).**
  AGENTS.md's "pi 1.9.1 verified → package 1.9.5 … `1.10.x` would claim a pi
  1.10 that does not exist" is now false; it is rewritten to pi 1.10.0 /
  `1.10.x`, with `1.11.x` as the next claim that would be premature.
- **D-105-06 — C.2.2 stays untouched and C.2.3 changes nothing (S11).** Opening
  `context-overflow-classifier.ts` for D-105-02 does not justify rewriting the
  dead `memoSignature` primitive branch: a `JSON.stringify` on a branch that
  never runs has no measurement behind a change, and P12 forbids moving code on
  suspicion. C.2.3 is a host-noise reminder already written in the skill.

## Acceptance criteria

| id  | S#             | Criterion                                                                                                                  | Check                                                                                                               |
| :-- | :------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| C1  | S4, S13        | The 1.10.0 contract suite exists and is RED on 1.9.1 (floor pin), green on 1.10.0                                          | the file fails its floor case on a 1.9.1 tree and `bun test ./test/pi-ai-1-10-0-contract.test.ts` exits 0 on 1.10.0 |
| C2  | S4             | devDependencies are `1.10.0`, package version is `1.10.0`, peer range is `^1.4.0`                                          | `bun -e` reads the three values                                                                                     |
| C3  | S3, S4         | The 1.9.0 suite's pi-coding-agent case is a floor (`>= 1.9.0`) with the reason in its header, and the file stays green     | `bun test ./test/pi-ai-1-9-0-contract.test.ts` exits 0 and the header names the re-pin                              |
| C4  | S5, S9         | `.pi/skills/pi-sdk-reverify/SKILL.md` exists, is loaded by pi, and passes the nine-check screen                            | `bun bench/issue-70-skills-perf-ts/probe.ts` prints the skill and `verdict: PASS`, exit 0                           |
| C5  | S5, S9         | `EXPECTED_SKILLS` is three and the repo-local invariant still holds                                                        | `bun test ./test/issue-70-repo-skills.test.ts` exits 0                                                              |
| C6  | S6, S7, S8, S9 | The skill codifies the ten layers, the three proposal lists and the capability sweep as a procedure with commands/receipts | the skill's own layer markers are present and the test suite pins the required sections                             |
| C7  | S4, S9         | `AGENTS.md` gains the 1.10.0 compat bullet, relabels 1.9.1 as the baseline before it, and documents the third skill        | `rg` finds the three anchors                                                                                        |
| C8  | S10            | The estimator measures UTF-8 bytes; ASCII is unchanged and non-ASCII is the byte metric                                    | `bun test ./test/context-overflow-classifier.test.ts ./test/issue-52-empty-tool-call-ids.test.ts` exits 0           |
| C9  | S4             | READMEs are mirrors: `1.10.0` badge, verified-against line, heading parity                                                 | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` empty; `rg -c "version-1.10.0-blue"` → 1 each |
| C10 | S4             | CHANGELOG carries `## [1.10.0]` with the tarball-diff and empirical-gate findings                                          | `rg -n "^## \[1.10.0\]" CHANGELOG.md` → one match                                                                   |
| C11 | S9, S12        | The gate is green, the suite stays inside 5 s, typecheck clean, `repo-layout` green, no AI stamp, no network               | `bun test`, `bun run typecheck`, `bun test ./test/repo-layout.test.ts`, `rg` stamp/network checks                   |
| C12 | S14            | No out-of-scope behaviour moved: no `registerPendingNamespace` adoption, no live probe, `memoSignature` untouched          | `rg -n "registerPendingNamespace" src` → no match; the unit's evidence records zero live calls                      |

## Evidence

| date       | work                        | proof                                                                                                                                                                                                                                                                                                                                               | checks |
| :--------- | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-12 | O1 — RED corpus first       | the new contract suite ran on the pre-change 1.9.1 tree as `5 pass / 2 fail`, the two version-floor cases failing; after the bump `bun test ./test/pi-ai-1-10-0-contract.test.ts` is `7 pass / 0 fail`                                                                                                                                              | ok     |
| 2026-12-12 | O2 — deps + version         | `bun -e` prints `1.10.0 1.10.0 1.10.0 ^1.4.0` (version, pi-ai devDep, pi-coding-agent devDep, peer range); `bun install` installed both 1.10.0 and rewrote `bun.lock`                                                                                                                                                                               | ok     |
| 2026-12-12 | O3 — 1.9.0 contract re-pin  | `bun test ./test/pi-ai-1-9-0-contract.test.ts` → `11 pass / 0 fail`; no code-level `compare(PI_CODING_AGENT_VERSION, "2.0.0")` remains (the only `2.0.0` in the file is the header sentence describing the removed range)                                                                                                                           | ok     |
| 2026-12-12 | O4 — skill screen           | `bun bench/issue-70-skills-perf-ts/probe.ts` → loader lists `pi-sdk-reverify` with no diagnostics, screen files include both skill files, `findings: []`, `verdict: "PASS"`, exit 0; the screen reports 0 hard findings and 0 report-only (SL-09) warnings for both files                                                                           | ok     |
| 2026-12-12 | O5 — skill content + corpus | `bun test ./test/issue-70-repo-skills.test.ts` → `9 pass / 0 fail` with `EXPECTED_SKILLS` = `[performance-patterns, pi-sdk-reverify, typescript-patterns]`; the additive case pins the ten layer names, the three proposal lists, the capability sweep and the canonical reference link                                                             | ok     |
| 2026-12-12 | O6 — AGENTS                 | `rg -c "pi 1\.10\.0 / pi-ai 1\.10\.0 compat"` → `1`; `rg -c "the baseline before 1\.10\.0"` → `1`; `rg -c "pi-sdk-reverify"` → `2` (skill bullet + compat bullet); the stale `1.10.x`-does-not-exist sentence is gone                                                                                                                               | ok     |
| 2026-12-12 | O7 — estimator bytes        | `bun test ./test/context-overflow-classifier.test.ts ./test/issue-52-empty-tool-call-ids.test.ts ./test/issue-18-cold-cache-524.test.ts` → `37 pass / 0 fail`; base-vs-change differential over three ASCII contexts printed `SAME` for every one and the two non-ASCII contexts moved up (12→17, 15→19); `rg ESTIMATED_CHARS_PER_TOKEN` → no match | ok     |
| 2026-12-12 | O8 — README mirrors         | heading-level `diff` → no output; `version-1.10.0-blue` → `1` in each; `pi 1.10.0 / pi-ai 1.10.0` → `1` in each; peer floor still `^1.4.0`                                                                                                                                                                                                          | ok     |
| 2026-12-12 | O9 — CHANGELOG              | `rg -n "^## \[1\.10\.0\]" CHANGELOG.md` → line 8, one match; the entry records the tarball diff (byte-identical consumed surface, additive type/pending-namespace changes) and the empirical gate                                                                                                                                                   | ok     |
| 2026-12-12 | O10 — gates                 | `bun test` → `1020 pass / 0 fail / 72 files` in 3.48 s foreground (a prior run measured 3.89 s; host load ~2.3); `bun run typecheck` → exit 0; `bun test ./test/repo-layout.test.ts` → `4 pass / 0 fail`; probe → PASS                                                                                                                              | ok     |
| 2026-12-12 | O11 — hygiene               | `rg -n "Author: Pi\|Generated by AI" src test scripts` → no match; `rg -n "fetch\(" test/pi-ai-1-10-0-contract.test.ts` → no match (the suite is import-only, so it makes no request); the network guard stays preloaded by `bunfig.toml`                                                                                                           | ok     |
| 2026-12-12 | O12 — scope                 | `rg -n "registerPendingNamespace" src` → no match; zero live NaN calls in this unit; the `memoSignature` function is byte-identical to `e2baa4f` (the diff is `estimateRequestTokens` + `safeJsonBytes` + the constant only)                                                                                                                        | ok     |

## Log

- 2026-12-12 — Intent resolved from state: `main` @ `e2baa4f`, package 1.9.5,
  devDeps 1.9.1, no unit dir for #105. The request is `proceed`: cut the unit
  and implement Parts B, A and C in that order.
- 2026-12-12 — Part B: `.pi/skills/pi-sdk-reverify/` authored with the ten-layer
  procedure, the three proposal lists, the NaN capability sweep and a canonical
  `references/CONSUMED_SURFACE.md`; `EXPECTED_SKILLS` grew to three with the
  reason in the test header; AGENTS §Repo skills gained the bullet.
- 2026-12-12 — Part A: the 1.10.0 contract suite was written first and failed its
  two floor cases on 1.9.1; then devDeps and version moved to 1.10.0, the 1.9.0
  pi-coding-agent pin became a floor, and READMEs/CHANGELOG/AGENTS recorded the
  tarball-diff and empirical-gate findings.
- 2026-12-12 — Part C: `estimateRequestTokens` now measures UTF-8 bytes with the
  byte-derived 3.47 divisor (`ESTIMATED_BYTES_PER_TOKEN`); the ASCII differential
  is identical and the non-ASCII estimates rise. C.2.2 left untouched per D-105-06.
- 2026-12-12 — Independent verification: `npm pack` 1.9.1 vs 1.10.0 and `cmp` per
  consumed file reproduced the issue's tarball claims (pi-ai consumed files
  identical; the diffs are the additive `AnthropicMessagesSettings` export and
  the pi-coding-agent pending-namespace/path-key surface).
- 2026-12-12 — The performance skill's P3 row gained a cross-reference to the
  estimator's byte measurement, so the catalogue and the code speak the same
  unit; no pattern row was added and no figure moved.
