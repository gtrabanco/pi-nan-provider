# Issue #123 — admission layer in-process (cola ante el throttle por minuto)

## Estado

Magistral del contrato de diseño. Estado actual: **issue materializado, sin implementar** (decisión del owner, 2026-12-20: "ahora no quiero que implementes, solo materializamos issue").

- Forge: https://github.com/gtrabanco/pi-nan-provider/issues/123
- Etiqueta: `enhancement`
- Branch de implementación futuro: `fix/123-admission-layer` (por crear)
- Fuente de la inspiración: [`Javi3Code/jai-inference`](https://github.com/Javi3Code/jai-inference) — crédito obligatorio en el footer del README al implementar.

## Datos que motivan el issue (medidos el 2026-12-20 sobre el sidecar real del owner)

Ventana `2026-12-17T06:57Z → 2026-12-19T01:57Z`, 22.967 requests:

| Métrica | Valor |
| --- | --- |
| Requests con algún 429 | 100 (0,43 %) |
| Muertos sin reintento de pi-ai | 53 |
| Recuperados en intento 2 | 47 |
| Modelo dominante en 429 | `deepseek-v4-flash` (151/153 intentos) |
| En vuelo al iniciar el intento que recibe 429 | p50 = 0, máx 2-3 → **no es concurrencia** |
| POSTs en la ventana de 60 s previa a un 429 | p50 = 48, p90 = 63 → **es burst por minuto** |
| Pico real de tráfico | 70 POSTs/min |

Hueco abierto que la fase shadow debe responder: el gateway marcó con `x-should-retry` a los 47 recovery pero no (o pi-ai no reintentó) a los 53 muertos; no conocemos el criterio.

## Contrato de diseño — "posponer, nunca ocultar"

incorpora el principio del owner: nada de lo implementado puede servir para ocultar errores, especialmente los que hay que reportar.

1. **Solo retrasa, jamás altera el desenlace.** El 429 del gateway llega al caller y a toda la evidencia (sidecars, anomalías, `/nan-debug`, feedback a NaN) exactamente como hoy. Sin reintentos ocultos adicionales.
2. **Multi-key / rotación de credenciales FUERA de alcance** — rotar para enmascarar un 429 oculta el error de la cuenta original. Decisión del owner 2026-12-20.
3. **Distinción throttle/cuota YA EN SHADOW** (decisión del owner): texto + headers. Solo el throttle (Retry-After transitorio) es candidato a espera; la cuota pasa al momento.
4. **`admission_wait_ms` en cada intento** (#49) — una espera sin evidencia sería otra forma de ocultar.
5. **Fail-loud** en env vars (disciplina audit #8); off-switch explícito.
6. **Solo-NaN** (decisión del owner): el wrapper actúa solo en modelos de este provider; no se empaqueta genérico para otros proveedores.

## Decisiones tomadas (owner, 2026-12-20)

- shadow + enforce, ambas fases aprobadas.
- Distinción por texto/headers throttle vs cuota **también en shadow** (ya en fase 1).
- Crédito a jai-inference en el footer del README, obligatorio.
- **Pendiente de decidir: modo por defecto** — candidatos `off` (seguro) vs `shadow` (recomendado: datos desde el día uno sin riesgo de comportamiento).

## Dónde encaja la implementación (cuando se haga)

`src/admission.ts` nuevo + wiring en `src/provider-factory.ts` en la cadena de wrappers:

```
attempt tap (#49) → anomaly capture (#35) → [admission #123] → overflow (#3/#18)
→ mid-convo repair (#58) → reasoning-only guard (#63/#73) → sanitizer (#52/#89)
```

Fases, configuración propuesta (`NAN_ADMISSION_MODE` / `NAN_ADMISSION_RPM` / `NAN_ADMISSION_MAX_WAIT_MS` / `NAN_ADMISSION_MAX_QUEUED`), suite RED y alcance completo: ver el cuerpo del issue #123 en el forge, que es la referencia canónica. Este documento no lo duplica.

## Próximos pasos (al desbloquear)

1. Decidir el modo por defecto (`off` vs `shadow`) con el owner.
2. `git checkout -b fix/123-admission-layer`; suite RED `test/issue-123-admission.test.ts` primero (admitir, esperar, expirar, clasificación throttle/cuota, shadow solo-cuenta, off-switch, interacción #49).
3. Implementación mínima + wiring, `bun test && bun run typecheck && bun run fmt`.
4. README dual + footer de crédito + changeset (PATCH).
