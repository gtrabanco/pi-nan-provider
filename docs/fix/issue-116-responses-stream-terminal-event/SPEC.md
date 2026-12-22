# Issue #116 — `/v1/responses` stream closed without a terminal event: breaker extension + debug subtype

https://github.com/gtrabanco/pi-nan-provider/issues/116

Baseline: `main` @ `ab196a5`, `package.json` **1.10.6**, devDependencies pi / pi-ai
**1.10.0**. Baseline gates on `ab196a5`, run in the foreground: `bun test` →
**1167 pass / 0 fail / 7530 expect / 78 files** in 8.02 s; `bun run typecheck` →
exit 0 (PE-001).

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #116"

- **S2** (issue title): "responses: stream cerrado sin evento terminal (HTTP 200) → pi-ai lanza 'stream ended before a terminal response event' y no hay guard propio"

- **S3** (issue body, verbatim):

```text
### Resumen

En una sesión real con `nan/gpt-6.1-sol-responses` (`thinking: high`, contexto ~62% de 1M) NaN devolvió **HTTP 200**, abrió el stream SSE y lo **cerró sin ningún evento terminal** (`response.completed` / `response.incomplete` / `response.failed`). pi-ai exige ese evento en `/v1/responses` y lanza:

```

Error: OpenAI Responses stream ended before a terminal response event
Error: Retry failed after 3 attempts: OpenAI Responses stream ended before a terminal response event

```

Versión: `@gtrabanco/pi-nan-provider@1.10.6`. El retry de pi-ai ya funciona (3 intentos), pero los tres cortaron igual.

### Evidencia (reporte `/nan-debug --report`, ya enviado a NaN por `/v1/feedback`)

```

"message": "Automated report from /nan-debug (pi-nan-provider 1.10.6).\n
Model: gpt-6.1-sol-responses\n
Outcome: error=transport · status=200 · attempts=1 · duration_ms=14151\n
Turn: 2026-12-17T19:37:46.375Z (session 65511de51a6a208e, turn 298)\n
Request id: resp_g3F-…"

```

Ventana de 1 h del mismo `/nan-debug`: 246 turns, 731 http attempts (429: 16, 5xx: 1), **errors: 2** (`rate_limited: 1`, `other: 1`), 0 anomalies, 0 reasoning-only stream, 0 context overflow.

Contexto del turno en el footer de pi: `out 13,989 · in 18,254 · cache r/w 7,272,467/0 · 488.1s`, 62 % de 1M de contexto. El modelo siempre razona (`reasoning_effort: high`) y el stream pasa mucho tiempo en silencio antes de la respuesta.

### Lo que se probó / descartó

- El plugin ya clasifica el error como **`transport`** (`debug-report.ts` matchea `stream ended`) y `/nan-debug --report` lo tomó bien — el diagnóstico no tiene hueco.
- El guard de `reasoning_only_stream` (#21/#63) **no aplica acá**: ese corte llega como `response.incomplete` con `response.nan_truncation.reason: "reasoning_only_stream"` (documentado en el README tras la medición del 2026-12-15), y en este caso no llegó **ningún** evento terminal.
- El attempt quedó en `nan-http-attempts.jsonl` con `status: 200` (el corte es a mitad de stream, no hay `error_type`/`error_code` del gateway).

### Preguntas / pedido

1. ¿Conviene un guard propio para `/v1/responses` que detecte "SSE cerrado sin evento terminal" (contar cortes consecutivos como el circuit breaker del reasoning-only, o al menos un mensaje con `cf-ray` + duración + `attempt_n`), o se deja como el retry genérico de pi-ai?
2. ¿Este corte se puede distinguir del timeout de proxy (~120 s de read-timeout con stream en silencio) y del reasoning-only, para decidir si `x-should-retry` u otro reintento corto tiene sentido?
3. Si NaN lo corrige del lado gateway, este issue se cierra desde el lado del plugin sin cambio.

Relacionado: #110 / #114 (twins `-responses`), #21 / #63 (reasoning-only guard), #2 (el mismo tipo de corte en `/chat/completions`).

```

- **S4** (owner resolution comment 7823786914, 2026-12-17, verbatim):

```text
Gracias por el reporte tan completo — y por enviarlo a NaN por `/v1/feedback`, que es donde corresponde el fix raíz.

## Diagnóstico: sí, es un error del lado servidor

Confirmamos tu lectura. pi-ai (1.10.x) solo acepta un stream de `/v1/responses` que termina en `response.completed`, `response.incomplete` o `response.failed` (`api/openai-responses-shared.js`, el guard final exactamente con el mensaje que ves). El intento documentado en `nan-http-attempts.jsonl` quedó **HTTP 200, sin `error_type` ni `error_code`**: el gateway abrió el SSE y lo cerró sin señalizar nada — no es el 400 genérico, no es un 524 de Cloudflare, no es el corte reasoning-only (ese llega como `response.incomplete` con `response.nan_truncation.reason: "reasoning_only_stream"`, y la ventana reporta 0), y no es overflow (62 % del 1M). La respuesta nunca llegó: el upstream murió/abortó durante los ~488 s de razonamiento silencioso con `thinking: high` — consistentemente con el corte de inactividad documentado (~420 s sin output visible), pero **sin el evento terminal que ese corte sí emite** cuando funciona. Eso es un defecto del gateway que solo NaN puede corregir; el plugin no puede regenerar un evento que nunca llegó.

## Lo que haremos en el plugin (sin esconder que el fallo es del servidor)

Vamos a **extender el circuit breaker** (#63/#73) a esta clase de corte, con dos invariantes de diseño para no ocultar el error del servidor:

1. **El mensaje siempre atribuye el fallo al lado de NaN.** Cuando el breaker tripe (cortes consecutivos de "SSE cerrado sin evento terminal"), el error terminal seguirá siendo no-retryable pero explícito: *el gateway de NaN cerró el stream HTTP 200 sin evento terminal en `/v1/responses`* — con el texto original de pi-ai intacto, el `cf-ray`, `attempt_n`, duración y el `request_id`/call-id cuando esté capturado, para que se pueda escalar directo (recomendamos `cf-ray` en tu lista: lo añadimos al mensaje del breaker además de los sidecars).
2. **La clasificación en `/nan-debug` sigue documentando el error del servidor.** Seguirá siendo `error=transport` con `status: 200` (correcto), y añadiremos la distinción que pides en la pregunta 2: esta clase queda separada del timeout de proxy (~120 s) y del reasoning-only porque llega como throw de pi-ai *después* de un 200 con stream ya abierto; el subtipo nuevo en el reporte hará evidente "el servidor cerró en silencio" para que ni nosotros ni NaN podamos confundirlo con un fallo local. El breaker solo decide **cuándo dejar de reintentar** (evitar quemar 3 intentos de minutos), nunca reescribe el motivo ni oculta la causa raíz.

Con eso, tus 3 preguntas quedan: (1) sí, guard/breaker propio en la próxima PATCH — corpus RED primero, siempre por encima del shared factory; (2) sí, distinguible sin vivisección (throw post-200 de pi-ai), y si tu hipótesis de los ~420 s se sostiene en más ocurrencias, el mensaje lo sugerirá; (3) agreed — si NaN pasa a emitir `response.failed`/`response.incomplete` en cortes, esta clase desaparece y el breaker no vuelve a contar.

Mientras tanto, la mitigación práctica sin release: bajar `thinking` de `high` en turnos gigantes (menos razonamiento silencioso = menos ventana de corte) y dejar que el retry de pi-ai haga su trabajo (que ya es retryable en pi-ai).

*Automated writed using a AI — Escrito automáticamente usando una IA.*

```

## Acceptance criteria

| id  | S#                   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                | Check                                                                                                                                   |
| :-- | :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S2, S4           | A `/v1/responses` stream whose terminal pi-ai error is `OpenAI Responses stream ended before a terminal response event` stays retryable with the original pi-ai message untouched for attempts 1..N; from N+1 on it becomes non-retryable with a message naming the NaN gateway, `HTTP 200`, `/v1/responses`, the original pi-ai text intact, the model id, and captured `cf-ray` / `attempt_n` / `duration_ms` / `request_id`/`call_id` | `bun test test/issue-116-responses-stream-terminal-event.test.ts` exits 0 (`breaker threshold` + `breaker message` groups)              |
| C2  | S4, #63/#73 contract | The same resolved threshold (`env`/persisted) governs both guard classes; `0`/`off` leaves every silent-close cut retryable with the original pi-ai text; clean streams and model changes reset the counter; `stream`/`streamSimple` share one counter; foreign provider models are never rewritten or counted                                                                                                                           | same suite (`threshold 0`, `reset`, `provider scope` groups)                                                                            |
| C3  | S4                   | The breaker message is non-retryable by construction (`isRetryableAssistantError === false`) and not a context overflow (`isContextOverflow === false`) even when metadata/model/duration collide with pi-ai's retryable status-code tokens                                                                                                                                                                                              | same suite (`non-retryable safety` group)                                                                                               |
| C4  | S4                   | `/nan-debug` keeps `error = transport` with the terminal status, adds `error_subtype = "responses_stream_without_terminal_event"` on turns/errors rows and a count in report metadata, and leaves proxy-timeout and reasoning-only rows with `error_subtype = null`                                                                                                                                                                      | same suite (`nan-debug subtype` group)                                                                                                  |
| C5  | S4                   | `--report` feedback draft carries the new subtype when present and stays byte-compatible for rows without it                                                                                                                                                                                                                                                                                                                             | same suite (`feedback draft` group)                                                                                                     |
| C6  | S1, S4               | README EN + ES document the extended breaker and the debug subtype, keep heading-level parity, and AGENTS.md records the verified fact; changeset fragment exists for issue #116 while `package.json` stays 1.10.6                                                                                                                                                                                                                       | heading `diff` prints nothing; `rg` checks in Evidence; `.changesets/*.md` cites 116; `git diff ab196a5 -- package.json` prints nothing |
| C7  | S1                   | Gates stay clean and within the existing suite budget: all tests pass, typecheck clean                                                                                                                                                                                                                                                                                                                                                   | `bun test` exits 0; `bun run typecheck` exits 0                                                                                         |
| C8  | S1, §2               | Frozen-failure corpus written RED first and proven failing on the unmodified tree for the requested reason                                                                                                                                                                                                                                                                                                                               | same suite fails on `ab196a5` before implementation and passes after                                                                    |
| C9  | S1, §6               | Differential against `ab196a5`: existing reasoning-only, marker-less, debug-report and feedback behavior is unchanged (0 unrequested structural differences)                                                                                                                                                                                                                                                                             | scratch differential recorded in Evidence; existing suites unchanged                                                                    |

## Risk tier

Computed with the resolved CLI (`@gtrabanco/agentic-workflow@5.1.0-canary.20261217.2`) over the planned set:

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "5 path(s) carry executable content: src/debug-report.ts, src/nan-feedback.ts, src/provider-factory.ts, …",
	"reason_kind": "executable-content",
	"task_size": {
		"understood": true,
		"contained_risk": "contained",
		"resumable_from_diff": true,
		"ceremony": "unit-doc",
		"verification": "gates"
	},
	"signals": [],
	"paths": {
		"changed": [
			"src/reasoning-only-stream-guard.ts",
			"src/debug-report.ts",
			"src/nan-feedback.ts",
			"src/provider-factory.ts",
			"test/issue-116-responses-stream-terminal-event.test.ts",
			"README.md",
			"README.es.md",
			"AGENTS.md",
			".changesets/2026-12-17-fix-5e42e319.md",
			"docs/fix/issue-116-responses-stream-terminal-event/SPEC.md",
			"docs/fix/issue-116-responses-stream-terminal-event/planning-evidence.md",
			"docs/fix/issue-116-responses-stream-terminal-event/planning-obligations.md",
			"docs/fix/issue-116-responses-stream-terminal-event/decisions.md"
		],
		"escalating": [
			"src/debug-report.ts",
			"src/nan-feedback.ts",
			"src/provider-factory.ts",
			"src/reasoning-only-stream-guard.ts",
			"test/issue-116-responses-stream-terminal-event.test.ts"
		],
		"inert": [
			".changesets/2026-12-17-fix-5e42e319.md",
			"AGENTS.md",
			"README.es.md",
			"README.md",
			"docs/fix/issue-116-responses-stream-terminal-event/SPEC.md",
			"docs/fix/issue-116-responses-stream-terminal-event/decisions.md",
			"docs/fix/issue-116-responses-stream-terminal-event/planning-evidence.md",
			"docs/fix/issue-116-responses-stream-terminal-event/planning-obligations.md"
		]
	}
}
```

## Evidence

| date       | work                                 | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | checks                             |
| :--------- | :----------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------- |
| 2026-12-17 | O9 — RED corpus first                | `bun test test/issue-116-responses-stream-terminal-event.test.ts` on unmodified `ab196a5` → **6 pass / 9 fail / 73 expect** (9 failures: breaker message/metadata, non-retryable safety, shared counter, `/nan-debug` subtype fields, feedback subtype — all missing on base)                                                                                                                                                                                                                                                                                                                                                                                                                          | ok                                 |
| 2026-12-17 | O1, O2, O3, O4, O5 — implementation  | `bun test test/issue-116-responses-stream-terminal-event.test.ts` → **16 pass / 0 fail / 129 expect**; covers default threshold 2 (attempts 1–2 original retryable, 3 non-retryable with NaN attribution/HTTP 200/`/v1/responses`/original text/model/cf-ray/attempt_n/duration_ms/request_id-call_id), configured threshold 1, threshold 0 disabled, response-id fallback, hook-only metadata, non-retryable safety with colliding metadata, reset on clean/other error, model change, stream/streamSimple share, foreign provider skip, reasoning-only independence, `/nan-debug` subtype rows/metadata/preview/README, feedback subtype, and real pi-ai provider wiring through a `-responses` twin | ok                                 |
| 2026-12-17 | O4, O5 — existing suites parity      | `bun test test/issue-44-nan-debug-interval.test.ts test/issue-35-debug-report.test.ts test/issue-49-debug-report.test.ts test/issue-103-nan-report-feedback.test.ts` → all pass (error_summary exact shape, turns/errors joins, feedback schema/transport intact)                                                                                                                                                                                                                                                                                                                                                                                                                                      | ok                                 |
| 2026-12-17 | O10 — differential against `ab196a5` | scratch `git archive ab196a5` base vs change copy: untouched guard scenarios (marker length, marker stop, no-marker length, no-marker stop, other error) **identical**; `classifyErrorMessage` 7 samples identical; `/nan-debug` existing classes with additive fields stripped **identical**; feedback draft without subtype **identical**; only the requested responses silent-close scenario differs (base 4× original retryable → change retries 1–2 original, 3–4 attributed non-retryable). Scratch removed                                                                                                                                                                                      | ok                                 |
| 2026-12-17 | O6 — docs mirror parity              | `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` → no output; both READMEs carry `responses_stream_without_terminal_event` and issue #116 links; `AGENTS.md` carries the issue #116 verified-fact bullet                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok                                 |
| 2026-12-17 | O7 — changeset                       | `bun run changeset --type fix --issue 116 --text ...` wrote `.changesets/2026-12-17-fix-5e42e319.md` (`type: fix`, `issue: 116`); `git diff ab196a5 -- package.json` prints nothing (`wc -l` = 0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | ok                                 |
| 2026-12-17 | O8 — deterministic gates             | `bun test` → **1183 pass / 0 fail / 7659 expect / 79 files** exit 0 in **3.94 s**; `bun run typecheck` → exit 0 (130 files, no type errors); `git diff --check` exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ok                                 |
| 2026-12-17 | O11 — unit-doc validator refusal     | `bun <resolved-pin> unit-doc issue-116-responses-stream-terminal-event validate docs/fix/issue-116-responses-stream-terminal-event/SPEC.md` → `ok: false`, `Missing section: Objective / Why / ...` — the canary validator expects the `docs/features` template, same refusal D-73-07 / D-103-12; kept the repo's `docs/fix` ledger shape                                                                                                                                                                                                                                                                                                                                                              | n/a (refused by template mismatch) |

## Log

- 2026-12-17 — Intent resolved from state: issue #116 is OPEN; diagnosis already logged and the owner comment commits the plugin-side breaker extension + `/nan-debug` subtype; no `docs/fix/116-*` unit exists → `proceed` (new unit, P1 first).
- 2026-12-17 — P0: ledgers cut before code (`SPEC.md`, `planning-evidence.md` PE-001…PE-011, `planning-obligations.md` O1…O11, `decisions.md` D-116-01…06); risk tier computed `standard` with resolved pin.
- 2026-12-17 — P1: RED corpus authored first (`test/issue-116-responses-stream-terminal-event.test.ts`) and proven RED on `ab196a5` (6 pass / 9 fail / 73 expect).
- 2026-12-17 — P2: implemented the responses terminal-event breaker in `src/reasoning-only-stream-guard.ts` (own per-model counter, shared threshold/provider scope, fetch/onResponse metadata capture, attributed non-retryable message), the additive `responses_stream_without_terminal_event` subtype in `src/debug-report.ts`, and the feedback subtype field in `src/nan-feedback.ts`; updated the factory wiring comment.
- 2026-12-17 — P3: README EN/ES + AGENTS documented; PATCH changeset fragment created; differential against `ab196a5` clean for untouched paths; gates green.
- 2026-12-17 — Handoff: diff summary, obligations 11/11 verified, gates run in foreground; awaiting the owner's external verification (no self-approval).
