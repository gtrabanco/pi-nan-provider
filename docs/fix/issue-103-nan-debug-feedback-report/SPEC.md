# Issue #103 — `/nan-debug --report`: enviar el reporte del problema vía `POST /v1/feedback`

https://github.com/gtrabanco/pi-nan-provider/issues/103

Baseline: `main` @ paquete 1.9.5, devDeps pi-ai/pi-coding-agent 1.9.1.

## Verbatim request (frozen)

- **S1** — owner instruction (2026-12-11, verbatim): `Una mejora para nan-debug
  sería que pudiese reportar directamente los problemas, ya hay una api para
  ello: https://nan.builders/es/docs/api#tag/feedback/POST/feedback`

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

| campo | tipo / límites | nota |
| :--- | :--- | :--- |
| `type` | enum `bug\|feature\|model_quality\|docs\|billing\|other` | requerido |
| `message` | 1–4000 chars | requerido, en cualquier idioma; **nunca** incluir claves ni datos personales |
| `reporter` | enum `human\|agent` | default `human`; `agent` tiene límites propios (20/h por key, 100/día — https://nan.builders/docs/mcp) |
| `client` | `{name?, version?}` (≤64 chars c/u) | aquí: `pi-nan-provider` + versión del paquete |
| `model` | ≤128 chars | el id del modelo |
| `request_id` | ≤256 chars | el del attempt fallido |
| `attachments` | ≤5 imágenes, base64, JSON ≤8 MB | **fuera de scope** (no adjuntamos screenshots) |

Errores documentados: `400 invalid_request` / `too_many_attachments`,
`401 invalid_api_key`, **`403 entitlement_required`** (requiere suscripción de
pago activa — no reintentar), `413 payload_too_large`, `415`,
`429 rate_limited` (respetar `Retry-After`), `500`, `503 busy` /
`attachments_unavailable` (respetar `Retry-After`, 5 s).

## Acceptance criteria

| id | criterion | check |
| :--- | :--- | :--- |
| C1 | `--report <turn-id>` sobre un attempt fallido compone el reporte (type, message anónimo, model, request_id, client) y lo envía a `POST /v1/feedback` — **siempre con confirmación explícita del usuario antes del POST** (draft imprimido primero) | `test/issue-103-nan-report-feedback.test.ts` |
| C2 | Sin `request_id` capturado el reporte sigue funcionando (campo omitido, no inventado) | mismo test |
| C3 | Nunca se envían del lado local contenidos: ni prompt, ni completion, ni cuerpo de respuesta, ni path de sesión; solo campos whitelisted | mismo test (assertion sobre el body) |
| C4 | `403 entitlement_required` → mensaje claro "requiere suscripción de pago, no se reintenta"; resto de errores usan el código + `Retry-After` si viene | mismo test |
| C5 | rate limit propio local (contador con sidecar igual que los demás) para no quemar los límites de NaN por accidente al reintentar | mismo test |
| C6 | `bun test` ≤ 5 s y `bun run typecheck` limpio; **cero llamadas de red en tests** (`test/network-guard.ts` intacto) | gates |

## Decisions (diseño, a validar en la unidad)

- **D-103-01 — via HTTP directo, NO vía el MCP server de NaN.** El MCP oficial
  (`https://api.nan.builders/mcp`, tool `report_feedback`) es equivalente a
  este endpoint (siempre `reporter:"agent"`) pero solo para Inference/Premium,
  y en hosts pi-web ni siquiera conecta (sin builtin MCP connector, ver
  AGENTS.md). El fetch directo al endpoint REST funciona en todos los hosts.
- **D-103-02 — `reporter` configurable, default `"agent"`** (el caso real de
  uso es el agente reportando un mal comportamiento de modelo/API; es la
  clasificación que NaN pide explícitamente).
- **D-103-03 — la autorización de envío la tiene el humano** (confirmación en
  `--report <id>`); el agente nunca envía feedback sin pasar por una
  intervención del usuario. El draft con el message final se muestra antes.
- **D-103-04 — adjuntar screenshots queda fuera** (JSON ≤8 MB ya cubre texto;
  las imágenes del zip de debug no se envían).

## TODO

- [ ] Decisiones A1? — verificado en el OpenAPI y https://nan.builders/docs/mcp el 2026-12-11.
- [ ] Sin capa de red nueva: reutilizar el patrón de `src/nan-tools.ts` / `src/usage.ts` para el `fetch` autenticado.
- [ ] Issue #7 etc del lado de live probing: requiere permiso del maintainer (coste ~403 tokens por llamada; permitido explicítamente aquí solo con confirmación).
- [ ] Los issues de adjuntos/sidecars quedan para la unidad de plan.
