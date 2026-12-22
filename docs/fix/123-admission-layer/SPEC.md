# Issue #123 — admission layer in-process (cola ante el throttle por minuto)

Source: https://github.com/gtrabanco/pi-nan-provider/issues/123. Baseline:
`main` @ `94345f0`, `package.json` **1.10.8**, devDependencies pi / pi-ai
**1.10.0**. Resolved CLI pin:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2`.

## Objective

1. Add the in-process admission layer (`src/admission.ts`) at the provider
   boundary, between the #35 cache-anomaly capture and the #3/#18 overflow
   classifier: an exact 60 s sliding window per API-key fingerprint plus a
   bounded FIFO wait queue for the per-minute throttle burst.
2. Ship both phases: **shadow** (counts and records what would have waited; zero
   behaviour change) and **enforce** (opt-in bounded wait, explicit timeout
   before spending a request, Retry-After fed back into the window).
3. Keep the contract "postpone, never hide": a 429 the gateway still answers
   reaches the caller and every sidecar exactly as today, no hidden extra
   retries, no credential rotation, no wait without evidence (`admission_wait_ms`
   on the issue #49 attempt record), and only models registered by this provider
   are touched.
4. Expose configuration through `NAN_ADMISSION_MODE`, `NAN_ADMISSION_RPM`,
   `NAN_ADMISSION_MAX_WAIT_MS`, `NAN_ADMISSION_MAX_QUEUED` and
   `/nan-settings admission <off|shadow|enforce>`; invalid values fail loudly
   before a request is spent.

## Why

The owner's own `nan-http-attempts.jsonl` (2026-12-17 → 2026-12-19, 22,967
requests) measured 100 requests hitting a 429 (0.43 %); 53 died definitively
while 47 recovered on attempt 2. It was not concurrency (p50 = 0 requests in
flight) but a per-minute burst: 429s arrive with p50 = 48 and p90 = 63 POSTs in
the previous 60 s, peak 70/min, and `deepseek-v4-flash` concentrates 151/153
attempts. A bounded in-provider wait queue can smooth that burst without hiding
the outcome or adding hidden retries.

## User outcome

- With `shadow`, every POST joins the window and the bounded
  `nan-admission-shadow.jsonl` sidecar records `would_wait_ms`, the throttle vs
  quota classification of every real 429 and whether skipping the wait was the
  right call — no behaviour change.
- With `enforce`, over-limit requests wait in FIFO order up to
  `NAN_ADMISSION_MAX_WAIT_MS`, with `admission_wait_ms` recorded on the #49
  attempt row; a wait that cannot fit fails before the request with
  `admission_wait_exceeded` (D-123-10; named `admission_timeout` at apply time), and a real 429 still returns intact with its `Retry-After`
  feeding the window.
- `off` is an explicit no-op; bad env values fail loudly with the variable name
  and value.

## Acceptance criteria

| id  | S#                   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                | Check                                                                                                                                                                   |
| :-- | :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S3, S5           | `src/admission.ts` owns an exact 60 s sliding window per hashed API-key fingerprint; every POST joins it; over-limit requests in shadow compute `would_wait_ms` and never wait; `off` records nothing and never waits; different fingerprints have independent windows.                                                                                                                                                  | `bun test test/issue-123-admission.test.ts` exits 0 (`shadow` group)                                                                                                    |
| C2  | S3.3, S3.4, S4       | Every real 429 is classified throttle vs quota from headers (`Retry-After`, `rate-limit-*`) and body text; unknown defaults to throttle (uncertain) in shadow; the bounded `nan-admission-shadow.jsonl` sidecar records the classification, the message excerpt and `no_wait_correct`; a throttle Retry-After feeds the enforce window while a quota 429 does not.                                                       | same suite (`classification` + `shadow` + `enforce` groups)                                                                                                             |
| C3  | S3.1, S3.2, S3.6, S4 | The wrapper only acts on models from its provider id; a 429 is returned untouched with the full #49 attempt evidence (status, headers, body not stored) and zero hidden extra fetches; credentials are never logged or stored raw and multi-key rotation is absent.                                                                                                                                                      | same suite (`shadow` + `attempt tap` + `only-NaN` groups)                                                                                                               |
| C4  | S3.4, S3.5, S5       | `admission_wait_ms` is present on the #49 attempt record (0 in shadow, real wait in enforce) and visible in the report's `http_attempts.jsonl`; `/nan-debug` exposes the `admission_wait_exceeded` error subtype; configuration defaults are `shadow` / 60 rpm / 30 s / 32; invalid env values throw loudly before any request.                                                                                          | same suite (`configuration` + `attempt tap` + `/nan-debug` groups)                                                                                                      |
| C5  | S4.2, S4.3, S5       | Enforce waits FIFO until the oldest POST leaves the window; a wait beyond `maxWaitMs` throws `admission_wait_exceeded` before the request/fetch; the queue bound refuses extras with `admission_queue_full`; both are recorded in the sidecar.                                                                                                                                                                           | same suite (`enforce` group)                                                                                                                                            |
| C6  | S5, S1               | `/nan-settings admission <off\|shadow\|enforce>` validates and persists in `nan-provider.json`; status reports the effective mode and source; env wins over persisted.                                                                                                                                                                                                                                                   | same suite (`settings` group)                                                                                                                                           |
| C7  | S1, repo AGENTS.md   | Wrapper chain in `src/provider-factory.ts` is attempt tap → anomaly capture → admission → overflow classifier → mid-convo repair → reasoning-only guard → sanitizer for both api entries; existing #49/#35/#3/#58/#63/#116 suites remain green; README EN/ES mirrors document the feature and credit `Javi3Code/jai-inference` in the footer; one PATCH changeset cites #123 and `package.json` version stays untouched. | `bun test` exits 0; `bun run typecheck` exits 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; changeset/shape `rg` checks in Evidence |

## Impact

- `src/admission.ts` (new) — config parser, key fingerprint, 429 classifier,
  exact sliding window + bounded FIFO gate, shadow sidecar sink/reader, wrapper.
- `src/http-attempts.ts` — `admission_wait_ms` on attempt rows and shared
  per-stream admission state handoff.
- `src/provider-factory.ts` — admission wrapper wired into both api chains and
  `admissionShadowSink`/`admissionConfig` options.
- `src/nan-state.ts` — persisted `admissionMode` setting.
- `src/feedback-command.ts` — `/nan-settings admission` key, validation and
  status display.
- `src/debug-report.ts` — additive `admission_wait_exceeded`/`admission_queue_full`
  error subtypes; attempt rows (including `admission_wait_ms`) stay in the
  report's `http_attempts.jsonl`.
- `test/issue-123-admission.test.ts` (new) — frozen-failure corpus.
- `README.md`, `README.es.md`, `AGENTS.md`, `.changesets/`, `docs/LOGS.md`,
  `test/decisions.md`, this unit.

## Non-goals

- No credential pool / key rotation: rotating to mask a 429 would hide the
  original account error NaN needs to measure (S3.2).
- No concurrency semaphore: the measured in-flight p50 was 0.
- No external proxy or generic package for other providers (S3.6).
- No hidden retries: the admission layer only delays before a request; pi-ai's
  own retry behaviour and every 429 outcome are untouched.
- No live gateway probe or quota spent: classification rules are deterministic
  from headers/text and pinned with injected fetch fixtures.

## Future cost

- Shadow writes one bounded JSONL row per POST and one per 429; `enforce` adds a
  FIFO waiter per key. Both reuse `src/jsonl-sink.ts`'s 10 % watermark compact,
  so no new dependency and no unbounded growth. Any future calibration of RPM or
  the classifier should read `nan-admission-shadow.jsonl` first; tuning is env or
  `/nan-settings admission` only, no release.

## Applicable tests

- `test/issue-123-admission.test.ts` — the new acceptance corpus (all groups).
- `test/issue-49-http-attempts.test.ts`, `test/issue-49-debug-report.test.ts`,
  `test/issue-49-nan-debug-command.test.ts` — #49 attempt shape and report join.
- `test/issue-35-debug-report.test.ts`, `test/issue-44-nan-debug-interval.test.ts`,
  `test/issue-116-responses-stream-terminal-event.test.ts` — classifier/subtype
  and untouched output regressions.
- `test/issue-58-mid-convo-system.test.ts`,
  `test/issue-63-reasoning-only-circuit-breaker.test.ts`,
  `test/issue-3-model-switch-overflow.test.ts` — wrapper chain neighbours.
- `test/issue-119-nan-feedback-flow.test.ts`,
  `test/issue-103-nan-report-feedback.test.ts` — `feedbackModel` and `/nan-debug`
  `--report` surfaces.
- `test/compat.test.ts`, `test/repo-layout.test.ts` — registration and layout.

## Known pre-existing issues

- `.agentic-workflow/journal/` and `docs/ROADMAP.md` do not exist in this
  clone, so the session entry appends to `docs/LOGS.md` and there is no roadmap
  row writer to call.
- The owner's issue #123 left the default mode pending (`off` vs `shadow`); this
  unit ships the issue's recommended `shadow` default and exposes the switch via
  env and `/nan-settings admission`. Recorded as D-123-01. **Owner ratified
  `shadow` as the final default on 2026-12-20** (live replay of the owner's own
  `nan-http-attempts.jsonl` was presented with the decision: enforce with the
  stock knobs would have retained only 17/127 of the real dead 429s, while
  Retry-After feedback would have retained 104/127 — shadow keeps measuring so
  the enforce activation can use tuned knobs later).

## Verbatim request (frozen)

- **S1** — owner instruction: `Apply to this repository: issue #123`

- **S2** — issue title: `admission layer in-process: cola de espera ante el throttle por minuto (429 burst), shadow + enforce, solo-NaN, nunca ocultar errores`

- **S3** — issue §Contrato de diseño — "posponer, nunca ocultar", verbatim:

  > 1. **La admisión solo retrasa, jamás altera el desenlace.** Si aun colando por nuestra cola el gateway responde 429, llega al caller _exactamente como hoy_: sidecars completos en `nan-http-attempts.jsonl`, anomalías, `/nan-debug`, feedback a NaN. Cero reintentos ocultos adicionales.
  > 2. **Multi-key / rotación de credenciales: FUERA de alcance** — rotar para enmascarar un 429 oculta el error de la cuenta original, que NaN debería poder medir y oír. La decisión del owner lo cierra (2026-12-20).
  > 3. **Distinción por texto/headers entre throttle y cuota YA EN SHADOW**: solo el throttle por minuto (Retry-After transitorio) es candidato a espera; los 429 de cuota/agotamiento pasan al momento, intactos y visibles (decisión del owner, 2026-12-20).
  > 4. **Toda espera queda registrada**: `admission_wait_ms` en el registro del intento (#49). Una espera sin evidencia sería otra forma de ocultar.
  > 5. **Fail-loud** en env vars mal puestas (disciplina audit #8 ya del repo); off-switch explícito.
  > 6. **Alcance solo-NaN**: el wrapper solo actúa en los modelos registrados por este provider. No se empaqueta como paquete externo genérico (decisión del owner: un paquete externo funcionaría con todos los proveedores pero aquí no tiene sentido).

- **S4** — issue §Doble cara del 429 y §Fases, verbatim:

  > ### Doble cara del 429 (a distinguir)
  >
  > - **Throttle por minuto** (~60 rpm por API key, transitorio, Retry-After corto): candidato a espera en cola.
  > - **Cuota/agotamiento** (mensual/credits, pi-ai lo clasifica no-reintentable): pasa al momento, visible.
  >
  > Clasificación determinista por cabeceras (`Retry-After`, `rate_limit-*` de IETF si aparecen) y por el texto del mensaje del gateway; lo que no se pueda clasificar con seguridad se trata como throttle (a esperar) en shadow pero su texto se registra para calibrarlo.
  >
  > ## Fases
  >
  > ### Fase 1 — shadow (cero cambio de comportamiento)
  >
  > - Cada POST suma a la ventana por fingerprint; en shadow NO se espera: se computa si habría esperado, cuántos ms, y se registra en el sidecar.
  > - Con cada 429 real recibido, clasificarlo (throttle vs cuota) y registrar si la no-espera fue la decisión correcta.
  > - Sirve para: calibrar el umbral real (¿60 rpm confirmado?), medir cuántos de los 53 muertos la cola los habría salvado, y entender el criterio del gateway con `x-should-retry`.
  > - Nuevo sidecar acotado reutilizando `src/jsonl-sink.ts` (#77): p. ej. `nan-admission-shadow.jsonl`.
  >
  > ### Fase 2 — enforce (opt-in tras validar datos de shadow)
  >
  > - La cola activa: espera acotada (`NAN_ADMISSION_MAX_WAIT_MS`, default propuesto 30 s) con orden de llegada FIFO; expira → error ANTES de gastar la petición (clasificado `admission_timeout`, visible en sidecars y /nan-debug, nunca convertido en 429.gateway falsos).
  > - Re-atribución honesta del Retry-After: si el gateway aún responde 429 con la cola activa, su Retry-After alimenta la ventana — feedback medido, no inventado.

- **S5** — issue §Configuración (borrador, fail-loud), verbatim:

  > | Variable / setting                               | Default (a decidir)                                                                                                          | Semántica                                    |
  > | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
  > | `NAN_ADMISSION_MODE` / `/nan-settings admission` | **pendiente de decidir** — candidatos: `off` (seguro, cero riesgo) vs `shadow` (datos desde día uno sin riesgo, recomendado) | `off \| shadow \| enforce`                   |
  > | `NAN_ADMISSION_RPM`                              | (la medición de shadow fija el real)                                                                                         | Umbral por fingerprint de key                |
  > | `NAN_ADMISSION_MAX_WAIT_MS`                      | 30000                                                                                                                        | Tope de espera en cola (solo enforce)        |
  > | `NAN_ADMISSION_MAX_QUEUED`                       | 32                                                                                                                           | Tope de encolados simultáneos (solo enforce) |

- **S6** — issue §Evidencia y regresión, verbatim:

  > - Suite RED primero: `test/issue-<n>-admission.test.ts` (admitir, esperar y salir, expirar por timeout, clasificación throttle/cuota por texto y headers, shadow solo-cuenta, off-switch, interacción con el tap #49).
  > - README dual (EN/ES) + **crédito a jai-inference en el footer** (obligatorio).
  > - Cambioset correspondiente.

- **S7** — issue §Fuera de alcance, verbatim:

  > - Rotación / pool de credenciales (multi-key) — enmascararía errores que NaN debería ver.
  > - Semáforo de concurrencia por slots (medido: no es nuestro problema) — si algún día lo hace falta sería otra unidad.
  > - Un paquete externo genérico para otros proveedores.

## Risk tier

Computed with the resolved CLI over the planned set:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2 ceremony tier classify --paths ...`

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "7 path(s) carry executable content: src/admission.ts, src/debug-report.ts, src/feedback-command.ts, …",
	"reason_kind": "executable-content",
	"task_size": {
		"understood": true,
		"contained_risk": "contained",
		"resumable_from_diff": true,
		"ceremony": "unit-doc",
		"verification": "gates"
	},
	"signals": []
}
```

## Tasks

- **P1** — freeze the ledgers, write `test/issue-123-admission.test.ts` RED on
  base `94345f0`, record the test-decision row. (validator: new suite fails on
  the base tree because `src/admission.ts` is missing)
- **P2** — implement `src/admission.ts` (config, fingerprint, classifier,
  window/gate, sidecar, wrapper) and wire `src/http-attempts.ts`,
  `src/provider-factory.ts`. (validator: new suite + #49/#35/#3/#58/#63/#116
  suites exit 0)
- **P3** — add `admissionMode` to `src/nan-state.ts`, `/nan-settings admission`
  to `src/feedback-command.ts`, and the `/nan-debug` subtype + wait field in
  `src/debug-report.ts`. (validator: new suite settings/debug groups exit 0)
- **P4** — update README EN/ES (feature, env vars, `/nan-settings`, footer
  credit to `Javi3Code/jai-inference`), `AGENTS.md`, changeset fragment,
  `docs/LOGS.md`, unit evidence/obligations. (validator: README parity, changeset
  and no-version-bump checks exit 0)
- **P5** — run full gates in the foreground, base-vs-change differential on the
  untouched surfaces, remove scratch, hand off. (validator: `bun test` exits 0
  within budget; `bun run typecheck` exits 0)

## Evidence

| date       | work                                                                                          | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | checks |
| :--------- | :-------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-20 | P0 — state + ledgers                                                                          | baseline `bun test` 1204 pass / 0 fail / 80 files (4.24 s loaded host); `bun run typecheck` exit 0 (133 files); risk tier computed `standard`; unit ledgers cut before code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-20 | O1 — RED corpus                                                                               | `bun test test/issue-123-admission.test.ts` on the base tree (`94345f0` before implementation) → `Cannot find module '../src/admission.ts'` (0 pass / 1 fail / 1 error); on the change the suite is 16 pass / 0 fail / 86 expect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ok     |
| 2026-12-20 | O2, O3, O4, O5, O6, O7 — implementation + wiring                                              | `bun test test/issue-123-admission.test.ts` → 16 pass / 0 fail / 86 expect; full `bun test` → 1220 pass / 0 fail / 7954 expect / 81 files; `bun run typecheck` → exit 0 (135 files, no errors). Covers config/fingerprint/classifier, shadow would-wait + intact 429 + off-switch + fail-loud, enforce wait/timeout/queue/Retry-After/quota, only-NaN scope, #49 `admission_wait_ms` (shadow 0, enforce 60000, 429 attempt intact), `/nan-settings admission`, `/nan-debug` admission_timeout subtype and http_attempts admission_wait_ms; existing #49/#116/#119/#58/#63/#3 suites all green in the full run.                                                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-20 | O8, O9 — docs parity                                                                          | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -q "Javi3Code/jai-inference" README.md README.es.md` exits 0; both READMEs document the admission feature, env vars, `/nan-settings admission`, sidecar and credit; `AGENTS.md` records the facts; badges match package version 1.10.8                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | ok     |
| 2026-12-20 | O10 — release metadata + docs state                                                           | `.changesets/2026-12-20-fix-edd20df7.md` cites issue 123 with type fix; `git diff 94345f0 -- package.json \| rg -q '^[+-].*"version"'` exits 1 (version 1.10.8 unchanged); `rg -n "Author: Pi\|Generated by AI\|Co-authored-by" src test scripts` finds no AI stamp in code; unit-doc validate → `{"ok": true, "violations": []}`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-20 | O11, O12 — gates + differential                                                               | Foreground `bun test` 1220 pass / 0 fail / 7954 expect / 81 files (two loaded-host runs: wall 7.11–9.76 s, user CPU 4.29–4.37 s; ≤5 s budget recorded with host-load context as in #119); `bun run typecheck` exit 0 (135 files); base `94345f0` vs change differential over shared debug/feedback fixture → `DIFF_CLEAN` (0 differences; rendered README intentionally revised); scratch removed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-20 | Correction batch (external-verify receipt 2026-12-20) — O13 (B1), O14 (A1/D-123-10), O15 (A2) | Correction corpus `test/issue-123-corrections.test.ts` RED at `de86ec7` (3 fail / 2 control pass: fleet counts, old-token retryability) → green after the batch (5 pass / 0 fail / 8 expect). Unit acceptance corpus re-run green 16/0/86; issue #68 delegation suite green 12/0/53; error-class differential battery (14 real-world messages + both queue-full shapes) → `DIFF_CLEAN` against the receipt head; full `bun test` 1225 pass / 0 fail / 7962 expect / 82 files; `bun run typecheck` exit 0 (136 files); README parity exit 0, credit present, badges 1.10.8, version untouched, no AI stamps; `unit-doc validate` → `{"ok": true, "violations": []}`. Fleet count now five in `src/jsonl-sink.ts`, matching both READMEs; AGENTS #77 bullet lists five sidecars and four creators; refusal token `admission_wait_exceeded` with the D-123-10 truthful invitation synced across src/tests/README/AGENTS/SPEC. | ok     |

## Progress log

2026-12-20 — intent resolved `proceed`; issue #123 read; baseline gates and computed risk tier recorded; ledgers cut; RED corpus authored.
2026-12-20 — P2: implemented `src/admission.ts` (config/fingerprint/classifier/exact window/FIFO gate/bounded sidecar/wrapper) and wired `src/http-attempts.ts`, `src/provider-factory.ts`; updated `test/issue-49-http-attempts.test.ts` shape pin for the required `admission_wait_ms` field with a decisions justification/approval row; new suite green.
2026-12-20 — P3: `admissionMode` in `src/nan-state.ts`, `/nan-settings admission` validation/status in `src/feedback-command.ts`, additive `admission_timeout`/`admission_queue_full` subtypes in `src/debug-report.ts` keeping existing `error_subtypes` exact counts unchanged.
2026-12-20 — P4/P5: README EN/ES mirrors + mandatory jai-inference footer credit, AGENTS facts, PATCH changeset, differential `DIFF_CLEAN`, unit ledgers/evidence updated, obligations 12/12 verified, session log appended; awaiting owner external verification.
2026-12-20 — P6 correction batch: external-verify receipt triaged (B1 fix, A1 fix-by-decision D-123-10, A2 fix); correction corpus authored RED-first (`test/issue-123-corrections.test.ts`); `src/jsonl-sink.ts` fleet count repaired to five; refusal token renamed to `admission_wait_exceeded` across `src/admission.ts`, `src/debug-report.ts`, both READMEs, AGENTS and the unit surfaces with the truthful retry-invitation message; D-123-10 records the retryability decision; O13–O15 verified on foreground validators; obligations 15/15 verified; full gates green (1225/0/7962/82 + typecheck 136 files); awaiting owner re-verification of the correction batch.

## Next

Owner external verification of the diff; no push/PR created and no live probe or credit spent.

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/123
- Inspiration (credit in both README footers): https://github.com/Javi3Code/jai-inference
- Related prior units: `docs/fix/issue-49-nan-debug-http-attempts/SPEC.md`,
  `docs/fix/issue-119-nan-feedback-flow/SPEC.md`
- Resolved CLI: `@gtrabanco/agentic-workflow@5.1.0-canary.20261218.2`

## Branch

`fix/123-admission-layer` (local apply on `main`, no push requested)

## Depends on

Empty — independent unit.

## Regression scope

- HTTP attempt evidence and report join: `bun test test/issue-49-http-attempts.test.ts test/issue-49-debug-report.test.ts test/issue-49-nan-debug-command.test.ts`.
- Debug report classifiers and subtypes: `bun test test/issue-35-debug-report.test.ts test/issue-44-nan-debug-interval.test.ts test/issue-116-responses-stream-terminal-event.test.ts`.
- Feedback settings and flow: `bun test test/issue-119-nan-feedback-flow.test.ts test/issue-103-nan-report-feedback.test.ts`.
- Wrapper-chain regressions: `bun test test/issue-58-mid-convo-system.test.ts test/issue-63-reasoning-only-circuit-breaker.test.ts test/issue-3-model-switch-overflow.test.ts`.
- Registration and layout: `bun test test/compat.test.ts test/repo-layout.test.ts`.
