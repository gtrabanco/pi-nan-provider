# Issue #58 — Adopción de `supportsMidConvoSystemMessages`

https://github.com/gtrabanco/pi-nan-provider/issues/58

Baseline de partida: `main` @ `8c3b591`, paquete 1.8.0, `devDependencies`
pinned a pi 1.8.0 / pi-ai 1.8.0. `bun test` → 635 pass / 0 fail / 3420 expect /
48 files; `bun run typecheck` → exit 0 (PE-010).

La issue es el plan aprobado por el maintainer (2026-12-03, **opción C**: flag ON
por defecto siguiendo a upstream, con kill-switches global y por modelo, más un
guard auto-reparador de 400). Esta unidad la aplica tal cual: la sonda live **ya
se ejecutó y está registrada en la issue** (§2), así que esta unidad **no gasta
créditos** — no hay ninguna llamada a `api.nan.builders` desde aquí.

`supportsMidConvoToolAdditions` queda fuera (§5): no se declara en el catálogo.

## Verbatim request (frozen)

- **S1** (instrucción viva): "Apply to this repository: issue #58".
- **S2** (issue §1): "`compat.supportsMidConvoSystemMessages: true` en **todos
  los chat models del catálogo**, EXCEPTO:" — tabla: "`deepseek-v4-pro` | `false`
  | upstream `pi-ai/providers/data/deepseek.json` lo deja en false a propósito
  (#12658: \"gets one merged leading prompt\"); su par `deepseek-flash` va en
  true", "`hy4` | `false` | sin sonda (sin créditos para lanzarla)", "`hy4-flash`
  | `false` | sin sonda (sin créditos para lanzarla)". Y: "ON para:
  `deepseek-v4-flash`, `glm5.3`, `glm5.3-flash`, `qwen3.6`, `qwen3.8-flash`,
  `qwen3.8-max`, `qwen4-max`, `kimi-k3.1-pro`, `mimo-v2.6-flash`, `gemma4`."
- **S3** (issue §1, cierre): "También existía `supportsMidConvoToolAdditions`
  (true en 22 entradas de 6 providers). **No se adopta**".
- **S4** (issue §3): "**Global:** `NAN_MIDCONVO_SYSTEM` (= `0`/`false`/`no`
  desactiva; `1`/`true`/`on` fuerza) evaluado en **read-time** en el overlay del
  factory (mismo patrón live-gate que `NAN_NO_ATTRIBUTION`): cambia el `compat`
  de las entradas que sirven `getModels()`/`getAllModels()` sin republish ni
  restart de sesión persistente."
- **S5** (issue §3): "**Por modelo:** override en `~/.pi/agent/models.json` —
  `compat: { \"supportsMidConvoSystemMessages\": false }`. Verificado en pi 1.8.0
  (`dist/core/provider-composer.js#mergeCompat`): es merge por campo, no
  reemplaza el resto de compat keys." / "**Por modelo (administrador del
  paquete):** sacar el id del `MANUAL_OVERRIDES` y regenerar." / "Precedencia a
  documentar: `MANUAL_OVERRIDES` genera el flag; env global lo apaga en read-time
  si está en off; el `models.json` del usuario gana al final (aplica después de
  ambos)."
- **S6** (issue §4.1): "**Catálogo:** en `scripts/model-facts.ts`/`MANUAL_OVERRIDES`:
  `compat.supportsMidConvoSystemMessages: true` en los 10 ids ON con nota de
  procedencia (sonda live 2026-12-03 + upstream 13 familias, #12658); explícito
  `false` para `deepseek-v4-pro`/`hy4`/`hy4-flash` (procedencia: upstream para el
  primero; sin medir los otros). Regenerar con `bun run generate-models`."
- **S7** (issue §4.2): "**Kill-switch read-time:** … env `NAN_MIDCONVO_SYSTEM` en
  el wrapper de `getModels`/`getAllModels` del factory (con el overlay #19 ya
  aplicado). Tests con el patrón del issue-47/#19."
- **S8** (issue §4.3): "**Guard auto-reparador (pierna C):** en
  `src/provider-factory.ts` a nivel de wrapper de stream/streamSimple: si el
  request lleva system messages mid-conversation Y la respuesta es el 400
  genérico de NaN (`Invalid request. Check your request parameters.`, texto no
  clasificable como overflow ni rate-limit), colapsar los system mid-list en la
  cabecera y reintentar **una vez**; registrar el evento (modelo, timestamp,
  `collapsed: true`) en un jsonl acotado junto a los otros artefactos
  (`<agentDir>/nan-http-attempts.jsonl` etc.) para diagnóstico."
- **S9** (issue §4.4): "Invertir el pin del 1.8.0 contract: `\"ninguna entry
declara el flag\"` → `\"solo {ids ON} lo declaran true y {v4-pro, hy4, hy4-flash}
lo declaran false\"`." / "Guard: 400 genérico con system mid-list → colapso +
  reintento 1 vez + row en jsonl; 400 de overflow (classifier #3) NO se toca;
  otros 400 no se reintentan." / "Kill-switch env: off ⇒ ninguna entry lleva el
  flag ⇒ el wire queda byte-idéntico a flag=false."
- **S10** (issue §4.5): "**Docs:** README.md y README.es.md espejo: sección nueva
  (flag, tabla de modelos, kill-switches con precedencia, referencia de sonda),
  actualización de tabla de compat si existe; CHANGELOG; bump versión (PATCH
  sugerido sobre la línea 1.8.0 → `1.8.1`, o MINOR si se prefiere mayor; decidir
  en la PR)."
- **S11** (comentario del owner en la issue): "En el changelog declara para que
  modelos se aplica esta mejora, cuales se quedan fuera porque no sea lo
  recomendable y cuales se han quedado fuera de la prueba por ahora del catálogo
  de NaN."
- **S12** (issue §5): "`supportsMidConvoToolAdditions` (segunda medición si hace
  falta)." / "Sondear `hy4`/`hy4-flash`: sin créditos; quedan en false hasta que
  haya presupuesto o señal de producción."
- **S13** (issue §4.6): "**Post-adopt (observación, no bloqueo):** re-corrida del
  script de jsonl una semana tras publicar: hit ratio en turnos con delta para
  los ids adoptados". No bloquea esta unidad: se registra como observación
  posterior, no como tarea abierta.

## Acceptance criteria

| id  | S#         | Criterion                                                                                                                                                                                                                                                                                                                 | Check                                                                                                                                                                                                                                                                                                                       |
| :-- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S2, S6 | The generated catalog declares `compat.supportsMidConvoSystemMessages` on every chat entry: `true` on exactly the ten ON ids, `false` on `deepseek-v4-pro`, `hy4` and `hy4-flash`. Every ON/OFF carries provenance in the entry's notes (probe + upstream 13 families / upstream #12658 / unmeasured).                    | `bun test test/issue-58-mid-convo-system.test.ts` exits 0; its catalogue group asserts the 13 declarations, the note citations and that no entry declares `supportsMidConvoToolAdditions`                                                                                                                                   |
| C2  | S2, S6     | The catalogue is reproducible from its sources: `bun run generate-models` on a scratch copy of the tree emits the same 13 ids with the same capability data, and the model-facts validation inside the generator accepts the new `compat` value.                                                                          | scratch `bun run scripts/generate-models.ts` exits 0 and a field diff against the committed catalog prints `capability-equal: true`                                                                                                                                                                                         |
| C3  | S2, S9     | The wire change is real: a transcript with a system message after the head is sent with that message **in place** for an ON model (two `system` entries on the request body) and collapsed into the head for an OFF model (one `system` entry holding both texts).                                                        | `bun test test/issue-58-mid-convo-system.test.ts` exits 0 (wire group, injected fetch)                                                                                                                                                                                                                                      |
| C4  | S4, S7, S9 | The read-time kill-switch works without a republish: `NAN_MIDCONVO_SYSTEM=0` ⇒ no entry served by `getModels()`/`getAllModels()` carries the flag and the request is byte-identical to `flag=false`; `=1` forces `true` even on `deepseek-v4-pro`; unset keeps the catalog value.                                         | `bun test test/issue-58-mid-convo-system.test.ts` exits 0 (kill-switch group)                                                                                                                                                                                                                                               |
| C5  | S8         | The self-repairing guard: a NaN generic 400 on a request that carries mid-conversation system messages is collapsed and retried exactly once, the turn completes from the retry, and one bounded jsonl row (`model`, `observed_at`, `collapsed: true`) is recorded.                                                       | `bun test test/issue-58-mid-convo-system.test.ts` exits 0 (guard group): 2 fetch calls, second body collapsed, one sink row                                                                                                                                                                                                 |
| C6  | S8, S9     | The guard stays out of every other error path: an over-window generic 400 is left to the issue #3 classifier (no retry, no row), a non-generic 400 or a non-400 is not retried, and a request without mid-conversation system messages is untouched.                                                                      | `bun test test/issue-58-mid-convo-system.test.ts` exits 0 (guard-scope group)                                                                                                                                                                                                                                               |
| C7  | S3, S12    | `supportsMidConvoToolAdditions` is not adopted and `hy4`/`hy4-flash` stay unprobed-and-false; no code path sends tool additions.                                                                                                                                                                                          | `rg -c supportsMidConvoToolAdditions scripts/models.generated.ts src/` prints no matches (rg exits 1); catalogue group asserts `hy4`/`hy4-flash` are `false`                                                                                                                                                                |
| C8  | S10, S11   | Both READMEs carry the mirrored section (flag, model table, kill-switches with precedence, probe reference) with identical heading structure and the real peer floor; the CHANGELOG names which models get the improvement, which stay out because it is not recommended, and which are out only for lack of measurement. | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 (the level sequence — the heading TEXT is Spanish in the mirror, so a full-line diff can never pass; D-58-10); `rg -c NAN_MIDCONVO_SYSTEM README.md README.es.md` prints `≥1` for both; CHANGELOG cites `deepseek-v4-pro`, `hy4`, `hy4-flash` |
| C9  | S10        | `package.json` is `1.8.1`, both README badges read `version-1.8.1-blue`, and `AGENTS.md` records the adoption (the 1.8.0 bullet's "not adopted / gated on a probe" statement becomes the adopted fact).                                                                                                                   | `bun -e` prints `1.8.1`; `rg -o "version-[0-9.]+-blue" README*.md` → two `1.8.1`; `rg -c "supportsMidConvoSystemMessages" AGENTS.md` ≥ 1                                                                                                                                                                                    |
| C10 | S1         | The declared gates pass and the pre-existing behaviour is preserved: `bun test`, `bun run typecheck`, and every pre-existing suite (including the inverted 1.8.0 pin) green with no pre-existing case weakened.                                                                                                           | `bun test` exits 0 with ≥635 pass; `bun run typecheck` exits 0; `bun test test/pi-ai-1-8-0-contract.test.ts` exits 0                                                                                                                                                                                                        |

## Scope notes

- **No live probe in this unit** (the issue's §2 tables are the approved record).
  `hy4`/`hy4-flash` stay `false` until someone measures them; that gap is
  documented, never filled with a guess.
- **The flag enters through `NAN_COMPAT`** (the shared compat layer, where
  `supportsFinishReason`/`supportsUsageInStreaming` already live with their
  provenance) as the default for every catalog model, and the three exclusions
  carry their own `MANUAL_OVERRIDES` field + note. §1's "true on the 10 ids" is
  satisfied by the default reaching them, and it is what makes a future
  models.dev entry follow upstream instead of silently collapsing. An
  uncatalogued live id (placeholder, never probed) keeps pi-ai's default
  (`undefined` ⇒ collapse) — a claim about a model nobody measured would be a
  fabrication.
- **The guard is placed inside the #3 classifier** so it sees the raw gateway
  text and can decide before the classifier rewrites it, and it skips any
  request whose estimated size already exceeds the model window — that 400 is
  the classifier's, per §4 (S8/S9).
- **`NAN_MIDCONVO_SYSTEM=off` deletes the key** instead of writing `false`:
  `detectCompat()` already defaults the flag to `false` (PE-002), so the two are
  identical on the wire and the "ninguna entry lleva el flag" wording of S9 holds.
- **No `models.json` handling is written here**: pi's `mergeCompat` already
  composes a user override per field after the provider's catalog entry (S5,
  PE-004); the README documents the precedence.

## Evidence

| date       | work                                                                                                    | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | checks                                                                                                                                                                                                 |
| :--------- | :------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | baseline (pre-change)                                                                                   | `bun test` → 635 pass / 0 fail / 3420 expect / 48 files at `8c3b591`; `bun run typecheck` → exit 0; `git status` clean                                                                                                                                                                                                                                                                                                                                                                                               | ok                                                                                                                                                                                                     |
| 2026-12-03 | PE-002, PE-005, PE-006, PE-009 (pinned code)                                                            | `rg -n supportsMidConvoSystemMessages node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js` → line 80 (`resolveTranscript`), 507/837 (tool mode), 1262 (`detectCompat` default `false`), 1308 (`??` merge); `rg -o 'supportsMidConvoSystemMessages":true' -l …/dist/providers/data/*.json` → **13 files**, `…                                                                                                                                                                                           | wc -l`→ **121 entries**;`deepseek.json`carries it on`chat:deepseek-flash`and not on`chat:deepseek-v4-pro`; `mergeCompat`at`dist/core/provider-composer.js:9-24`; root exports at `dist/index.js:13,21` | ok  |
| 2026-12-03 | RED corpus (S2/S6/S8/S9)                                                                                | scratch tree `/tmp/nan-red58-*` = `git archive 8c3b591` + `node_modules` symlink + a probe using only the base API: **0 pass / 3 fail** — (a) no entry declares the flag, (b) the ON model's body carries `["system","user"]` instead of `["system","user","system"]`, (c) the generic 400 is not retried (`g.calls()` 1, `stopReason` `error`)                                                                                                                                                                      | ok                                                                                                                                                                                                     |
| 2026-12-03 | O1, O3, O4, O5, O6, O7, O10                                                                             | `bun test test/issue-58-mid-convo-system.test.ts` → **21 pass / 0 fail / 141 expect** (catalogue 13 declarations + 3 provenance notes + no tool-additions; wire in place vs collapsed; kill-switch off/on/unset + the byte-for-byte comparison; guard retry, single retry, receipt, sidecar bound; guard scope: over-window, non-generic 400, non-400, no-mid, OFF model; classifier composition)                                                                                                                    | ok                                                                                                                                                                                                     |
| 2026-12-03 | O2                                                                                                      | `bun test test/issue-47-model-facts.test.ts` → **53 pass / 0 fail / 824 expect** (the `compat` provenance stays truthful per model); scratch copy `/tmp/nan-gen58-*`: `bun run scripts/generate-models.ts` → exit 0, then importing both catalogs prints `entries: 13 13`, `capability-equal: true`, `meta-equal-except-fetchedAt: true`, `extras-equal: true`                                                                                                                                                       | ok                                                                                                                                                                                                     |
| 2026-12-03 | O8                                                                                                      | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c NAN_MIDCONVO_SYSTEM README.md README.es.md` → `README.md:3`, `README.es.md:3`; `rg -c supportsMidConvoSystemMessages README*.md` → 1 + 1 (the Features row is separate)                                                                                                                                                                                                                                                       | ok                                                                                                                                                                                                     |
| 2026-12-03 | O9                                                                                                      | `bun -e 'console.log(require("./package.json").version)'` → `1.8.1`; `rg -o "version-[0-9.]+-blue" README*.md` → `version-1.8.1-blue` twice; `rg -c supportsMidConvoSystemMessages AGENTS.md` → `10` (the #56 bullet corrected, the #58 facts bullet, the model checklist)                                                                                                                                                                                                                                           | ok                                                                                                                                                                                                     |
| 2026-12-03 | O11                                                                                                     | `rg -c "deepseek-v4-pro" CHANGELOG.md` → `6` and `rg -c "hy4-flash" CHANGELOG.md` → `4`; the `## [1.8.1]` section names the ten applied ids, the `deepseek-v4-pro` exception (upstream #12658) and the `hy4`/`hy4-flash` unmeasured exclusion                                                                                                                                                                                                                                                                        | ok                                                                                                                                                                                                     |
| 2026-12-03 | O10 (code)                                                                                              | `rg -c supportsMidConvoToolAdditions scripts/models.generated.ts src/` → no output, exit 1 (zero declarations, zero references)                                                                                                                                                                                                                                                                                                                                                                                      | ok                                                                                                                                                                                                     |
| 2026-12-03 | O12                                                                                                     | `bun test` → **656 pass / 0 fail / 3577 expect / 49 files** (635 before + 21 new, no pre-existing case weakened); `bun run typecheck` → exit 0; `bun test test/pi-ai-1-8-0-contract.test.ts` → 12 pass / 0 fail / 44 expect                                                                                                                                                                                                                                                                                          | ok                                                                                                                                                                                                     |
| 2026-12-03 | wire differential (C3, C10)                                                                             | two trees — `/tmp/nan-red58-*` (base `src/`) and this tree — drove `provider.streamSimple` over `deepseek-v4-flash` × `off`/`low`/`max`, `deepseek-v4-pro` × `off`/`low`/`max`, plus the mid-conversation cases for `deepseek-v4-pro` (OFF) and `glm5.3` (ON), capturing every request body: **8 bodies, one expected difference** — the three `plain-flash` + three `plain-pro` + `mid-pro` bodies are byte-identical, and `mid-glm53` is the requested change (`["system","user"]` → `["system","user","system"]`) | ok                                                                                                                                                                                                     |
| 2026-12-03 | live-tree event (reported, not this unit's)                                                             | a concurrent session committed `0df02f3` at 18:06 while this tree was dirty; it carries this unit's `AGENTS.md` text and the `package.json` 1.8.1 bump and, on its own, deletes the `CLAUDE.md` alias and its `package.json#files` entry                                                                                                                                                                                                                                                                             | reported                                                                                                                                                                                               |
| 2026-12-03 | correction batch on the EXTERNAL VERIFY advisories (1, 2, 3, 5 fixed; 4 kept as release-scoped history) | RED first: `rg` found the 7 probe-coverage overstatement sites, both `3549` annotations and no supersession note in the #56 records (exit 1); after the fixes the same patterns print nothing, `rg -c "Superseded by issue #58"` matches both #56 files, `bun test` → **656 pass / 0 fail / 3577 expect / 49 files**, `bun run typecheck` → exit 0, README `^#{2,4} ` heading diff → exit 0, badges/`package.json` untouched at 1.8.1                                                                                | ok                                                                                                                                                                                                     |

## Log

- 2026-12-03 — Unidad abierta en `main` @ `8c3b591` (árbol limpio, 1.8.0).
  Intent resuelto del estado: no había unidad ni rama para #58 → `proceed` con la
  unidad nueva. Ledgers (`planning-evidence.md`, `planning-obligations.md`, estas
  criterias) cortados antes de la primera línea de código.

- 2026-12-03 — P1: RED corpus first (`test/issue-58-mid-convo-system.test.ts`, 21 cases,
  plus the inverted declaration group in `test/pi-ai-1-8-0-contract.test.ts`), validated
  against the base commit in `/tmp/nan-red58-*`: the three frozen failures reproduce
  (no entry declares the flag; the ON model's request carries one collapsed system
  message; the generic 400 is not retried). Catalogue applied through `NAN_COMPAT` +
  `MANUAL_OVERRIDES` (D-58-01), regeneration reproducible field by field.
- 2026-12-03 — P2: read-time kill-switch (`src/mid-convo-system.ts`,
  `applyMidConvoSystemSetting` wired into `withStaleCatalogOverlay` after the #19 overlay).
- 2026-12-03 — P3: repair guard (`withMidConvoSystemGuard`) inside the #3 classifier, with
  the bounded sidecar; scope rules per D-58-04/D-58-05/D-58-06.
- 2026-12-03 — P4: READMEs EN+ES (new section + Features row), CHANGELOG 1.8.1, version
  1.8.1, `AGENTS.md` facts bullet, and the C8 parity correction (D-58-10).
- 2026-12-03 — Live-tree event, not this unit's work: a concurrent session committed
  `0df02f3` (`docs(agents): new-model mid-convo checklist; drop CLAUDE.md alias`) while
  this unit's tree was dirty; that commit swept in this unit's `AGENTS.md` edits and the
  `package.json` 1.8.1 bump, and on its own deletes the `CLAUDE.md` alias plus its
  `package.json#files` entry. Nothing was reverted here; the collision is reported in the
  handoff so the owner decides whether both changes belong in one release.

- 2026-12-03 — Correction batch after the external verification (advisories 1/2/3/5
  addressed, advisory 4 kept): the probe-coverage claims across CHANGELOG/READMEs/AGENTS/
  `src/mid-convo-system.ts` now follow issue #58 §1–§2 (five probed live, five approved
  by upstream/family probe + property), O12's expect count corrected 3549 → 3577 here and
  in `docs/LOGS.md`, and dated supersession notes annotated the #56 unit records. No
  obligation status flipped — every validator was already green and re-ran green.
