# Issue #49 — complete `/nan-debug` evidence for 429/5xx (headers, status, retries, concurrency, RPM) + emission-timestamped artifact

https://github.com/gtrabanco/pi-nan-provider/issues/49

`/nan-debug` was built for the issue #17 cache signature: it joins a `cf-ray`
onto successful turns and records the anomaly pair. It cannot answer the
question NaN support is actually asking in the 429 report — *which HTTP attempt
failed, with which status and headers, how many attempts the logical request
made, and under which local concurrency/rate*. Every one of those facts sits
below pi's transcript: pi-ai's retry loop hides failed attempts, `onResponse`
never fires for a rejected request, and a 429 leaves no gateway `id`.

This unit adds a provider-level HTTP attempt tap, joins its sidecar into the
report (`turns.jsonl`, `errors.jsonl`, a new `http_attempts.jsonl`,
`metadata.attempt_summary`), flips the privacy contract so the shared artifact
carries no prompt/response/tool content by default, and names the default
report directory and zip after the emission timestamp.

Applied inline under the repo's own local workflow (no `review-change`,
`audit-pr` or fold cycle on this change). Intent resolved `proceed` (fresh
application, no prior phase state) at `42c8de1`; see `## Log`.

## Verbatim request (frozen)

Only change applied to the quoted text: markdown table pipes rendered as `|`.
No wording, ordering or punctuation altered. `S1`–`S19` come from the issue
body (2026-11-24), `S20`–`S28` from the owner comment of the same date,
`S29`–`S31` from the reporter comment (`@cavearr`).

- **S1**: "Apply to this repository: issue #49"
- **S2**: "NaN support ha recibido un informe de otro usuario (Carlos / @cavearr) sobre **HTTP 429 `rate_limit_error` por debajo de los límites documentados**: 1 579 respuestas 429 en 12 días, 342 de ellas con 0–6 peticiones en curso y dentro de todos los límites conocidos, por rachas (afecta a todos los modelos, 11 %–26 % de los intentos). El informe incluye un CSV con una fila por petición y una prueba reproducible autónoma."
- **S3**: "Esta issue recoge, en un solo lugar, todas las mejoras del informe necesarias para que el zip de `/nan-debug` sirva para **cualquier error (429, 500, 524…)**, no solo para la anomalía #17, y el cambio de nombrado del artefacto."
- **S4** (gap 1): "**Cabeceras HTTP de respuesta** (`Retry-After`, `x-request-id`, `cf-ray`, `x-should-retry`, `rate-limit-*`)" … "`cache-anomaly.ts` → `captureRay(id?)` exige un `id` de gateway; **un 429 rechazado antes de generarse no deja `cf-ray` ni en `turns.jsonl`**"
- **S5** (gap 2): "**Código de estado HTTP por petición**" … "Solo la clase de error deducida por regex del texto (`rate_limited`, `transport`…) + 200 chars + hash"
- **S6** (gap 3): "**Latencia por intento / tiempo hasta cabecera** (la mediana de 237 ms del informe: \"rechazo antes de generar nada\") | Solo `durationMs` del turno completo | Transcript; no distingue rechazo temprano de corte a mitad de stream"
- **S7** (gap 4): "**`attempt_n` / reintentos** | Invisibles | pi-ai reintenta 429/408/409/5xx dentro de `retryProviderRequest`; el transcript solo muestra el fallo terminal o el éxito final. **Un usuario cuyos reintentos acaban en 200 jamás aparecería en el reporte**"
- **S8** (gap 5): "**Concurrencia en curso al empezar** (`inflight_key_at_start`, `inflight_same_model_at_start`) | Nada | Es la hipótesis central del informe (429 con 0–6 en curso)"
- **S9** (gap 6): "**RPM / inicios en 60 s** (`starts_last_60s_key`, `starts_last_60s_same_model`) | No"
- **S10** (gap 7): "**Tamaño de la petición** (bytes/chars) | Solo tokens de turnos OK; en errores `input` = 0"
- **S11** (gap 8): "**Cuerpo de error estructurado** (`error.type`, `error.code`, `error.param`) | Parcial (solo texto truncado)"
- **S12** (gap 9): "**`created` del gateway** | Siempre `null` en `turns.jsonl`"
- **S13** (gap 10): "**Parámetros de la petición** (`reasoning_effort`, `max_tokens`, streaming, campo usado)"
- **S14** (gap 11): "**Agregados de tasa tipo CSV** (proporción 429 por modelo/hora, rachas)"
- **S15**: "`createProvider` acepta el `fetch` en options. Un **observador sobre ese `fetch`** (nivel provider, en `provider-factory.ts`) ve **todos los intentos HTTP** — incluidos los reintentos invisibles de pi-ai — con status, cabeceras y timing, **sin tocar contenido**. Con un solo tap salen de golpe las columnas 1–4, 6 y 7."
- **S16**: "Propuesta: sidecar `nan-http-attempts.jsonl` (mismo estilo best-effort/acotado que `nan-response-rays.jsonl`): `timestamp`, `model`, `status`, cabeceras whitelist, ms hasta cabecera, `attempt_n`, `inflight_key`, `inflight_same_model`, `starts_last_60s`, tamanho de petición. Y enriquecer `errors.jsonl` con `status`, `cf_ray` y `attempt_n` (uniendo contra el sidecar). Además: en `cache-anomaly.ts`, registrar ray/status **aunque no exista `id` de gateway** (caso 429)."
- **S17**: "Compartible: `anonymized_usage.jsonl`, `turns.jsonl`, `errors.jsonl`, `anomalies.jsonl`, `metadata.json` (ids MD5[12], cero contenido, cero credenciales)." … "**No público, solo privado a NaN**: `sessions/` (transcripciones crudas, prompts y respuestas completos), `errors.jsonl.message_truncated` (puede ecoar fragmentos del prompt), `usage_window.json` (identifica cuenta/tier), `payload_sha256` (huella del prompt)." … "No anonimizable por diseño (y no debe intentarse): `cf-ray`, `response_id`, timestamps al milisegundo — existen precisamente para que soporte correlacione sus logs. El README del zip debe seguir advirtiéndolo."
- **S18**: "**Se pide**: incluir la **fecha-hora de emisión** del reporte en el nombre del directorio y del zip (no el rango de fechas que reporta — está en `metadata.window` y en el README, y lo que importa distinguir entre ejecuciones es cuándo se emitió)." … "Formato: `YYYY-MM-DDTHH:mm:ss` UTC (p. ej. `nan-debug-report-2026-11-19T13:45:02/` y `nan-debug-report-2026-11-19T13:45:02.zip`; en el zip, `:` sanitized a algo portable como `-\"` si hace falta para Windows/compatibilidad — decidir al implementar)." … "Aplica al nombre por defecto; un `--out` explícito lo respeta tal cual. Escribir en el README del zip y de la web el nuevo esquema de nombres."
- **S19** (acceptance list of the body): "- [ ] Un 429 deja evidencia completa: `cf-ray`, status, cabeceras whitelist (incl. `Retry-After` cuando venga), latencia hasta cabecera, tamaño de petición. - [ ] Reintentos de pi-ai registrados por intento (`attempt_n`, incluye los que acaban en 200). - [ ] Concurrencia en curso (clave, y por modelo) y RPM/inicios en 60 s en cada fila. - [ ] `errors.jsonl` lleva `status`, `cf_ray`, `attempt_n` y el cuerpo de error parseado en campos estructurados cuando sea JSON de error OpenAI-style. - [ ] `turns.jsonl` gana `created` del gateway cuando esté disponible y los parámetros relevantes de la petición. - [ ] El README del informe documenta las nuevas columnas y el aviso de \"no público\". - [ ] El directorio y el zip por defecto llevan la fecha-hora de emisión (`YYYY-MM-DDTHH:mm:ss` UTC) en el nombre; `--out` explícito intacto. - [ ] Redacción sin contenido: el tap no guarda cuerpos de request/response, solo metadata; los tests cubren que ninguna credencial o contenido nuevo entra en los artefactos. - [ ] `bun test` y `bun run typecheck` en verde; ajustar los tests existentes de #35/#44 al nuevo nombrado. - [ ] READMEs (EN/ES) sincronizados con lo nuevo."
- **S20**: "**Default: `sessions/` NO va en el zip.** El zip por defecto queda con `anonymized_usage.jsonl`, `turns.jsonl`, `errors.jsonl`, `anomalies.jsonl`, `metadata.json` (+ `usage_window.json` si procede)."
- **S21**: "**Flags explícitos para incluir contenido** (mutuamente compatibles): - `--include-prompts` — incluye los transcripts crudos (`sessions/`) con prompts y respuestas. - `--include-tools` — incluye además las tool calls y sus resultados (nombres, argumentos y outputs)." … "- `--all` — atajo de `--include-prompts --include-tools` (comportamiento actual de `--emit`, para el caso #44)."
- **S22**: "**El gap #7 (tamaño de petición) se cubre sin contenido**: el tap HTTP añade `payload_bytes` por intento, que es el dato que soporte usa del prompt el 90 % de las veces."
- **S23**: "**`errors.jsonl` menos verboso**: parsear el error a campos estructurados (`type`, `code`, `param` y mensaje del server). El mensaje crudo truncado (200 chars) solo cuando venga del cuerpo de error del gateway (por diseño no ecoa contenido del usuario); los textos de transporte sin truncate genérico."
- **S24**: "**El preview previo a `--emit`** avisa de qué se comparte por defecto y qué requiere `--include-prompts` / `--include-tools` / `--all`."
- **S25**: "**`topic`**: texto libre del usuario (hasta 32 chars) — hoy va en claro en `metadata.json` y en el README del zip. Un topic descriptivo puede nombrar clientes/proyectos → fuera del artefacto compartido (o hasheado); local no molesta."
- **S26**: "**Rutas locales en mensajes de error**: el texto de excepciones del lado pi (transporte, ENOENT, validaciones) incrusta rutas absolutas (`/home/usuario/proyecto/...`) que filtran usuario y nombres. Regla: en `errors.jsonl` solo campos estructurados del cuerpo de error del servidor (`type/code/param/message` del JSON del gateway, que no ecoa contenido del usuario) y nunca texto de excepción local; scrub de `homedir` → `~` sobre cualquier texto libre que sobreviva."
- **S27**: "**MD5[12] sin salt de rutas** (`session_id`, `worktree_label`): riesgo bajo (inversión requiere lista de candidatos), pero las rutas de trabajo son adivinables. Opciones: alargar a 16 chars o salt por reporte — el salto rompe enlazar la misma sesión entre reportes, trade-off a decidir al implementar."
- **S28**: "**Timestamps al milisegundo**: no se quitan (soporte los necesita; ya avisado), trade-off consciente de huella horaria." … "**Zip verificado**: determinista, sin uid/gid ni metadatos de ficheros reales (fechas fijas 1980, store method) — nada que ocultar ahí."
- **S29**: "**La concurrencia y el RPM son de la clave, no del proceso.** Teníamos dos clientes con la misma clave, y solo pudimos calcular `inflight_key_*` uniendo los registros de los dos. Un tap dentro de un proceso de pi solo ve sus propios intentos. Conviene llamarlo así (por ejemplo `inflight_process_*`) o avisarlo en el README del zip, para que soporte no lo lea como la concurrencia de la clave."
- **S30**: "**Las cabeceras de los 429 son lo que más nos faltó.** En el periodo del CSV no las guardábamos, así que no sabemos si traían `Retry-After`, `x-request-id` o `cf-ray`. Registrarlas en el `fetch` aunque no haya `id` de gateway, como propones, es justo lo que habría cerrado ese hueco."
- **S31** (reporter's reference columns): "`start_utc`, `end_utc`"; "`model`, `reasoning_effort`, `stream`, `max_completion_tokens`"; "`request_size`, `size_unit`"; "`status`, `error_type`, `error_code`"; "`latency_ms`"; "`response_id`"; "`attempt_n`"; "`prompt_tokens`, `completion_tokens`, `reasoning_tokens`, `finish_reason`"; "`inflight_key_at_start`, `inflight_same_model_at_start`"; "`starts_last_60s_key`, `starts_last_60s_same_model`"; "`over_documented_limit`".

## Acceptance criteria

One observable criterion per `S#` (grouped only where the behaviour is the
same), each naming the check that proves it.

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S1 | The issue is applied on the verified head with no unrequested behaviour change: the pre-existing suites stay green apart from the schema changes this issue orders. | `bun test` exits 0; `bun run typecheck` exits 0 |
| C2 | S2, S3 | The artifact serves any error, not only the #17 signature: an attempt that never produced a gateway `id` still lands in the report with its status and headers. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C3 | S4, S30 | Every HTTP attempt records the whitelisted response headers (`cf-ray`, `x-request-id`, `retry-after`, `x-should-retry`, `rate-limit-*`), including on a 429 that pi-ai rejects before any gateway id exists. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C4 | S5 | Every attempt row carries the HTTP status (null only when the fetch itself rejected), so classification no longer depends on regex over message text. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C5 | S6 | Every attempt row carries `started_at`, `ended_at` and `latency_ms`, so an early rejection is distinguishable from a mid-stream cut. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C6 | S7, S19 | `attempt_n` is 1-based per logical request and counts pi-ai's invisible retries, including retries whose final attempt is 200. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C7 | S8, S29 | Each row carries `inflight_process_at_start` and `inflight_same_model_at_start`, named process-scoped and documented as such (not key-scoped). | `bun test test/issue-49-http-attempts.test.ts` exits 0; `rg -n "inflight_process_at_start" README.md README.es.md` exits 0 |
| C8 | S9 | Each row carries `starts_last_60s_process` and `starts_last_60s_same_model` (the attempt included). | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C9 | S10, S22 | Each row carries `payload_bytes` measured from the final request payload; no request or response body is stored. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C10 | S11, S23 | `errors.jsonl` carries `status`, `cf_ray`, `attempt_n` and the parsed `error.type`/`error.code`/`error.param` when the message is an OpenAI-style error JSON. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C11 | S12 | `turns.jsonl` carries the gateway `created` when the tap observed it, null when it did not. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C12 | S13 | `turns.jsonl` and attempt rows carry the request parameters (`reasoning_effort`, `max_tokens`, the field actually sent, streaming). | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C13 | S14, S31 | `metadata.json` carries `attempt_summary` with status counts, per-model and per-model-hour 429 ratios, and the longest 429 streak. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C14 | S15, S16 | One provider-level tap observes every attempt and appends to the bounded `nan-http-attempts.jsonl`; the report embeds the window-filtered rows; a failed write never breaks a stream. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C15 | S17, S20 | The default artifact contains `anonymized_usage.jsonl`, `turns.jsonl`, `errors.jsonl`, `anomalies.jsonl`, `http_attempts.jsonl`, `metadata.json` and **no** `sessions/`. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C16 | S21 | `--include-prompts` embeds transcripts with tool calls stripped; `--include-tools` also embeds tool calls/results; `--all` equals both. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C17 | S24 | The preview states what is shared by default and which flags add content, before `--emit` writes anything. | `bun test test/issue-49-nan-debug-command.test.ts` exits 0 |
| C18 | S25 | `topic` never appears in clear in any artifact file; a hash is carried instead. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C19 | S26 | No default-artifact file and no `errors.jsonl` row (under any flag) carries a local absolute path, a pi-side exception text or a transport message; surviving server text is homedir-scrubbed. Raw transcript text appears only in the opt-in `sessions/` (raw by request, S17), and the artifact README scopes its claim accordingly ("outside the opt-in `sessions/` transcripts"). | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C20 | S23, S26 | A transport error produces no `message_truncated`/`message_hash`; a gateway JSON error produces the structured fields plus the server message capped at 200 chars. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C21 | S27 | Path labels and session ids are MD5 truncated to 16 chars (no per-report salt, so the same session links across reports). | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C22 | S28 | Two runs over identical inputs produce byte-identical zip bytes, with fixed 1980 timestamps and no uid/gid. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C23 | S18 | The default directory and zip names carry the emission timestamp (`YYYY-MM-DDTHH:mm:ss` UTC; `:` sanitized in the zip name); an explicit `--out` is respected verbatim. | `bun test test/issue-49-nan-debug-command.test.ts` exits 0 |
| C24 | S17, S18, S19 | README EN/ES document the new columns, the naming scheme, the default-no-content contract and the "not public" warning, with identical header structure. | `bash -c 'rg -q "nan-http-attempts" README.md README.es.md && rg -q "include-prompts" README.md README.es.md'` exits 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 |
| C25 | S19 | The existing #35/#44 tests are adjusted to the new naming/schema, none skipped, deleted or relaxed outside the ordered change. | `bun test test/issue-35-debug-report.test.ts test/issue-35-nan-debug-command.test.ts test/issue-35-s11-response-rays.test.ts test/issue-44-nan-debug-interval.test.ts` exits 0 |
| C26 | S19 | The emission timestamp is in `metadata.generated_at` and the artifact name, and `usage_window.json` (account/tier identity) is local-only unless `--all`. | `bun test test/issue-49-nan-debug-command.test.ts` exits 0 |
| C27 | S11, S23, PE-015 | `errors.jsonl` parses the error shape pi-ai actually writes (`<status>: {inner error object}`) as well as the raw HTTP envelope, so `error_type`/`error_code`/`error_param` are populated in production. | `bun test test/issue-49-debug-report.test.ts` exits 0 |
| C28 | S4, S31, PE-016 | A non-2xx attempt carries the gateway `error_type`/`error_code` read from a bounded body clone; the body and its message never reach the record. A fetch rejection sets `transport_error` (name only). | `bun test test/issue-49-http-attempts.test.ts` exits 0 |
| C29 | S6, S31, PE-017 | Timing is unambiguous: `time_to_header_ms` per attempt, `duration_ms` per logical request; the `response` row also carries token `usage` and the raw `finish_reason`. | `bun test test/issue-49-http-attempts.test.ts` exits 0 |

## Scope notes (decisions delegated by the request, recorded here)

- **S15's mechanism is corrected, not its behaviour.** pi-ai 1.6.0's
  `CreateProviderOptions` has no `fetch` field (`dist/models.d.ts:222-254`).
  `fetch` is a `StreamOptions` field (`dist/types.d.ts:51-58`) forwarded to the
  OpenAI client (`dist/api/openai-completions.js:187,516-546`), so the tap is an
  api wrapper that injects `options.fetch` — the same single tap S15 asks for,
  at the only point pi-ai exposes it. PE-001..PE-005.
- **`cache-anomaly.ts` keeps its ray contract** (S16's last sentence): its ray
  record is keyed by `response_id`, so an attempt with no gateway id cannot be
  stored there without breaking the S11 join. The 429 case S16 names is served
  by the attempt tap, which records `cf-ray`/status with no id required.
- **`inflight_*`/`starts_last_60s_*` are process-scoped** (S29): they are
  named `*_process*` and the report README says a tap inside one pi process
  cannot see another client sharing the key.
- **MD5 truncation** (S27): 16 characters, no per-report salt — support
  correlates the same session across reports, which is the artifact's purpose.
- **`--include-tools` implies `--include-prompts`** (S21 says "incluye además"):
  tool calls can only appear inside a transcript. `--all` keeps the pre-#49
  `--emit` behaviour, including `usage_window.json`.
- **`usage_window.json` is local-only** (S17/S27): it carries credits and the
  billing period, which identify the account/tier. It stays in the local report
  dir and enters the zip only under `--all`.
- **The local report and the zip carry the same files** (S20/S25): the default
  local directory is content-free too, so a user cannot accidentally share a
  richer directory than the preview promised. `--all` restores the old local
  richness.
- **No live gateway probe** is run: NaN's actual 429 header set is `unknown`
  (PE-014); the tap records whatever headers exist, which is the point.
- `docs/` is gitignored in this repo (owner decision); the unit doc and ledgers
  are written on disk like the #47 unit, not force-added.

## Log

- 2026-11-24 — Unit opened from issue #49. Intent resolved `proceed`: fresh
  application, no prior unit dir, clean tree at `42c8de1` (package 1.6.1, npm
  latest 1.6.1, pi/pi-ai 1.6.0). Baseline gate green there:
  `530 pass / 0 fail / 3009 expect / 41 files`, typecheck exit 0. Unit dir cut
  from the #47 shape (M/L: separate `planning-evidence.md` and
  `planning-obligations.md`), obligations O1–O22 and evidence PE-001–PE-014
  frozen before any code; criteria C1–C26.
- 2026-11-24 — Engineering correction at cut: S15's premise ("`createProvider`
  acepta el `fetch` en options") is false on pi-ai 1.6.0 (PE-001); the tap is
  implemented as an api wrapper injecting `StreamOptions.fetch`, which keeps the
  requested single-tap behavior. `cache-anomaly.ts` keeps its four-field ray
  contract (PE-013) and the 429 case is served by the tap.
- 2026-11-24 — P1 (RED): the three new suites failed with
  `Cannot find module '../src/http-attempts.ts'` (0 pass / 3 fail / 3 errors)
  before any `src/` change. The first draft of the tap harness called `fetch`
  with no injected base implementation, so the network guard fired; the harness
  was corrected to script the *base* fetch the tap wraps (a corpus defect, fixed
  before implementation).
- 2026-11-24 — P2: `src/http-attempts.ts` (whitelist, bounded sink, reader,
  one `attempt` row per fetch written immediately + one `response` row on
  completion, process-scoped inflight/60 s counters) and the outermost
  composition in `src/provider-factory.ts`.
- 2026-11-24 — P3: `src/debug-report.ts` joins the tap into `turns.jsonl`
  (`created`/`status`/`attempt_n`/request), `errors.jsonl` (`status`, `cf_ray`,
  `attempt_n`, parsed gateway body, no transport text), embeds
  `http_attempts.jsonl`, and adds `metadata.attempt_summary`.
- 2026-11-24 — P4: the privacy/naming contract (default no content, proof flags,
  `topic_hash`, MD5[:16], homedir scrub, emission-timestamped names,
  `usage_window.json` local unless `--all`), the command wiring, and the ordered
  #35/#44 test adjustments (records in `test/path-protection-records@1` and the
  unit `decisions.md`).
- 2026-11-24 — Correction batch from the reporter's V002 review (owner: "Revisa
  que parseemos todos los datos correctamente y recopilemos suficientes datos").
  Frozen first as O23–O26 / PE-015–PE-017 / C27–C29. Three verified gaps:
  (a) `parseGatewayError` required the `error` envelope, but pi-ai 1.6.0 writes
  `429: {inner object}` (PE-015) — the structured fields were always null in
  production; (b) non-2xx attempts carried no `error_type`/`error_code` and our
  `latency_ms` was really time-to-headers (the reference separates
  `first_byte_ms` from the full `latency_ms`); (c) the reference records token
  usage and `finish_reason` per 200, which we only had in `turns.jsonl`.
  Also recorded: the attached `V002` script's `COLS` do **not** match the
  issue comment's table (PE-016); our artifact is a superset for retries and
  concurrency and deliberately narrower on header/body dumps (PE-017).
- 2026-11-24 — Pre-handoff self-review fix: `readHttpAttempts` now rejects a
  row with a valid `kind` but missing fields (the window filter would have
  crashed the whole report on one corrupted line), and `scrubHome` requires a
  path boundary so `/home/agent2` is never rewritten as `~2`. Corpus extended
  red-first in the reader case; the error-row → attempt join is documented as
  best-effort under same-model concurrency (the attempt rows are authoritative).
- 2026-11-24 — P5/P6: README EN/ES section + Features/Commands rows, CHANGELOG
  1.6.2, `package.json` 1.6.2, both badges, AGENTS bullet; all validators run in
  the foreground, obligations O1–O22 flipped to `verified`; differential vs a
  `42c8de1` copy clean (base 530/0/3009/41, head 567/0/3187/44, delta = the 37
  new tests only).
- 2026-11-24 — External verify returned NEEDS-DECISION (receipt:
  `external-verify.md` in this dir): 1 blocker + 6 advisories. One §9
  correction batch, red-first: the blocker test was added to
  `test/issue-49-debug-report.test.ts` (1 fail at line 445 before any `src/`
  change), then the artifact README claim was scoped at
  `src/debug-report.ts:1249` ("outside the opt-in `sessions/` transcripts",
  `cwd` guarantee kept documented) and C19's wording aligned. Advisories fixed
  in the same batch: A1 (comment at `src/debug-report.ts:476` now says the
  fragment reaches the report only for gateway bodies), A2
  (`test/issue-35-nan-debug-command.test.ts:254` re-pointed at
  `debugReportDirName(NOW)`), A3 (false base-count annotations corrected in
  this Evidence table, `decisions.md` and PE-011 against the measured base),
  A4 (O22 validator cell now carries the `node_modules` symlink and re-runs
  green), A6a (`cwd` guarantee re-documented in the artifact README, README
  EN/ES and AGENTS.md). A5 (usage_window vs S20/D-49-05) held as
  decision-required for the owner; A6b (root README credentials claim)
  triaged as base-present, not fixed.

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-11-24 | baseline (pre-change) | `bun test` → 530 pass / 0 fail / 3009 expect / 41 files; `bun run typecheck` → exit 0 at `42c8de1` | ok |
| 2026-11-24 | RED corpus (all obligations) | `bun test test/issue-49-http-attempts.test.ts test/issue-49-debug-report.test.ts test/issue-49-nan-debug-command.test.ts` → 0 pass / 3 fail / 3 errors (`Cannot find module '../src/http-attempts.ts'`) before any `src/` change | ok |
| 2026-11-24 | O1–O8 (tap) | `bun test test/issue-49-http-attempts.test.ts` → 13 pass / 0 fail / 49 expect (retry `attempt_n`, 429 headers with no gateway id, transport class, whitelist, payload/request params, redaction shape, process-scoped inflight/RPM, bounded sink) | ok |
| 2026-11-24 | O9–O15, O21 (report) | `bun test test/issue-49-debug-report.test.ts` → 15 pass / 0 fail / 85 expect (turns join, errors structured body, home scrub, attempt_summary, default-no-content, topic hash, 16-char labels, proof flags, window filter, naming, deterministic zip) | ok |
| 2026-11-24 | O16–O18 (command) | `bun test test/issue-49-nan-debug-command.test.ts` → 9 pass / 0 fail / 35 expect (flag parsing, timestamped names, explicit `--out`, sharing preview, `--all` zip, usage-window exclusion) | ok |
| 2026-11-24 | O20 adjusted suites | `test/issue-35-debug-report.test.ts` 8 pass / 0 fail / 73 expect (base 8/69); `test/issue-35-nan-debug-command.test.ts` 13 pass / 0 fail / 52 expect (base 13/52, titles unchanged — the ordered adjustments are in-place rewrites); `test/issue-35-s11-response-rays.test.ts` 9 pass / 0 fail / 23 expect (untouched); `test/issue-44-nan-debug-interval.test.ts` 14 pass / 0 fail / 78 expect (base 14/73) | ok |
| 2026-11-24 | O19 docs validators | `bash -c 'rg -q "nan-http-attempts" README.md README.es.md && rg -q "include-prompts" README.md README.es.md && rg -q "1.6.2" package.json CHANGELOG.md'` → exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; both badges `version-1.6.2` | ok |
| 2026-11-24 | O20 full gate | `bun test` → 567 pass / 0 fail / 3187 expect / 44 files; `bun run typecheck` → exit 0 | ok |
| 2026-11-24 | O22 differential | base `42c8de1` copy (`git archive` in `mktemp`, node_modules symlinked): 530 pass / 0 fail / 3009 expect / 41 files + typecheck exit 0; head: 567 / 0 / 3187 / 44 + typecheck exit 0 — delta is exactly the 37 new tests in the three new files (every adjusted #35/#44 suite keeps its base test count; expects move with the schema: #35 report +4, #44 +5), zero base test lost | ok |
| 2026-11-24 | pre-handoff hardening (O8) | `bun test test/issue-49-http-attempts.test.ts` → 13 pass / 0 fail / 49 expect (reader skips a valid-kind/incomplete row); `bun test` → 567 pass / 0 fail / 3187 expect / 44 files; `bun run typecheck` → exit 0 | ok |
| 2026-11-24 | external verify receipt | `external-verify.md` (this dir): NEEDS-DECISION — 1 blocker (artifact README unqualified redaction claim), 6 advisories, spot check match, completeness closed | ok |
| 2026-11-24 | correction batch RED (blocker) | `bun test test/issue-49-debug-report.test.ts` before any `src/` change → 15 pass / 1 fail, failure at `test/issue-49-debug-report.test.ts:445` (missing transcripts qualifier) with the raw-path transcript assertion passing | ok |
| 2026-11-24 | correction batch fix (blocker + A1) | same suite → 16 pass / 0 fail / 88 expect; rendered artifact README differential vs pre-fix = exactly the one scoped bullet (line 23) in both the default and `--include-prompts` renders; comment at `src/debug-report.ts:476` qualified | ok |
| 2026-11-24 | correction batch gates (A2, A6a) | `bun test` → 568 pass / 0 fail / 3190 expect / 44 files; `bun run typecheck` → exit 0; O19 rg validators → exit 0; README EN/ES header diff → exit 0; `test/issue-35-nan-debug-command.test.ts` → 13 pass / 52 expect with the usage-window assertion re-pointed at `debugReportDirName(NOW)` | ok |
| 2026-11-24 | correction batch O22 re-run (A4) | repaired validator cell verbatim (`git archive` + `node_modules` symlink in `mktemp`) → 530 pass / 0 fail / 3009 expect / 41 files, exit 0; head − base = +38 tests = the 37 handoff tests + the 1 blocker test | ok |
| 2026-11-24 | correction batch triage (A3, A5, A6b) | false annotations corrected (O20/O22 rows, `decisions.md` path-protection, PE-011); A5 usage_window vs S20 escalated as decision-required (no code change); A6b credentials claim left as base-present (no code change) | ok |
| 2026-11-24 | correction-batch RED (C27) | `bun test test/issue-49-debug-report.test.ts` → the new "parses the error string pi-ai actually writes" case failed before the fix (structured fields null) | ok |
| 2026-11-24 | correction-batch RED (C28, C29) | `bun test test/issue-49-http-attempts.test.ts` → 3 new/extended cases failed before the fix (`error_type`/`error_code` absent, `time_to_header_ms`/`duration_ms`/`usage`/`finish_reason` absent) | ok |
| 2026-11-24 | O23–O25 | `bun test test/issue-49-http-attempts.test.ts` → 15 pass / 0 fail / 58 expect; `bun test test/issue-49-debug-report.test.ts` → 17 pass / 0 fail / 93 expect | ok |
| 2026-11-24 | O26 docs validators | `bash -c 'rg -q "time_to_header_ms" README.md README.es.md && rg -q "Mapping to the reference attempt CSV" src/debug-report.ts'` → exit 0; heading diff → exit 0 | ok |
| 2026-11-24 | correction-batch full gate | `bun test` → 571 pass / 0 fail / 3204 expect / 44 files; `bun run typecheck` → exit 0 | ok |
| 2026-11-24 | correction-batch differential | base `42c8de1` copy (`git archive` in `mktemp`, node_modules symlinked) → 530 pass / 0 fail / 41 files + typecheck exit 0; head → 571 pass / 0 fail / 3204 expect / 44 files + typecheck exit 0 — delta is exactly the 41 tests in the three new suites, zero base test lost | ok |
