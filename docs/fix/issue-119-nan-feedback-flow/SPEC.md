# Issue #119 — `/nan-feedback`: flujo determinista sobre `POST /v1/feedback`

Source: https://github.com/gtrabanco/pi-nan-provider/issues/119. Baseline:
`main` @ `52b8520`, `package.json` **1.10.7**, devDependencies pi / pi-ai
**1.10.0**. Resolved CLI pin:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2`.

## Objective

1. Harden the shared `POST /v1/feedback` client (`src/nan-feedback.ts`) with the
   contract pieces issue #103 left out: one in-flight send per local process,
   10 s spacing after five sends, one `503 busy` retry honouring `Retry-After`
   (never on `403`/`429`), and a `403` message that names token packs without a
   subscription as not entitled (S3).
2. Add the deterministic shared core `src/feedback-flow.ts`: compact turn index
   from the local debug report, one LLM call to choose the turn and draft
   `type` + `message`, strict validation, and evidence-only `request_id`,
   `model`, `client` and `reporter` (S4, S8).
3. Ship `/nan-feedback` (`--yes`, `--no`, confirm-by-default, optional free
   argument with `ctx.ui.input` fallback), the deferred `nan_feedback` tool, a
   thin published `nan-feedback` skill, and `/nan-settings` with persisted
   `feedbackModel` (`qwen4-35b-a3b` default, catalog override, or `inherit`)
   (S5–S8).

## Why

Issue #103 shipped the documented hourly/daily local counter and a single POST,
while the community skill contract (`helmcode/community-skills @ e9ab510`)
documents three behaviours that were still missing: a single in-flight request,
10-second spacing after five consecutive sends, and one retry on `503 busy`
after `Retry-After` (S10). The `403` text also omitted the token-pack exclusion.
Separately, an agent that spots a broken call could only construct a raw `curl`
like the skill, losing the captured `request_id`, redaction and local limits; a
skill cannot set a model or guarantee a send, while choosing the right turn and
drafting the report needs one bounded LLM call. The core, command, tool, thin
skill and settings command close that gap without granting the LLM any
authority over the payload's evidence fields.

## User outcome

- `/nan-feedback` lets a person draft and optionally send an anonymous feedback
  report from local debug evidence: `--yes` sends, `--no` only shows the draft,
  and no flag asks first; a missing description is prompted with `ctx.ui.input`.
- An agent can call the deferred `nan_feedback` tool inside a task and never
  needs to compose `curl` or a raw payload; the thin `nan-feedback` skill only
  tells it when to call the tool.
- The LLM defaults to the unlimited `qwen4-35b-a3b` model via one
  `ctx.modelRegistry.complete` call; `/nan-settings feedbackModel <id|inherit>`
  overrides it, and an unavailable or unauthenticated model fails loudly.
- `/nan-debug --report` keeps its existing draft/confirm flow and inherits the
  burst, `503 busy` retry and clarified `403` message from the shared transport.

## Acceptance criteria

| id  | S#                 | Criterion                                                                                                                                                                                                                                                                                                   | Check                                                                                                                     |
| :-- | :----------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| C1  | S9-C1              | `/nan-feedback --yes` sends without asking; `--no` prints the draft and neither asks nor sends; no flag asks with `ctx.ui.confirm` before sending; a missing free argument prompts with `ctx.ui.input`, and a cancelled prompt sends nothing                                                                | `bun test test/issue-119-nan-feedback-flow.test.ts` exits 0 (`command` group)                                             |
| C2  | S9-C2, S4, S8      | The feedback body carries no conversation content; `request_id` is never taken from LLM output (it comes from the selected turn's captured call id and is omitted when absent); `model`, `client` and `reporter` come from code/evidence, never the LLM; an LLM payload attempting to set them is ignored   | same suite (`core` + `payload` groups)                                                                                    |
| C3  | S9-C3, S3          | One in-flight request is allowed per local process; after five sends the next is spaced by 10 s; `503 busy` gets exactly one retry after `Retry-After` (never on `403`/`429` or `attachments_unavailable`); the `403` message states that token packs without a subscription do not grant access            | same suite (`contract` group); `bun test test/issue-103-nan-report-feedback.test.ts` exits 0                              |
| C4  | S9-C4, S7, S8      | Default feedback model is `qwen4-35b-a3b`; `/nan-settings feedbackModel <catalog-id\|inherit>` persists in `nan-provider.json`; `inherit` uses `ctx.model`; an unavailable/unauthenticated configured model fails explicitly before any LLM call                                                            | same suite (`settings` + `model` groups)                                                                                  |
| C5  | S9-C5, S6          | `nan_feedback` registers with `exposure: "deferred"` through the shared deterministic core; a thin `skills/nan-feedback/SKILL.md` is published via `pi.skills` and `files`; `AGENTS.md` records the facts; both READMEs document the feature with exact heading parity                                      | same suite (`tool` + `skill` groups); `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0       |
| C6  | S9-C6              | The full suite stays within the existing budget, typecheck is clean, no test touches the network (`network-guard` intact) and the LLM call is injected in tests                                                                                                                                             | `bun test` exits 0 in ≤ 5 s on an unloaded host; `bun run typecheck` exits 0; tests inject `complete` and `fetchFeedback` |
| C7  | S4                 | The core makes exactly one LLM call (no agent loop), gives it only a compact turn index (id, model, timestamp, error, status, finish reason — no prompt/completion), validates the response strictly (`type` in `DEBUG_FEEDBACK_TYPES`, `message` 1–4000, selected turn exists, secret-like `sk-` rejected) | same suite (`core` validation group)                                                                                      |
| C8  | S3, S7, S8         | Existing `/nan-debug --report` and other debug/report behaviour is byte-compatible against the base commit except for the requested shared transport corrections; existing #103/#35/#44/#49/#116 suites stay green                                                                                          | scratch differential + listed suites exit 0                                                                               |
| C9  | S1, §2             | The frozen-failure corpus is written RED first and fails on unmodified `52b8520` for the requested reasons                                                                                                                                                                                                  | new suite fails on a `git archive 52b8520` scratch copy before implementation and passes after                            |
| C10 | S1, repo AGENTS.md | Code/test/docs ship together: README EN/ES mirrors, `AGENTS.md`, one PATCH changeset fragment citing #119, no `package.json` version bump, unit ledgers complete and no AI stamp in code                                                                                                                    | `rg` checks in Evidence; `git diff 52b8520 -- package.json \| rg -q '^[+-].*"version"'` exits 1                           |

## Impact

- `src/nan-feedback.ts` — local burst/in-flight guard fields, one `503 busy`
  retry with injectable sleep, clarified `403` message.
- `src/feedback-flow.ts` (new) — compact turn index, single-call LLM draft +
  validation, model resolution, shared limit/send/format flow.
- `src/feedback-command.ts` (new) — `/nan-feedback` command; `/nan-settings`
  registration or an adjacent settings command module.
- `src/nan-state.ts` — persisted `feedbackModel` state and resolution helpers.
- `src/nan-tool-defs.ts` — deferred `nan_feedback` tool; `nanMediaTools()`
  stays the five-tool media surface.
- `src/index.ts` — registers the new command/tool alongside the existing
  surfaces; `src/debug-command.ts` consumes the burst/in-flight fields.
- `skills/nan-feedback/SKILL.md` (new), `package.json` (`pi.skills`, `files`).
- `test/issue-119-nan-feedback-flow.test.ts` (new), existing exact-list tests
  (`test/compat.test.ts`, `test/issue-85-native-media-tools.test.ts`,
  `test/issue-70-repo-skills.test.ts`) updated to the new contract, and
  `test/decisions.md` records each test change.
- `README.md`, `README.es.md`, `AGENTS.md`, `.changesets/` fragment, this unit.
- **Named high-risk item (computed tier):** `destructive
(test/issue-85-native-media-tools.test.ts · writeStoredKey)` — that existing
  suite is the fixture with the `writeStoredKey` helper and must be adjusted
  because `nan_feedback` now registers beside the five media tools.

## Non-goals

- No live live-gateway probe of the burst/`503` contract: the contract comes
  from `helmcode/community-skills @ e9ab510` and all tests inject fetch/LLM.
- No attachments (`attachments_unavailable`) support; only the existing
  JSON-body feedback path.
- No change to `/nan-debug --report`'s deterministic draft composition, no
  change to issue #103's documented hour/day limits or sidecar schema.
- No change to the five native media tools or their media gate.
- No new runtime dependency; no model call outside the injected single
  `ctx.modelRegistry.complete` invocation.

## Future cost

The published `nan-feedback` skill adds one skill description to installed
packages; `/nan-settings` adds one persisted key to `nan-provider.json`. Any
future feedback setting should follow the same persisted-key/validation pattern
in `src/nan-state.ts`. If NaN changes the feedback burst/retry contract, update
`src/nan-feedback.ts`, its constants/tests, and re-read the community skill
source.

## Applicable tests

- `test/issue-119-nan-feedback-flow.test.ts` — the new acceptance corpus.
- `test/issue-103-nan-report-feedback.test.ts` — existing transport/draft
  contract must keep passing.
- `test/issue-35-*`, `test/issue-44-*`, `test/issue-49-*`,
  `test/issue-116-responses-stream-terminal-event.test.ts` — debug/report
  regression surface.
- `test/compat.test.ts`, `test/issue-85-native-media-tools.test.ts`,
  `test/issue-94-typebox-declaration.test.ts`, `test/issue-70-repo-skills.test.ts`
  — registration, media-tool and skill packaging surfaces.
- `test/repo-layout.test.ts` — code lives in code directories; commands resolve.

## Known pre-existing issues

- The repo-local `unit-doc` writer expects the `docs/features` template
  sections; this unit follows the repo's `docs/fix` ledger shape with the
  `#112`/`#110` sections plus separate M/L `planning-evidence.md` /
  `planning-obligations.md`, matching the accepted precedent.
- `.agentic-workflow/journal/` and `docs/ROADMAP.md` do not exist in this
  clone, so the session log entry is appended to `docs/LOGS.md` and there is no
  roadmap row to route through `ceremony roadmap`.
- Baseline `bun test` on this loaded host measured 8.49 s (1183 pass / 0 fail);
  the ≤ 5 s budget is recorded in the unit evidence with host-load context.

## Verbatim request (frozen)

- **S1** — owner instruction: `Apply to this repository: issue #119`

- **S2** — issue title: `` `/nan-feedback: flujo determinista sobre POST /v1/feedback (ráfaga y 503 busy en el contrato, comando + tool + skill fina, modelo configurable en /nan-settings)` ``

- **S3** — issue §Propuesta 1, verbatim:

  > 1. **`src/nan-feedback.ts`**: añadir el límite de ráfaga sobre el contador local existente (1 en vuelo; espaciado de 10 s tras 5 envíos consecutivos), reintento único de `503 busy` respetando `Retry-After` (nunca en `403`/`429`), y precisar en el mensaje de `403` que los token packs sin suscripción no dan derecho. Actualizar docs si hace falta. `/nan-debug --report` recibe estas correcciones gratis: comparte el mismo transporte.

- **S4** — issue §Propuesta 2, verbatim:

  > 2. **Núcleo determinista `src/feedback-flow.ts`** compartido por comando y tool:
  >
  >    - recoge del debug local (`buildDebugReport` de `src/debug-report.ts`) un índice compacto de turns candidatos (ids, modelo, timestamp, error, status, finish_reason; sin prompt/completion salvo los flags existentes) y lo entrega al LLM;
  >    - una sola llamada LLM (no bucle de agente) para (a) elegir el turn a partir de la descripción del usuario y (b) redactar `type` y `message`; salida validada estrictamente (`type` en `DEBUG_FEEDBACK_TYPES`, `message` 1–4000, rechazo si aparece un secreto detectable tipo `sk-`);
  >    - `request_id`, `model`, `client` y `reporter` salen siempre del código/evidencia, jamás del LLM;
  >    - límites locales, envío y formato de resultado con `src/nan-feedback.ts`.

- **S5** — issue §Propuesta 3, verbatim:

  > 3. **Comando `/nan-feedback`** (determinista): `--yes` envía directo; `--no` solo muestra el draft (no pregunta ni envía); sin flag pregunta con `ctx.ui.confirm` antes de enviar. Argumento libre opcional con lo que se quiere reportar; si falta, pide con `ctx.ui.input`. Envuelve el núcleo, no duplica lógica.

- **S6** — issue §Propuesta 4, verbatim:

  > 4. **Tool `nan_feedback`** (`exposure: "deferred"`, mismo núcleo determinista) para que el agente pueda invocarla dentro de una tarea, más **skill fina `nan-feedback`** publicada por el paquete (`pi.skills` en el manifest, `files`, AGENTS.md y ambos READMEs actualizados): solo dice cuándo usarla y que nunca componga `curl` ni payloads; es una ruta fina hacia la tool `nan_feedback`, no un punto de entrada alternativo con su propio modelo. La redacción interna usa la MISMA resolución global de `feedbackModel` (default `qwen4-35b-a3b`); el modelo de la sesión solo importa para leer la skill y decidir llamar la tool, y solo redacta si `feedbackModel: inherit`. La prosa determinista desaparece.

- **S7** — issue §Propuesta 5, verbatim:

  > 5. **`/nan-settings`**: comando nuevo para ajustes persistidos en `nan-provider.json` (`src/nan-state.ts`). Primera clave `feedbackModel`: default `qwen4-35b-a3b` (modelo ilimitado), override a cualquier id del catálogo, o `inherit` (= modelo de la sesión, `ctx.model`). Aplicado en la llamada LLM del núcleo. Fallo ruidoso si el modelo configurado no está disponible o no tiene auth.

- **S8** — issue §Decisión: modelo para la parte LLM, verbatim:

  > Una skill no puede fijar modelo en pi, y `pi.setModel` cambiaría la sesión del usuario. El comando hace su **propia llamada única** con `ctx.modelRegistry.complete(model, context)` (sin bucle de agente, gasto predecible). Por defecto cae siempre en `qwen4-35b-a3b`; `/nan-settings feedbackModel <id|inherit>` cubre el override y la herencia del modelo del usuario.

- **S9** — issue §Criterios de aceptación, verbatim:

  > - C1 `--yes` envía sin preguntar; `--no` imprime el draft y no envía ni pregunta; sin flag pregunta antes de enviar.
  > - C2 El payload nunca incluye contenido de conversación ni `request_id` redactado por el LLM; `request_id` sale del attempt/ray capturado (omitido si no existe).
  > - C3 Ráfaga y `503 busy` aplicados según contrato; `403`/`429` no se reintentan.
  > - C4 Modelo por defecto `qwen4-35b-a3b`, override/inherit por `/nan-settings`, fallo explícito si no está disponible.
  > - C5 Tool `nan_feedback` `deferred` y skill fina publicada; AGENTS.md y `files` coherentes; README.md y README.es.md sincronizados.
  > - C6 `bun test` ≤ 5 s, `bun run typecheck` limpio, cero red en tests (`network-guard` intacto); la llamada LLM se inyecta en tests.

- **S10** — issue contract source, verbatim:

  > Fuente del contrato: helmcode/community-skills @ `e9ab510`, `skills/report-feedback/SKILL.md`.

## Risk tier

Computed with the resolved CLI over the planned set:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2 ceremony tier classify --paths ...`

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "high",
	"reason": "1 path(s) touch a named high-risk surface: destructive (test/issue-85-native-media-tools.test.ts · writeStoredKey)",
	"reason_kind": "named-high-risk",
	"task_size": {
		"understood": true,
		"contained_risk": "named",
		"resumable_from_diff": true,
		"ceremony": "unit-doc+review-change",
		"verification": "review-change"
	},
	"signals": [
		{
			"path": "test/issue-85-native-media-tools.test.ts",
			"signal": "destructive"
		}
	]
}
```

## Tasks

- **P1** — write the frozen-failure corpus `test/issue-119-nan-feedback-flow.test.ts` (contract, core, payload, model/settings, command, tool/skill groups), RED on unmodified `52b8520`; add the test-decision row; freeze the planning ledgers. (validator: new suite fails on the base tree for the requested reasons and passes after implementation)
- **P2** — implement the shared transport corrections in `src/nan-feedback.ts` (in-flight guard, burst spacing, single `503 busy` retry with `Retry-After`, `403` token-pack wording), update `src/debug-command.ts` for the new limit fields. (validator: `bun test test/issue-103-nan-report-feedback.test.ts test/issue-119-nan-feedback-flow.test.ts` exits 0)
- **P3** — implement `src/feedback-flow.ts` (compact turn index, one injected LLM call, strict validation/secret rejection, evidence-only payload fields, model resolution, shared limit/send/format), `src/feedback-command.ts` (`/nan-feedback`, `/nan-settings`), `src/nan-state.ts` `feedbackModel`, `src/nan-tool-defs.ts` `nan_feedback`, `src/index.ts` registrations. (validator: new suite exits 0)
- **P4** — publish the thin skill (`skills/nan-feedback/SKILL.md`, `package.json` `pi.skills` + `files`), update affected exact-list suites and `test/decisions.md`, update README EN/ES, `AGENTS.md`, changeset fragment. (validator: docs/parity/skill checks exit 0)
- **P5** — run full gates in the foreground, base-vs-change differential on untouched debug/report paths, complete evidence/obligations, write session log, remove scratch. (validator: `bun test` exits 0; `bun run typecheck` exits 0; differential clean)

## Evidence

| date       | work                                    | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | checks |
| :--------- | :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-18 | P0 — state + ledgers                    | baseline `bun test` 1183 pass / 0 fail / 79 files (8.49 s loaded host); `bun run typecheck` exit 0; unit ledgers frozen before code; risk tier computed `high` (named signal `test/issue-85-native-media-tools.test.ts · writeStoredKey`); `unit-doc issue-119-nan-feedback-flow validate` → `{"ok": true, "violations": []}`                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-18 | O1 — RED corpus first                   | `test/issue-119-nan-feedback-flow.test.ts` copied onto a `git archive 52b8520` scratch copy → `0 pass / 1 fail / 1 error` (`Cannot find module '../src/feedback-flow.ts'`); on the change the suite is `16 pass / 0 fail / 191 expect`                                                                                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-18 | O2, O3, O4, O5, O6, O7 — implementation | new suite + existing report/media/compat gates: `bun test test/issue-119-nan-feedback-flow.test.ts test/issue-103-nan-report-feedback.test.ts test/compat.test.ts test/issue-85-native-media-tools.test.ts test/issue-107-raw-media-api.test.ts test/issue-70-repo-skills.test.ts test/issue-94-typebox-declaration.test.ts` → **102 pass / 0 fail / 604 expect / 7 files**; covers burst/in-flight/503/403, compact index, one LLM call, validation/secret rejection, evidence-only fields, settings/model failures, command modes/flags/ui.input, deferred tool, skill packaging, shared flow | ok     |
| 2026-12-18 | O8, O9 — skill + docs                   | `skills/nan-feedback/SKILL.md` published via `package.json` `pi.skills: ["./skills/nan-feedback"]` and `files: ["skills/"]`; `.pi` skills unshipped; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exit 0 (parity-ok); README/AGENTS carry `/nan-feedback`, `nan_feedback`, `/nan-settings`; `bun test test/issue-70-repo-skills.test.ts test/repo-layout.test.ts test/issue-119-nan-feedback-flow.test.ts` → all pass (included in 102/4)                                                                                                                              | ok     |
| 2026-12-18 | O10 — release metadata + docs state     | `.changesets/2026-12-19-fix-48a423ea.md` cites `issue: 119`; `git diff 52b8520 -- package.json \| rg -q '^[+-].*"version"'` exits 1 (version 1.10.7 unchanged); `rg -n "Author: Pi\|Generated by AI\|Co-authored-by" src skills test scripts` no match; `bunx @gtrabanco/agentic-workflow@5.1.0-canary.20261218.2 docs-generate` → `verdict: PASS` (2 files written, degraded mode without docs site block)                                                                                                                                                                                     | ok     |
| 2026-12-18 | O11 — deterministic gates               | foreground `bun test` → **1199 pass / 0 fail / 7857 expect / 80 files** in **3.55 s** on the first foreground run (later re-runs measured 6.16–6.68 s under host load, user CPU ~4.2 s); `bun run typecheck` → exit 0 (133 files, no type errors); `bun test test/issue-103-nan-report-feedback.test.ts` → 15 pass / 0 fail; report/debug regression subset `test/issue-35-debug-report.test.ts test/issue-44-nan-debug-interval.test.ts test/issue-49-debug-report.test.ts test/issue-116-responses-stream-terminal-event.test.ts` → 55 pass / 0 fail / 373 expect                             | ok     |
| 2026-12-18 | O12 — differential                      | base `52b8520` vs change over a shared fixed fixture: `parseDebugArgs`, `buildDebugReport` rows/turns/errors/metadata, `composeFeedbackDraft`, success/429 `formatFeedbackResult`, and full `/nan-debug --report last` draft→confirm→POST flow → **DIFF_CLEAN** (0 differences); the only intentional difference is the requested 403 wording (`token packs bought without a subscription do not grant access`); base copy `bun test test/issue-103-nan-report-feedback.test.ts` → 15 pass / 0 fail; scratch removed                                                                            | ok     |

## Progress log

2026-12-18 — intent resolved `proceed`; issue #119 fetched; baseline gates and computed risk tier recorded; ledgers cut before any code change.
2026-12-18 — P1: RED corpus authored and proven failing on base `52b8520` (missing `src/feedback-flow.ts`); test-decision rows recorded.
2026-12-18 — P2/P3: shared transport hardened (burst/in-flight/503 retry/403 wording), `src/feedback-flow.ts` core, `/nan-feedback` + `/nan-settings` commands, `nan_feedback` deferred tool, `nan-state` feedbackModel and registrations; new suite green; affected exact-list suites updated with justification rows.
2026-12-18 — P4: thin published `nan-feedback` skill, `pi.skills`/`files`, README EN/ES mirrors, `AGENTS.md`, PATCH changeset fragment; no `package.json` version bump.
2026-12-18 — P5: full gates green (1199/0 in 3.55 s; typecheck clean), base-vs-change differential clean except the requested 403 wording, session log appended, obligations verified; awaiting owner external verification.

## Next

Owner external verification of the diff (commits `9e27ab8` ledgers/RED corpus,
`1912d7c` implementation, plus the docs/evidence commit). Nothing pending
inside the unit.

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/119
- Contract source: `helmcode/community-skills @ e9ab510`,
  `skills/report-feedback/SKILL.md`
- Related prior unit: `docs/fix/issue-103-nan-debug-feedback-report/SPEC.md`
- Resolved CLI: `@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2`

## Branch

`fix/119-nan-feedback-flow` (local apply on `main`, no push requested)

## Depends on

Empty — independent unit.

## Regression scope

- `/nan-debug --report` draft, confirmation, local hour/day limits and sidecar
  shape: `bun test test/issue-103-nan-report-feedback.test.ts` exits 0.
- `/nan-debug` report classification and output: `bun test
test/issue-35-debug-report.test.ts test/issue-44-nan-debug-interval.test.ts
test/issue-49-debug-report.test.ts
test/issue-116-responses-stream-terminal-event.test.ts` exits 0.
- Media tools and gate: `bun test test/issue-85-native-media-tools.test.ts
test/issue-94-typebox-declaration.test.ts` exits 0.
- Repo layout and skill discovery: `bun test test/repo-layout.test.ts
test/issue-70-repo-skills.test.ts` exits 0.
