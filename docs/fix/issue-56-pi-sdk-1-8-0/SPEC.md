# Issue #56 — Adopción pi 1.8.0 / pi-ai 1.8.0

https://github.com/gtrabanco/pi-nan-provider/issues/56

Baseline de partida: `main` @ `5731945`, paquete 1.7.2, `devDependencies`
pinned a pi 1.7.0 / pi-ai 1.7.0 (verificado contra 1.7.0).

> **Superseded in part (2026-12-03):** issue #58 adopted the flag after the
> maintainer-approved probe, so C6's `rg` outcome, D-56-02's "no adopta" and
> O6's "ningún modelo declara el flag" no longer reproduce at head **by
> design** (the catalog now declares `supportsMidConvoSystemMessages` on 13
> entries: 10 `true` / 3 `false`). The baseline-scoped record below stands as
> delivered; the current state lives in `docs/fix/issue-58-mid-convo-system/`.

Esta unidad lleva la issue tal cual: **sube la baseline, adopta lo que entra
gratis al subir pi-ai, documenta el `$schema` de `mcp.json` y NO adopta el
`supportsMidConvoSystemMessages` condicional** porque su entrada al catálogo
está gated por una sonda live que requiere aprobación del maintainer
(AGENTS.md, "Live NaN API during diagnosis"). La sonda **no** se ejecutó: no
hay gasto de créditos en esta unidad.

Un hallazgo medido contradice una premisa de la issue y queda registrado en
lugar de propagarse (D-56-02): `supportsMidConvoSystemMessages` **no es nuevo
en 1.8.0** — existe en 1.7.0; lo que 1.8.0 hace es moverlo, dentro de
`providers/data/deepseek.json`, de `deepseek-v4-pro` a `deepseek-flash`.

## Verbatim request (frozen)

- **S1** (instrucción viva): "Apply to this repository: issue #56".
- **S2** (issue §1, título): "Bump de baseline a pi 1.8.0 / pi-ai 1.8.0
  (COMPLETO, nada rompe)". Cuerpo: "Los `compat.d.ts`,
  `api/openai-completions.d.ts` e `index.d.ts` de pi-ai 1.8.0 son
  **byte-identicos** a 1.7.0."; "Versión del paquete: **1.8.0** (alineación
  MINOR con la línea pi 1.8.0, según política de versiones)."; "Peer range se
  queda en `^1.4.0`".
- **S3** (issue §2): "`pi-ai@1.8.0` añade a `RETRYABLE_PROVIDER_ERROR_PATTERN`
  (`dist/utils/retry.js`):" `upstream.?sse.?stream.?failed` → "#12605
  (`upstream_error: upstream SSE stream failed`)"; `^throttling error:` →
  "Bedrock"; `provider stopped with: malformed_response` → "#12622 (Gemini)".
  Y: "Además `utils/overflow.js` añade el patrón OpenCode Go (`decoded body
exceeds N bytes`) al clasificador de overflow: no cambia nada para NaN".
- **S4** (issue §3): "Documentación: `$schema` oficial para `mcp.json`" —
  "pi 1.8.0 publica un JSON schema: `\"https://pi.dev/schemas/mcp.schema.json\"`
  (#12563). Añadir una línea en el ejemplo `mcp.json` de ambos READMEs
  (sección \"trae tu propio `web_search`/fetch\") con espejo ES."
- **S5** (issue §4): "CONDICIONAL — `supportsMidConvoSystemMessages` medido
  localmente (requiere sonda live antes de entrar al catálogo)". Plan: "1.
  **Sonda live (gate del AGENTS.md, requiere aprobación del maintainer)** …
  Si el gateway rechaza el mid system mensj o lo degrada, el flag no entra."
- **S6** (issue §5): "Descartado (sin acción), con motivo" — once filas
  (`pi.appendUsage()`, `models.classify()`, MCP rev `2026-07-28`, rename
  `openrouter-images` → `openrouter-chat-images`, breaking `getShellConfig()`
  Windows / `SHELL_COMMAND_ENV_VAR`, sessions dir / llama.cpp / OpenRouter
  `/images`, fixes de host, cross-spawn, Groq #12653 / DeepSeek #12658).
- **S7** (issue §6): "Workarounds previos revisados: NINGUNO se elimina" —
  siete filas (#2, #3, #18, #19, #21, #52, #8), todas "Mantener".
- **S8** (issue "Ejecución", checklist): "`devDependencies`
  pi-ai/pi-coding-agent 1.7.0 → 1.8.0"; "`package.json` version → `1.8.0`";
  "`test/pi-ai-1-8-0-contract.test.ts` (pin de diff pi-ai 1.7.0→1.8.0 …)";
  "READMEs EN+ES: `$schema` de `mcp.json` + baseline \"verifyed against pi
  1.8.0 / pi-ai 1.8.0\" en badges y peer floor"; "AGENTS.md: entrada de
  compat \"pi 1.8.0 / pi-ai 1.8.0 compat\""; "Gate: `bun test`,
  `bun run typecheck`, `bun run generate-models` (dif suave), contract
  README-mirror (`rg` headers)"; "Punto 4: sonda live con aprobación →
  `MANUAL_OVERRIDES` con procedencia, o reportado como … si la sonda resulta
  negativa".

## Acceptance criteria

| id  | S#         | Criterion                                                                                                                                                                                                                                                                                                                                | Check                                                                                                                                                                                   |
| :-- | :--------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S2, S8 | `devDependencies` pin exactly `1.8.0` for `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent`, `package.json` version is `1.8.0`, and the peer range is still `^1.4.0` in both entries.                                                                                                                                        | `bun -e` printing the five values → `1.8.0 1.8.0 1.8.0 ^1.4.0 ^1.4.0`, exit 0                                                                                                           |
| C2  | S2, S6, S7 | Nothing this package sends moves: the 618-case baseline stays green on 1.8.0 with no pre-existing case edited, `src/` and `scripts/` stay byte-identical to `5731945`, and every "no action" verdict of §5/§6 is verified rather than assumed.                                                                                           | `bun test` exits 0 with ≥618 pass; `git diff --name-only 5731945 -- src/ scripts/` prints nothing                                                                                       |
| C3  | S3         | The retry additions are real for NaN's failure modes: `upstream_error: upstream SSE stream failed` and `provider stopped with: malformed_response` are retryable, the deterministic NaN 400 is not, and issue #2's truncated-stream error stays retryable. `^throttling error:` is pinned as a Bedrock-only addition (not a NaN signal). | `bun test test/pi-ai-1-8-0-contract.test.ts` exits 0                                                                                                                                    |
| C4  | S2, S3     | The runtime baseline is 1.8.0 (`PI_AI_VERSION`, pi-coding-agent `VERSION`) and the overflow classifier's NaN behavior is unchanged: the opaque NaN 400 is not an overflow, the new OpenCode Go byte-limit pattern does not capture a NaN message.                                                                                        | `bun test test/pi-ai-1-8-0-contract.test.ts` exits 0; `bun test test/context-overflow-classifier.test.ts` exits 0                                                                       |
| C5  | S4         | Both READMEs' `mcp.json` example carries the documented `"$schema"` line as its first key, in the EN example and its ES mirror, with heading parity preserved.                                                                                                                                                                           | `rg -c '"\$schema": "https://pi.dev/schemas/mcp.schema.json"' README.md README.es.md` prints `1` and `1`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 |
| C6  | S5         | The conditional flag is NOT adopted: no generated catalog entry declares `supportsMidConvoSystemMessages`, and the mechanism is pinned offline — a NaN model (flag absent) collapses a mid-conversation system message into the head, while the same model with the flag set keeps it in place.                                          | `bun test test/pi-ai-1-8-0-contract.test.ts` exits 0; `rg -c supportsMidConvoSystemMessages scripts/models.generated.ts` prints `0`                                                     |
| C7  | S2, S8     | The baseline is recorded where the repo keeps verified facts: AGENTS.md carries a "pi 1.8.0 / pi-ai 1.8.0 compat" entry with the measured findings, CHANGELOG has `## [1.8.0]`, both READMEs say "verified against pi 1.8.0 / pi-ai 1.8.0", and both badges read `version-1.8.0-blue`.                                                   | `rg -q "## \[1\.8\.0\]" CHANGELOG.md`, `rg -q "pi 1\.8\.0 / pi-ai 1\.8\.0" README.md README.es.md`, `rg -o "version-[0-9.]+-blue" README*.md` → two `1.8.0`, all exit 0                 |
| C8  | S8         | The declared gates pass: `bun test`, `bun run typecheck`, and `bun run generate-models` produces no catalog drift.                                                                                                                                                                                                                       | each command exits 0; the generator run on a scratch copy leaves `scripts/models.generated.ts` byte-identical                                                                           |

## Scope notes

- **No `src/` change is expected** (D-56-01). If one turns out to be needed to
  keep the baseline honest, it is a finding, not a silent edit: the diff stat
  in C2 is the gate.
- **The live probe is not run** (D-56-02/D-56-03). §4's flag stays out of the
  catalog; the mechanism is pinned offline so the future probe only has to
  measure the gateway, not re-discover pi-ai.
- **`https://pi.dev/schemas/mcp.schema.json` returned HTTP 404 on 2026-12-03**
  while the sibling `theme`/`settings` schemas returned 200 (PE-007). The
  README line is still the documented canonical value (pi 1.8.0 ships
  `schemas/mcp.schema.json` with that `$id` and prescribes the line in
  `docs/mcp.md`); the 404 is reported as an upstream publish gap, not hidden.

## Log

- 2026-12-03 — Unidad abierta en `main` @ `5731945` (árbol limpio, 1.7.2).
  Intent resuelto del estado: no había unidad, ni rama, ni trabajo previo para
  #56 → `proceed` con la unidad nueva. Ledgers (`planning-evidence.md`,
  `planning-obligations.md`, estas criterias) cortados antes de la primera
  línea de código.
- 2026-12-03 — P1: baseline pinneada (`bun add -d --exact` pi-ai/pi-coding-agent 1.8.0, `package.json` 1.8.0).
- 2026-12-03 — P2: `test/pi-ai-1-8-0-contract.test.ts` escrito antes del bump (5 fallos en
  1.7.0), verde en 1.8.0 (12 casos). Sin cambio en `src/` ni `scripts/`: el diff de
  tarballs no encontró nada que adoptar.
- 2026-12-03 — P3: READMEs (EN+ES: `$schema` en el ejemplo `mcp.json`, baseline
  "verified against", badge 1.8.0), `CHANGELOG [1.8.0]`.
- 2026-12-03 — P4: `AGENTS.md` con la entrada "pi 1.8.0 / pi-ai 1.8.0 compat" y la
  corrección medida del flag; frase del peer floor actualizada.
- 2026-12-03 — P5: gates y verificación del generador en copia scratch. La
  declaración original de O9 ("byte-idéntico") era inalcanzable —el generador
  reescribe `fetchedAt` en cada pasada— y se corrigió a la medición de campos de
  capacidad, con el motivo en D-56-05; la deriva de metadatos de models.dev queda
  como F2, fuera de esta unidad.

## Evidence

| date       | work                       | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | checks                                                                                                                   |
| :--------- | :------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | baseline (pre-change)      | `bun test` → 618 pass / 0 fail / 3364 expect / 46 files at `5731945`; `bun run typecheck` → exit 0; `git status` clean                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok                                                                                                                       |
| 2026-12-03 | PE-001…PE-009 (tarballs)   | `npm pack` ×6 into `/tmp/pi18`: `cmp` exit 0 for pi-ai `compat.d.ts`/`api/openai-completions.d.ts`/`index.d.ts`; `diff -u` of `utils/retry.js` → exactly the three new patterns; `utils/overflow.js` → one new regex; `api/openai-completions.js` → 7 changed lines; `bun -e` over both `deepseek.json` → the flag moves `deepseek-v4-pro` → `deepseek-flash`; `curl` → mcp schema 404 / theme+settings 200                                                                                                                                                     | ok                                                                                                                       |
| 2026-12-03 | O3, O4, O6 RED             | `bun test test/pi-ai-1-8-0-contract.test.ts` against pi-ai 1.7.0 → **7 pass / 5 fail** (`PI_AI_VERSION` 1.7.0, pi-coding-agent VERSION 1.7.0, `upstream_error: upstream SSE stream failed`, `provider stopped with: malformed_response`, `^throttling error:`); the mid-convo and overflow guards already pass on 1.7.0, so they are regression pins, not part of the RED set                                                                                                                                                                                   | ok                                                                                                                       |
| 2026-12-03 | O1                         | `bun -e` reading `package.json` → `1.8.0 1.8.0 1.8.0 ^1.4.0 ^1.4.0`, exit 0; `bun.lock` moves the two packages plus pi's transitive pins (cross-spawn 7.1.2, minimatch 11.0.9, pi-schema/pi-mcp/pi-agent-core/pi-codemode/pi-tui/pi-telemetry 1.8.0)                                                                                                                                                                                                                                                                                                            | ok                                                                                                                       |
| 2026-12-03 | O2                         | `git diff --name-only 5731945 -- src/ scripts/` → no output, exit 0; `bun test` → **630 pass / 0 fail / 3395 expect / 47 files** (618 before, +12 new cases, no pre-existing case edited: `git diff --numstat -- test/` shows the single new file)                                                                                                                                                                                                                                                                                                              | ok                                                                                                                       |
| 2026-12-03 | O3, O4, O6                 | `bun test test/pi-ai-1-8-0-contract.test.ts` → 12 pass / 0 fail / 31 expect on pi-ai 1.8.0 (version pins, both NaN-facing retry additions, `^throttling error:` anchored, NaN 400 non-retryable, issue #2 truncated stream retryable, opacity of the NaN 400 to `isContextOverflow`, catalog carries no mid-convo flag, collapse vs in-place)                                                                                                                                                                                                                   | ok                                                                                                                       |
| 2026-12-03 | O4 (classifier)            | `bun test test/context-overflow-classifier.test.ts` → 11 pass / 0 fail / 33 expect (the #3 400 branch and the #18 524 branch unchanged)                                                                                                                                                                                                                                                                                                                                                                                                                         | ok                                                                                                                       |
| 2026-12-03 | O5                         | `rg -c '"\$schema": "https://pi.dev/schemas/mcp.schema.json"' README.md README.es.md` → `README.md:1`, `README.es.md:1`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0                                                                                                                                                                                                                                                                                                                                                         | ok                                                                                                                       |
| 2026-12-03 | O6 (catalog)               | `rg -c supportsMidConvoSystemMessages scripts/models.generated.ts` → exit 1 with no output: zero declarations (rg's convention for no matching line)                                                                                                                                                                                                                                                                                                                                                                                                            | ok                                                                                                                       |
| 2026-12-03 | O7                         | `rg -n "getShellConfig\|appendUsage\|models\.classify\|openrouter-images\|openrouter-chat-images" src/` → exit 1 (no matches); the #2/#3/#4/#7/#8/#18/#19/#21/#52 suites all green inside the full run                                                                                                                                                                                                                                                                                                                                                          | ok                                                                                                                       |
| 2026-12-03 | O8                         | `rg -q "pi 1\.8\.0 / pi-ai 1\.8\.0" README.md README.es.md` → exit 0; `rg -q "^## \[1\.8\.0\]" CHANGELOG.md` → exit 0; `rg -o "version-[0-9.]+-blue" README*.md` → `version-1.8.0-blue` twice; `rg -c "pi 1\.8\.0 / pi-ai 1\.8\.0 compat" AGENTS.md` → `1`                                                                                                                                                                                                                                                                                                      | ok                                                                                                                       |
| 2026-12-03 | O9                         | `bun test` → 630 pass / 0 fail; `bun run typecheck` → exit 0; scratch copy `/tmp/nan-gen-*` (live tree untouched): `bun run scripts/generate-models.ts` then importing both catalogs, stripping `extras` per entry and `fetchedAt` from the meta → `entries: 13 13`, `ids-equal: true`, `capability-equal: true`, `meta-equal-except-fetchedAt: true`. The run's only textual drift is inside `extras` (families, `hy4` `open_weights` false → true, `hy4` `limit.input` 983010 → 983040) plus `fetchedAt` — reported as F2, not regenerated (D-56-05, D-56-06) | ok                                                                                                                       |
| 2026-12-03 | F1                         | `curl -o /dev/null -w '%{http_code}'` → `https://pi.dev/schemas/mcp.schema.json` **404** (also with a browser UA and a trailing slash), `…/theme.schema.json` **200**, `…/settings.schema.json` **200**                                                                                                                                                                                                                                                                                                                                                         | reported                                                                                                                 |
| 2026-12-03 | wire differential (S1, C2) | two scratch trees — `/tmp/diff17` (pi-ai/pi-coding-agent 1.7.0 + this `src/`) and `/tmp/head18` (this tree, 1.8.0) — drove `provider.streamSimple` over 4 models × `off`/`low`/`max` with a system prompt, one tool and a mid-conversation system message, capturing every request body: `diff bodies-17.json bodies-18.json` → **0 diffs**, 10,722 bytes each. Bodies carry `reasoning_effort` `none`/`low`/`max` per level (`minimal` for `glm5.3`, clamped `high` for `kimi-k3.1-pro                                                                         | max`), `max_tokens`from`buildBaseOptions`, `stream_options.include_usage: true`, no `strict`, one leading system message | ok  |

- 2026-12-03 — F2 folded into this unit by owner order ("F2 fold into this
  PR"). RED corpus `test/catalog-refresh-2026-12-03.test.ts` written first:
  3 pass / 2 fail (hy4 provenance open_weights/limit.input RED against the
  stale 2026-11-17 mirror; fetchedAt RED) — the three capability-invariance
  guards green pre-change by design.

- 2026-12-03 — F2 applied: `bun run generate-models` on the live tree → 20
  changed lines (10 + 10), all inside `extras` mirrors plus `fetchedAt`
  (family labels deepseek-pro/hy/kimi-pro/mimo-flash/qwen-flash/qwen-max,
  `hy4` `open_weights` false→true, `hy4` `limit.input` 983010→983040);
  capability fields untouched. Corpus green (5/0). Gates: `bun test` 635 pass
  / 0 fail / 3420 expect / 48 files, `bun run typecheck` exit 0, README
  parity exit 0, second generator run idempotent (same 10-line diff shape).
  Version 1.8.1 (patch), CHANGELOG `## [1.8.1]`, badges 1.8.1 both READMEs.
  F2 disposition: applied; the verify receipt's advisory F2 is closed.
