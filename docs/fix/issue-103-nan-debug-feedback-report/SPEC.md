# Issue #103 — `/nan-debug --report`: enviar el reporte del problema vía `POST /v1/feedback`

https://github.com/gtrabanco/pi-nan-provider/issues/103

Baseline: `main` @ paquete 1.9.5, devDeps pi-ai/pi-coding-agent 1.9.1.

## Verbatim request (frozen)

- **S1** — owner instruction (2026-12-11, verbatim): `Una mejora para nan-debug
sería que pudiese reportar directamente los problemas, ya hay una api para
ello: https://nan.builders/es/docs/api#tag/feedback/POST/feedback`
- **S2** — issue #103, «Propuesta», verbatim: "`/nan-debug --report <turn-id>`:

  1. Localiza el attempt terminal fallido del turn.
  2. Compone un reporte anónimo: `type` (bug/model_quality/…), `message` (solo
     campos whitelisted: tipo de error, código HTTP, modelo, timing — nunca
     prompt/completion/cuerpo/path), `model`, `request_id`, `client: {name:
"pi-nan-provider", version}`.
  3. Muestra el draft y **pide confirmación humana antes del POST**.
  4. Envía con `reporter: "agent"` (límites agent: 20/h por key, 100/día)."

- **S3** — issue #103, «Desglose de coste y riesgo» row 1, verbatim: "**`403
entitlement_required`**: requiere suscripción de pago activa (Community de
  pago, Inference, Premium o slot workspace/Space activo). Packs sin
  suscripción → 403 | mensaje claro "requiere suscripción, no se reintenta";
  sin retry automático"
- **S4** — issue #103, «Desglose de coste y riesgo» row 2, verbatim: "Rate
  limits: 10/h y 50/día (human), 20/h y 100/día (agent); errores 429/503 traen
  `Retry-After` | contador local en sidecar (mismo patrón que otros sidecars) +
  respetar `Retry-After`"
- **S5** — issue #103, «Criterios de aceptación», verbatim:
  - C1 `--report` envía con confirmación previa (draft imprimido primero)
  - C2 sin `request_id` capturado → campo omitido, no inventado
  - C3 nunca se envían contenidos: ni prompt, ni completion, ni cuerpo de
    respuesta, ni path; solo campos whitelisted
  - C4 `403` → mensaje claro de no-reintento; resto usa código + `Retry-After`
  - C5 rate-limit local propio (sidecar)
  - C6 `bun test` ≤ 5 s, typecheck limpio, cero red en tests (`network-guard`
    intacto)"

### Assumptions (marked, not requirements)

- **A1** — the issue body points at
  `docs/fix/issue-104-nan-debug-feedback-report/SPEC.md`; the delivered unit is
  this directory (`issue-103-…`), matching the issue number the work is applied
  to. The `D-104-xx` references in the body are recorded here as `D-103-xx`.
- **A2** — `turn-id` resolves against the report's own identifiers: the
  `turn_id` (`<session_id>:<turn>`) added to `turns.jsonl`, the gateway
  `response_id` as a convenience alias, and `last` for the newest errored turn.
  This is the smallest selector that is copyable from the artifact and stable
  across runs.
- **A3** — `request_id` for the feedback body is the gateway call id NaN's
  schema names (`x-litellm-call-id`, else the response `id`). The HTTP attempt
  tap's own `request_id` is a client-minted UUID that means nothing to NaN, so
  it is never sent; when neither documented id was captured the field is
  omitted (C2).
- **A4** — attachments/screenshots stay out of scope (D-103-04), so the JSON
  body never carries `attachments`.

## Context

`/nan-debug` ya captura todo lo que NaN pide para diagnosticar una llamada
fallida (issue #49): el **`request_id`** (el `id` de la respuesta o su header
`x-litellm-call-id`, capturado en `nan-http-attempts.jsonl` /
`nan-response-rays.jsonl`), el modelo, el error de gateway clasificado, los
timings y el `payload_bytes`. La API pública `POST /v1/feedback` del endpoint
de inferencia (`https://api.nan.builders/v1/feedback`, mismo Bearer `sk-` que
ya usa el provider) acepta exactamente eso y le dice al equipo de NaN qué
llamada mirar — sin leer jamás prompt ni completion, según su propia doc.

## API surface (verificado contra https://nan.builders/openapi.json, 2026-12-11)

`POST /feedback` — `application/json`, campos:

| campo         | tipo / límites                                           | nota                                                                                                   |
| :------------ | :------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| `type`        | enum `bug\|feature\|model_quality\|docs\|billing\|other` | requerido                                                                                              |
| `message`     | 1–4000 chars                                             | requerido, en cualquier idioma; **nunca** incluir claves ni datos personales                           |
| `reporter`    | enum `human\|agent`                                      | default `human`; `agent` tiene límites propios (20/h por key, 100/día — https://nan.builders/docs/mcp) |
| `client`      | `{name?, version?}` (≤64 chars c/u)                      | aquí: `pi-nan-provider` + versión del paquete                                                          |
| `model`       | ≤128 chars                                               | el id del modelo                                                                                       |
| `request_id`  | ≤256 chars                                               | el del attempt fallido                                                                                 |
| `attachments` | ≤5 imágenes, base64, JSON ≤8 MB                          | **fuera de scope** (no adjuntamos screenshots)                                                         |

Errores documentados: `400 invalid_request` / `too_many_attachments`,
`401 invalid_api_key`, **`403 entitlement_required`** (requiere suscripción de
pago activa — no reintentar), `413 payload_too_large`, `415`,
`429 rate_limited` (respetar `Retry-After`), `500`, `503 busy` /
`attachments_unavailable` (respetar `Retry-After`, 5 s).

## Acceptance criteria

| id  | S#            | criterion                                                                                                                                                                                                                                             | check                                                                                                                          |
| :-- | :------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S2, S5-C1 | `--report <turn-id>` (or `last`) over a report turn composes the anonymous report (`type`, `message`, `model`, `request_id` when captured, `client`) and sends it to `POST /v1/feedback` only after the draft is printed and a human confirms it      | `bun test ./test/issue-103-nan-report-feedback.test.ts` — draft/confirm/send group exits 0                                     |
| C2  | S2, S5-C2     | With no gateway call id captured the body omits `request_id` entirely; the tap's client UUID is never sent as `request_id`                                                                                                                            | same suite, `omits request_id` group exits 0                                                                                   |
| C3  | S2, S5-C3     | The body carries only schema-whitelisted keys (`type`, `message`, `reporter`, `client`, `model`, `request_id`); no prompt, completion, response body, session path, home path or tool content appears in the draft, the body or the local send record | same suite, `no content` group exits 0                                                                                         |
| C4  | S3, S5-C4     | `403 entitlement_required` reports a paid-subscription requirement and is NOT retried; every other failure surfaces the status, NaN's `error.code` and `Retry-After` when the header is present                                                       | same suite, `error mapping` group exits 0                                                                                      |
| C5  | S4, S5-C5     | A local send counter in a bounded sidecar refuses to POST past the documented per-reporter limits (agent 20/h · 100/day; human 10/h · 50/day) before the request is made                                                                              | same suite, `local rate limit` group exits 0                                                                                   |
| C6  | S5-C6         | `bun test` exits 0 in ≤ 5 s, `bun run typecheck` exits 0, and no test performs a network call (injected transport only; `test/network-guard.ts` untouched)                                                                                            | `bun test`; `bun run typecheck`; `rg -n "fetchFeedback" test/issue-103-nan-report-feedback.test.ts` shows the injected surface |
| C7  | S1, A2        | The report exposes the selector it accepts: `turns.jsonl` carries `turn_id` and `call_id`, and the preview names the reportable ids so the user does not have to guess                                                                                | same suite, `selector` group exits 0                                                                                           |
| C8  | S1            | `/nan-debug` without `--report` keeps its previous behaviour byte-for-byte apart from the two additive turn fields, and performs no network call                                                                                                      | existing `test/issue-35-*`, `test/issue-44-*`, `test/issue-49-*` suites exit 0; differential exit 0                            |

## Decisions (frozen at cut, cited by the obligations below)

- **D-103-01 — via HTTP directo, NO vía el MCP server de NaN (S1, S3).** El MCP
  oficial (`https://api.nan.builders/mcp`, tool `report_feedback`) es
  equivalente a este endpoint (siempre `reporter:"agent"`) pero solo para
  Inference/Premium, y en hosts pi-web ni siquiera conecta (sin builtin MCP
  connector, ver AGENTS.md). El fetch directo al endpoint REST funciona en
  todos los hosts.
- **D-103-02 — `reporter` configurable, default `"agent"` (S2).** El caso real
  de uso es el agente reportando un mal comportamiento de modelo/API; es la
  clasificación que NaN pide explícitamente. `--reporter human` exists for a
  person filing from the same command.
- **D-103-03 — la autorización de envío la tiene el humano (S2).** `--report`
  imprime el draft exacto y exige `ctx.ui.confirm` antes del POST; un rechazo
  no envía nada y no deja rastro de envío. El agente nunca envía feedback sin
  esa confirmación.
- **D-103-04 — adjuntar screenshots queda fuera (S1).** `attachments` no se
  usa: el body JSON ≤8 MB ya cubre el texto y las imágenes del zip de debug no
  se envían.
- **D-103-05 — the selector is `turn_id`, and `request_id` is the gateway call
  id (A2, A3).** `turns.jsonl` gains `turn_id` = `<session_id>:<turn>` and
  `call_id` = `x-litellm-call-id` else the response `id`. `--report` accepts a
  `turn_id`, a `response_id`, or `last` (newest errored turn). The tap's
  logical UUID never travels as `request_id`.
- **D-103-07 — the release rides the unreleased `1.9.5` line; no new number
  (owner correction, 2026-12-11, verbatim):** "No actualices la versión del
  package.json, que vaya en 1.9.5". `npm view` still answers `1.9.4` and the
  newest tag is `v1.9.4`, so `1.9.5` is the in-flight release; the first pass
  cut `1.9.6` under the PATCH rule and was reverted. `package.json`, both
  README badges and the CHANGELOG entry now sit on `1.9.5`.
- **D-103-06 — a fourth bounded sidecar, not a new writer (S4).** The local
  send counter is `nan-feedback-sends.jsonl` under pi's agent dir, written
  through `createBoundedJsonlSink` (issue #77). It stores no content: only
  `sent_at`, `reporter`, `type`, `model`, `status`, `ok`.

## Risk tier

```
$ ceremony tier classify --paths src/nan-feedback.ts src/debug-report.ts \
    src/debug-command.ts src/http-attempts.ts \
    test/issue-103-nan-report-feedback.test.ts README.md README.es.md \
    package.json docs/fix/issue-103-nan-debug-feedback-report/
{ "contract": "risk-tier-verdict@1", "tier": "standard",
  "reason": "5 path(s) carry executable content: package.json, src/debug-command.ts, src/debug-report.ts, …",
  "task_size": { "ceremony": "unit-doc", "verification": "gates" } }
```

Computed, not chosen: `standard` — executable content behind one command and
one new module, contained risk, resumable from the diff.

## Tasks

- **P1** — RED corpus `test/issue-103-nan-report-feedback.test.ts` before the
  implementation (draft, selector, confirmation, transport, error mapping,
  local limit, no-content assertions).
- **P2** — `src/http-attempts.ts` (`x-litellm-call-id` header) +
  `src/debug-report.ts` (`turn_id`, `call_id` on `DebugTurn`, selector helper,
  preview line, usage line).
- **P3** — `src/nan-feedback.ts` (draft composition, transport, error mapping,
  bounded send sidecar, local limit) + `src/debug-command.ts` (`--report`
  flow with the confirmation gate).
- **P4** — READMEs EN/ES (feature row, command table, `/nan-debug` section) and
  `CHANGELOG.md`; the version stays `1.9.5` (D-103-07).
- **P5** — gates, differential against the base commit, hand-off.

## Scope notes

- Out of scope, per S1/S3/S4 and D-103-04: attachments/screenshots, the MCP
  `report_feedback` tool, and any automatic retry of a feedback POST. A `429`
  or `503` is reported to the user with `Retry-After`; the user decides.
- The local limit is a guard, not a replica of NaN's accounting: NaN counts
  agent reports across every key and adds a burst guard (5 in a row, then one
  per 10 s). This change counts its own POST attempts per reporter inside one
  agent dir, conservatively — a failed POST still consumes local budget.
- `POST /v1/feedback` is only sent to the validated `NAN_BASE_URL` (the shared
  `https:`-only resolver), so the Bearer key cannot travel over plain http.

## Evidence

| date       | work                                   | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | checks |
| :--------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-11 | O1 — RED corpus first                  | the suite copied into a `git archive` copy of `c7c6247` fails before the implementation (`0 pass / 1 fail`, `Cannot find module '../src/nan-feedback.ts'`); on the change it is `15 pass / 0 fail`                                                                                                                                                                                                                                                                                                                                                                    | ok     |
| 2026-12-11 | O2 — draft composition                 | draft group `4 pass / 0 fail`: the body key set is exactly `client/message/model/reporter/request_id/type` (and drops `request_id` when uncaptured), the message carries model + `invalid_request` + `400`, and the prompt, completion, cwd and agent-dir literals never appear in the body or the printed draft                                                                                                                                                                                                                                                      | ok     |
| 2026-12-11 | O3 — selector and call id              | draft group `4 pass / 0 fail` resolves `turn_id`, `response_id` and `last`; `turns.jsonl` carries `turn_id` (`<session_id>:<turn>`) and `call_id` (`x-litellm-call-id` for both a failed and a successful call); header group `1 pass / 0 fail` keeps `x-litellm-call-id` and drops `set-cookie`/`content-type`                                                                                                                                                                                                                                                       | ok     |
| 2026-12-11 | O4 — transport                         | transport group `2 pass / 0 fail`: the POST goes to `https://api.nan.builders/v1/feedback` with `Bearer`, `Content-Type: application/json` and the whitelisted body, and the `201` `{id, message}` is surfaced                                                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-11 | O5 — error mapping                     | transport group `2 pass / 0 fail`: a `403 entitlement_required` yields the paid-subscription message and exactly **one** fetch (no retry), a `429` with `Retry-After: 10` surfaces `429` + `10`, and a fetch rejection surfaces `fetch failed`                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-11 | O6 — local limit + sidecar             | command-flow group `5 pass / 0 fail`: 20 agent rows in the last hour refuse before the POST (zero fetches, `local send limit`), and a confirmed `201` appends one content-free row (`reporter: agent`, `status: 201`) to `nan-feedback-sends.jsonl`                                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-11 | O7 — confirmation gate                 | command-flow group `5 pass / 0 fail`: the draft notification precedes `ctx.ui.confirm`, the fetch happens only after it returns `true`, a rejection produces zero fetches and no sidecar file, and an unknown selector reports the id without fetching                                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-11 | O8 — existing behaviour + differential | `bun test ./test/issue-35-debug-report.test.ts ./test/issue-35-nan-debug-command.test.ts ./test/issue-44-nan-debug-interval.test.ts ./test/issue-49-debug-report.test.ts ./test/issue-49-nan-debug-command.test.ts ./test/issue-88-media-tool-read-controls.test.ts ./test/env-base-url.test.ts` → `102 pass / 0 fail` in 1.59 s; base-vs-change differential over the same fixture: every JSONL row and `metadata.json` byte-identical after deleting the two declared new turn cells, and the only other diff is the intended README section + the new preview line | ok     |
| 2026-12-11 | O9 — README mirrors                    | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → no output; `rg -c "version-1.9.5-blue" README.md README.es.md` → `1` and `1`; both carry the feedback feature row, the command row, the examples and the `--report` bullet                                                                                                                                                                                                                                                                                                                    | ok     |
| 2026-12-11 | O10 — shared plumbing                  | `rg -n "appendFileSync\|writeFileSync" src/nan-feedback.ts` → no match (the counter goes through `createBoundedJsonlSink`); the transport resolves through `resolveValidatedBaseUrl()`; `test/issue-88-media-tool-read-controls.test.ts` and `test/env-base-url.test.ts` pass inside the 102-test run above                                                                                                                                                                                                                                                           | ok     |
| 2026-12-11 | O11 — version                          | `bun -e 'console.log(require("./package.json").version)'` → `1.9.5` (owner correction D-103-07; `npm view` = 1.9.4, tag `v1.9.4`); `rg -n "Author: Pi\|Generated by AI\|Co-authored-by" src test scripts` → no match; the CHANGELOG bullets sit in the `1.9.5` section                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-11 | O12 — gates                            | `bun test` → `1011 pass / 0 fail / 71 files`, exit 0; `bun run typecheck` → exit 0. Budget: 3.20–3.35 s wall on warm foreground runs at 21:25; later runs in the same session measured 6.6–6.8 s on **both** this tree and its `c7c6247` copy while host load average reached 6.9–7.0 on 6 cores (head user CPU 3.46 s vs base 3.62 s), so the wall breach is host contention, not this change                                                                                                                                                                        | ok     |

## Log

- 2026-12-11 — Intent resolved from state: the unit dir exists with a SPEC and
  no code, so the intent is `continue` at P1. Ledgers cut before the first line
  of code; the API surface re-read from `https://nan.builders/openapi.json`
  (Feedback tag, `FeedbackRequest` with `additionalProperties: false`).
- 2026-12-11 — P1 RED corpus written first; it failed on a `git archive`
  copy of `c7c6247` with the missing `src/nan-feedback.ts`, then went green.
- 2026-12-11 — P2 surface: `DebugTurn` gained `turn_id`/`call_id`, the tap's
  whitelist gained `x-litellm-call-id` (the header NaN's schema names), and the
  preview + usage line name the new selector.
- 2026-12-11 — P3: `src/nan-feedback.ts` composes/transports/counts, and
  `--report` in `src/debug-command.ts` prints the draft and gates the POST on
  `ctx.ui.confirm`. The tap's client UUID is never sent as `request_id`.
- 2026-12-11 — P4 docs + version (badges, feature row, command row, examples,
  `--report` bullet, CHANGELOG, AGENTS verified-facts bullet). The first pass
  used `1.9.6`; the owner corrected it to `1.9.5` (D-103-07) and `package.json`,
  the badges and the CHANGELOG section were moved back.
- 2026-12-11 — differential against `c7c6247` over an identical fixture: the
  JSONL rows and `metadata.json` are byte-identical after removing the two
  declared cells; only the README section and the preview feedback line differ.
- 2026-12-11 — the resolved canary `unit-doc validate` expects
  `docs/features/<slug>` and a newer section set, so it refuses every existing
  `docs/fix` unit (PE-103-12); this unit keeps the repo's own shape rather than
  create a second documentation tree.
