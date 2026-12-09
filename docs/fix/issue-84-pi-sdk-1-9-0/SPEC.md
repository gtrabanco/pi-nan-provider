# Issue #84 — Adopción pi 1.9.0 / pi-ai 1.9.0

https://github.com/gtrabanco/pi-nan-provider/issues/84

Baseline de partida: `main` @ `4b0bdfa`, paquete 1.8.3, `devDependencies`
pinned a pi 1.8.0 / pi-ai 1.8.0. Verificación realizada con `npm pack` de los
tarballs reales (`@earendil-works/pi-ai` 1.8.0 vs 1.9.0,
`@earendil-works/pi-coding-agent` 1.8.0 vs 1.9.0) contra las importaciones
efectivas de `src/` (2026-12-09).

## Verbatim request (frozen)

- **S1** (issue, checklist): "`devDependencies` pi-ai/pi-coding-agent 1.8.0 → 1.9.0".
- **S2** (issue, checklist): "`package.json` version → `1.9.0` (alineación MINOR con la línea pi 1.9.0, según política de versiones)".
- **S3** (issue, checklist): "`test/pi-ai-1-9-0-contract.test.ts`: pin de `PI_AI_VERSION`/`VERSION` = 1.9.0 + invariantes NaN de retry (el 400 determinista sigue no-retryable, \"Stream ended without finish_reason\" sigue retryable, los patrones nuevos de Google no capturan mensajes NaN) y overflow".
- **S4** (issue, checklist): "READMEs EN+ES: badge y línea \"verified against pi 1.9.0 / pi-ai 1.9.0\"; peer range se queda en `^1.4.0` (nada requiere 1.9.0)".
- **S5** (issue, checklist): "CHANGELOG.md: entrada 1.9.0 con los hallazgos verificados".
- **S6** (issue, checklist): "AGENTS.md: entrada de compat \"pi 1.9.0 / pi-ai 1.9.0 compat\" + reetiquetar el bullet 1.8.0 como \"the baseline before 1.9.0\"".
- **S7** (issue, checklist): "Gate: `bun test`, `bun run typecheck`; paridad de encabezados README EN↔ES (`rg -o \"^#{2,4} \"`)".
- **S0** (instrucción viva): "Apply to this repository: issue #84".

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S1, S2, S4 | `devDependencies` pin exactly `1.9.0` for both packages, `package.json` version is `1.9.0`, peer range stays `^1.4.0` on both entries. | `bun -e` printing the five values → `1.9.0 1.9.0 1.9.0 ^1.4.0 ^1.4.0`, exit 0 |
| C2 | S1, S3 | The runtime baseline is 1.9.0: `PI_AI_VERSION` is `1.9.0` and pi-coding-agent `VERSION` starts `1.9.0`. | `bun test test/pi-ai-1-9-0-contract.test.ts` exits 0 |
| C3 | S3 | NaN's retry invariants hold on 1.9.0: the deterministic NaN 400 stays non-retryable, `Stream ended without finish_reason` stays retryable, `upstream_error: upstream SSE stream failed` stays retryable, and the three new Google AI Ultra allowance patterns do not capture any NaN message. | `bun test test/pi-ai-1-9-0-contract.test.ts` exits 0 |
| C4 | S3 | The overflow classifier keeps NaN's behavior on 1.9.0: the opaque NaN 400 is not an overflow. | `bun test test/pi-ai-1-9-0-contract.test.ts` and `bun test test/context-overflow-classifier.test.ts` exit 0 |
| C5 | S1, S2 | Nothing this package sends moves: `src/` and `scripts/` stay byte-identical to `4b0bdfa` and the pre-existing suite stays green with no case edited. | `git diff --name-only 4b0bdfa -- src/ scripts/` prints nothing; `bun test` exits 0 with ≥800 pass / 0 fail |
| C6 | S4 | Both READMEs carry badge `version-1.9.0-blue` and the "verified against **pi 1.9.0 / pi-ai 1.9.0**" line, with heading parity preserved and the peer range still `^1.4.0`. | `rg -o "version-[0-9.]+-blue" README*.md` → two `1.9.0`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 |
| C7 | S5, S6 | The baseline is recorded where the repo keeps verified facts: CHANGELOG `## [1.9.0]`, AGENTS.md "pi 1.9.0 / pi-ai 1.9.0 compat" entry, and the 1.8.0 bullet relabeled "the baseline before 1.9.0". | `rg -q "^## \[1\.9\.0\]" CHANGELOG.md`; `rg -c "pi 1\.9\.0 / pi-ai 1\.9\.0 compat" AGENTS.md` prints `1`; `rg -U -q "baseline before\s+1\.9\.0" AGENTS.md` — all exit 0 (multiline flag: the relabeled sentence wraps across lines; external-verify advisory 1, 2026-12-09) |
| C8 | S7 | The declared gates pass: `bun test` (whole suite) and `bun run typecheck` exit 0. | each command exits 0 |

## Scope notes

- **No `src/` change is expected.** The issue's global verdict — "no hay ningún
  cambio que afecte a lo que este paquete consume" — was re-verified against the
  real tarballs (PE-001…PE-004) before the ledgers were cut. If a `src/` edit
  turns out to be needed, it is a finding, not a silent edit (C5 is the gate).
- **`rank`/`label` are NOT adopted** (issue §3): cosmetic, optional, no real
  motive today. Recorded as a discarded feature with its reason, not as a gap.
- **No live probe** is run or needed: `utils/transcript.js` and
  `api/openai-completions.js` are byte-identical 1.8.0→1.9.0, so the #58
  mid-convo re-verification trigger does NOT fire.
- The three new Google AI Ultra retry patterns land in pi-ai's
  **non-retryable** provider-limit pattern (Google's monthly allowance is not a
  transient throttle). They are pinned as not capturing NaN messages.

## Log

- 2026-12-09 — Unidad abierta en `main` @ `4b0bdfa` (árbol limpio, 1.8.3).
  Intent resuelto del estado: issue #84 OPEN, checklist íntegra sin ticks, sin
  unidad ni rama para #84 → `proceed` con la unidad nueva. Ledgers cortados
  antes de la primera línea de código.
- 2026-12-09 — P1/P2: bump de baseline (`bun add -d --exact` pi-ai/pi-coding-agent
  1.9.0, `package.json` 1.9.0) y corpus RED escrito ANTES del bump:
  `test/pi-ai-1-9-0-contract.test.ts` → 9 pass / 2 fail contra 1.8.0 (los dos
  pins de versión), 11 pass / 0 fail contra 1.9.0. La suite 1.8.0 conserva sus
  pins NaN-facing y sus pins de versión pasan a ser checks de suelo (`>= 1.9.0`).
- 2026-12-09 — P3/P4: READMEs EN+ES (badge 1.9.0, línea verified-against),
  `CHANGELOG [1.9.0]`, `AGENTS.md` con la entrada "pi 1.9.0 / pi-ai 1.9.0
  compat" y el bullet 1.8.0 reetiquetado como "the baseline before 1.9.0".
- 2026-12-09 — External verify (VERIFIED, 0 blockers, 3 advisories, receipt in
  `external-verify.md`). Advisory 1 folded same day: O6/C7's validator made
  wrap-tolerant (`rg -U` + `\s+`), O6 re-run green with the full gates.
- 2026-12-09 — P5: gates en foreground (`bun test` 811 pass / 0 fail, `bun run
  typecheck` exit 0, paridad README exit 0). Obligaciones O1–O8 verificadas y
  recibos en `## Evidence`. `src/` y `scripts/` byte-idénticos a `4b0bdfa`.

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-09 | baseline (pre-change) | `bun test` → 800 pass / 0 fail / 4536 expect / 62 files at `4b0bdfa`; `bun run typecheck` → exit 0; `git status` clean; `package.json` 1.8.3, devDeps 1.8.0 | ok |
| 2026-12-09 | PE-001…PE-009 (tarballs) | `npm pack` ×4 into `/tmp/pi19-XzdX` (scratch, removed after): `cmp` exit 0 for pi-ai `index.js`/`models.js`/`api/openai-completions.js`/`api/simple-options.js`/`utils/transcript.js`/`utils/overflow.js`/`image-models.js`/`env-api-keys.js`/`providers/data/deepseek.json`; `diff -u` of `utils/retry.js` → exactly three new patterns in the NON-retryable pattern; `types.d.ts` → `google-interactions` + optional `rank`/`label`; pca `provider-composer.js`/`extensions/loader.js`/`index.d.ts` byte-identical, `model-runtime.js` only appends google-ai-ultra, `model-resolver.js` rank-aware | ok |
| 2026-12-09 | O8 RED corpus | `bun test test/pi-ai-1-9-0-contract.test.ts` against pi-ai 1.8.0 → **9 pass / 2 fail** (`PI_AI_VERSION` 1.8.0≠1.9.0, pca VERSION 1.8.0≠1.9.0); after `bun add -d --exact …@1.9.0` → **11 pass / 0 fail** | ok |
| 2026-12-09 | O1 | `bun -e` reading `package.json` → `1.9.0 1.9.0 1.9.0 ^1.4.0 ^1.4.0`, exit 0; `bun.lock` moves the two packages plus pi's transitive pins | ok |
| 2026-12-09 | O2 | `git diff --name-only 4b0bdfa -- src/ scripts/` → no output, exit 0; `bun test` → **811 pass / 0 fail / 4547 expect / 63 files** (800 before, +11 new cases, no pre-existing case edited except the 1.8.0 suite's version pins, which became floor checks by design) | ok |
| 2026-12-09 | O3, O4 | `bun test test/pi-ai-1-9-0-contract.test.ts` → 11 pass / 0 fail / 11 expect on pi-ai 1.9.0 (version pins, NaN 400 non-retryable, #2 truncated stream retryable, #12605 SSE-drop retryable, three Google allowance patterns inert for NaN, opaque 400 not overflow); `bun test test/context-overflow-classifier.test.ts` → 11 pass / 0 fail / 33 expect | ok |
| 2026-12-09 | O5 | `rg -o "version-[0-9.]+-blue" README*.md` → `version-1.9.0-blue` twice; `rg -q "pi 1\.9\.0 / pi-ai 1\.9\.0" README.md README.es.md` → exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0 | ok |
| 2026-12-09 | O6 | `rg -q "^## \[1\.9\.0\]" CHANGELOG.md` → exit 0; `rg -c "pi 1\.9\.0 / pi-ai 1\.9\.0 compat" AGENTS.md` → `1`; `rg -U -q "baseline before\s+1\.9\.0" AGENTS.md` → exit 0 (validator made wrap-tolerant per external-verify advisory 1, same day) | ok |
| 2026-12-09 | O7 | `bun test` → 811 pass / 0 fail; `bun run typecheck` → exit 0; README heading parity → exit 0 | ok |
| 2026-12-09 | O6 re-run (external-verify advisory 1 folded) | `rg -U -q "baseline before\s+1\.9\.0" AGENTS.md` → exit 0; full gates re-run after the wrap-tolerant validator edit (external-verify advisory 1 folded, same day): `bun test` → 811 pass / 0 fail, `bun run typecheck` → exit 0 | ok |