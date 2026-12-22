# Issue #120 — `/nan-gpu`: deferred `nan_gpu_*` tools and command over the `nan gpu` CLI

Source: https://github.com/gtrabanco/pi-nan-provider/issues/120. Baseline:
`main` @ `02bcdb2`, `package.json` **1.10.8**, devDependencies pi / pi-ai
**1.10.0**. Resolved CLI pin:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261220.1`.

## Objective

1. Add `src/gpu/` with the deterministic policy and CLI wrapper for NaN's
   Dedicated GPU CLI (`nan` ≥ 0.2.14): version gate, `capabilities --json`
   before hosted managed-job operations, separated stdout/stderr, exit code
   first, validated JSON, loud failure on missing/old binary, injectable for
   tests, never reading or printing credentials.
2. Expose the twelve deferred `nan_gpu_*` tools (one per step) with TypeBox
   schemas, `outputSchema`, correct annotations and codemode-friendly
   structured results.
3. Require a deterministic human approval record for every spend:
   `/nan-gpu approve <quote-id> --max-eur EUR [--accept-unverified]
[--accept-restricted]` persists the quote id, capped micros, expiry and
   consents in the agent dir; launch refuses without a valid unexpired
   approval, refuses an increased or mismatching cap, and derives consent
   flags from the quote matrix.
4. Ship the human `/nan-gpu` command for the deterministic steps (`status`,
   `quote`, `approve`, `show`, `stop`, `download`, `capabilities`), the
   `/nan-mcp` GPU-tool toggle with env override and the `/nan-settings`
   `nanGpuShell` block enforced by a `tool_call` hook on shell calls.
5. Add the read-only GPU section to `/nan-usage`: a second REST read of
   `GET /dedicated/v1/models` with the same key/timeout, plus optional silent
   CLI enrichment (`nan gpu status --json`) that never makes `/nan-usage`
   depend on the CLI.
6. Keep tests offline (fixtures + injected execution/fetch), `bun test` ≤ 5 s,
   typecheck clean, README EN/ES mirrors and AGENTS facts in sync.

## Why

Issue #120 ports the deterministic half of the community `nan-gpu` skill
(`helmcode/community-skills @ e9ab510`, `skills/nan-gpu/SKILL.md`) into code:
micro arithmetic, consent matrix, quote expiry, uncertain-outcome recovery,
resume preconditions, funding cutoff, private publication preconditions and
safe artifact inspection are policy, not model memory. The CLI is the
transport for jobs while `GET /dedicated/v1/models` lets status list active
dedicated endpoints with the personal API key without the CLI.

## User outcome

- The model can discover and call `nan_gpu_status`, `nan_gpu_check`,
  `nan_gpu_check_image`, `nan_gpu_check_tensor`, `nan_gpu_prepare_python`,
  `nan_gpu_quote`, `nan_gpu_launch`, `nan_gpu_jobs`, `nan_gpu_show`,
  `nan_gpu_stop`, `nan_gpu_download` and `nan_gpu_publish` from codemode
  without paying prompt tokens until needed.
- No tool or command can launch a paid job or endpoint without a valid,
  unexpired human approval for that quote and cap; prompt injection cannot
  create the approval because only the slash command writes it.
- Uncertain CLI outcomes (`launch_outcome_unknown`, malformed launch output,
  lost responses) are surfaced with verify-state guidance and never retried
  blindly.
- `/nan-mcp gpu disable` (or `NAN_GPU_TOOLS=0`) disconnects the GPU tools on
  the next load; `/nan-settings nanGpuShell block` blocks `nan gpu` through
  shell tools.
- `/nan-usage` shows dedicated endpoints when the personal key lists them and
  optionally GPU balance/active jobs when the CLI succeeds, degrading
  silently otherwise.

## Acceptance criteria

| id  | S#              | Criterion                                                                                                                                                                                                                                                                                                                              | Check                                                                                                           |
| :-- | :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S12-C1      | No tool or command launches a job/endpoint without a valid unexpired approval record; `--max-eur` never exceeds the approved cap and a mismatching/increased cap is refused; consent flags come from the quote matrix (missing/non-boolean required fields stop).                                                                      | `bun test test/issue-120-nan-gpu.test.ts` exits 0 (`policy` + `approval` + `launch` groups)                     |
| C2  | S12-C2          | Micros are integers; `--max-eur` parses and formats with at most six decimals, never rounds, and uses `max_cost_micros` as the quote ceiling.                                                                                                                                                                                          | same suite (`micros` group)                                                                                     |
| C3  | S12-C3, S10     | Uncertain outcomes verify state before retry; `launch_outcome_unknown`/malformed launch output never retries blindly; release is verified with terminal rental status plus `billing_ended_at` when billed; dedicated chat errors classify 503+Retry-After as one retry, 409 endpoint_paused as resume instruction and 410 as terminal. | same suite (`errors` + `stop` + `dedicated` groups)                                                             |
| C4  | S12-C4          | Missing `nan`, version < 0.2.14 or capabilities missing the requested kind/mode stop loudly before upload or quote; arbitrary Python/Docker/custom workloads always stop.                                                                                                                                                              | same suite (`cli` + `capabilities` groups)                                                                      |
| C5  | S12-C5          | Resume is allowed only for train/finetune/simulation with `has_checkpoint` and >3 h remaining; private publication requires a done job with positive artifact bytes, a private `OWNER/NAME` repository, explicit confirm, HF token present, and `--wait` only when the CLI help proves it.                                             | same suite (`resume` + `publish` groups)                                                                        |
| C6  | S12-C6, S7      | `/nan-mcp` disconnects the GPU tools with persisted/env precedence; `/nan-settings nanGpuShell` blocks `nan gpu` shell invocations through the `tool_call` hook; both persisted in `nan-provider.json`.                                                                                                                                | same suite (`gate` + `shell-guard` + `settings` groups)                                                         |
| C7  | S12-C7, S9, S11 | The twelve tools are deferred with namespace `nan_gpu`, correct annotations and `outputSchema`; `/nan-gpu` command covers deterministic steps; `/nan-usage` adds the GPU REST section with optional silent CLI enrichment; READMEs EN/ES synchronized; suite ≤5 s, typecheck clean, network-guard intact.                              | same suite (`tools` + `command` + `usage` + `docs` groups); `bun test`; `bun run typecheck`; README parity diff |

## Impact

- `src/gpu/policy.ts` (new) — pure micros, consent, quote, approval, error,
  resume, funding, publication and artifact-inspection policy.
- `src/gpu/cli.ts` (new) — injectable `nan` CLI wrapper, version/capabilities
  gates, stdout/stderr separation, exit-code-first JSON parsing, mutation
  uncertainty.
- `src/gpu/approvals.ts` (new) — atomic quote cache and approval records in
  the agent dir.
- `src/gpu/dedicated.ts` (new) — `GET /dedicated/v1/models` transport shared
  by status and `/nan-usage`.
- `src/gpu/operations.ts`, `src/gpu/tools.ts`, `src/gpu/command.ts`,
  `src/gpu/gate.ts`, `src/gpu/shell-guard.ts` (new) — shared operation glue,
  twelve deferred tools, `/nan-gpu`, gate and shell hook.
- `src/nan-state.ts` — persisted `gpuTools` and `nanGpuShellBlocked` keys.
- `src/commands.ts` — `/nan-mcp gpu` toggle/status alongside media.
- `src/usage.ts` — dedicated endpoints + optional CLI GPU section.
- `src/index.ts` — registers GPU tools (gated), `/nan-gpu`, shell hook, and
  passes the default CLI executor to `/nan-usage`.
- `test/issue-120-nan-gpu.test.ts` (new), updated affected exact-list/usage
  suites and `test/decisions.md`.
- `README.md`, `README.es.md`, `AGENTS.md`, `.changesets/`, `docs/LOGS.md`,
  this unit.

## Non-goals

- No dedicated endpoints as pi chat models (sanitizer drop of tools/reasoning/
  schema is future work named by the issue).
- No isolated/custom Python or Docker execution: always refused, even when
  capabilities would allow it.
- No credential reading, no key listing/creation/revocation tools, no portal
  settings, no open-ended rentals.
- No live CLI probe or live API call in tests; all transports are injected.
- No package version bump in this PR.

## Future cost

A new GPU step adds one tool definition and one CLI method; approval state is
two bounded JSON documents in the agent dir (`nan-gpu-quotes.json`,
`nan-gpu-approvals.json`). Any NaN CLI version bump updates
`NAN_GPU_MIN_CLI_VERSION` and the fixtures/tests together.

## Applicable tests

- `test/issue-120-nan-gpu.test.ts` — new acceptance corpus.
- `test/compat.test.ts`, `test/issue-85-native-media-tools.test.ts`,
  `test/issue-107-raw-media-api.test.ts` — registration/tool-list surfaces.
- `test/nan-usage-command.test.ts`, `test/env-base-url.test.ts` — usage fetch
  and rendering including the second dedicated endpoint fetch.
- `test/issue-70-repo-skills.test.ts`, `test/repo-layout.test.ts`,
  `test/issue-72-readme-heading-parity.test.ts` — packaging/docs parity.

## Review (2026-12-21 — Missed-Feature Audit)

REVIEW-VERDICT: PASS

- Findings: 0 material, 2 report-notes
- Evidence reproduced: yes
- AC integrity: unchanged from triage

Evidence reproduced (expansion of the line above; kept outside the fixed block): `bun test` 1262 pass / 0 fail in 3.65 s; `bun run typecheck` exit 0, 146 files; README EN/ES heading parity diff clean; `gh pr view 125` state OPEN.

Feature-by-feature cross-check against the issue's verbatim proposal (S2–S12) and the community skill source (206 lines, re-fetched and read in full): all twelve `nan_gpu_*` tools exist with the required namespace/exposure/annotations (readOnlyHint on status/check/check_image/check_tensor/quote/show/jobs; destructiveHint on launch/stop/publish; destructiveHint:false on prepare_python/download), `src/gpu/` carries both layers, the deterministic approval, the consent matrix, integer micros with the no-rounding `--max-eur` contract, quote expiry, capabilities gating with custom-workload STOP, the full error/recovery table (launch_outcome_unknown, key_outcome_unknown, price_changed/allocation_failed, job_storage_unavailable, nonfinite_output, training_checkpoint_too_large, job_model_too_large, baseline_insufficient_refusals/baseline_truncated, invalid_tensor), funding cutoff with the negative-balance shutdown warning, resume preconditions (>3 h, checkpoint, resumable kinds, `--resume-from`), private publication preconditions with `--wait` help verification, safe tar inspection without extraction, image/tensor/python offline paths, the dedicated-chat error classifier (503+Retry-After single retry, 409 endpoint_paused resume, 410 terminal), `/nan-gpu` subcommands, `/nan-mcp gpu` gate with env precedence, `/nan-settings nanGpuShell` shell hook, `/nan-usage` dedicated section with optional silent CLI enrichment, offline tests, and synchronized READMEs.

Report-notes (non-blocking):

1. `architecture_unsupported` / `unsupported_weights` / capacity errors intentionally have no dedicated `classifyGpuError` case: the default branch's guidance (“Report the actual CLI/gateway error instead of substituting a different model, region, job kind or operation”) is exactly the skill's prescription for them, so they are covered semantically.
2. The community skill's `nan gpu jobs upload FILE` step is absent by design: the issue's verbatim S4 enumerates exactly twelve tools, `dataId` is a quote parameter, and dataset upload stays a user-held action (SPEC non-goal); adding an upload tool would expand scope beyond the issue.

Owner external verification of PR #125 remains the unit's next step.

## Known pre-existing issues

- `.agentic-workflow/journal/` and `docs/ROADMAP.md` do not exist in this
  clone; the session entry appends to `docs/LOGS.md` and no roadmap row writer
  is available.
- The package formatter baseline is not clean; only touched files are kept
  formatted as the #123 precedent records.

## Verbatim request (frozen)

- **S1** — owner instruction: `Apply to this repository: issue #120 & create the PR when you have finished the implementation`

- **S2** — issue title: `` `/nan-gpu`: tools diferidas nan_gpu_* y comando sobre el CLI nan gpu con policy determinista, gate en /nan-mcp y bloqueo de llamadas vía /nan-settings ``

- **S3** — issue §Propuesta 1, verbatim:

  > 1. **`src/gpu/`** con dos capas:
  >    - `cli.ts`: wrapper del binario `nan` (version gate ≥ 0.2.14, `capabilities --json` antes de operaciones hosted, stdout y stderr separados, exit code primero, JSON validado, fallo ruidoso si el binario falta o es viejo, inyectable para tests). Nunca lee ni imprime credenciales.
  >    - `policy.ts`: funciones puras con la política de la skill: matriz `compatibility × restricted → flags de consentimiento` (campos ausentes/no booleanos = parar); micros enteros y `--max-eur` con ≤6 decimales; techo = `max_cost_micros`; expiración de quote; `launch_outcome_unknown`/`key_outcome_unknown`/`price_changed`/`job_storage_unavailable` → verificar estado antes de reintentar; reglas de resume (solo train/finetune/simulation, `has_checkpoint`, >3 h, `expires_at`); funding cutoff (`available_micros`); precondiciones de publicación privada; inspección segura de artefactos (listar y leer `report.json` acotado sin extraer) .

- **S4** — issue §Propuesta 2, verbatim:

  > 2. **Tools `nan_gpu_*`** (`exposure: "deferred"`, namespace `nan_gpu`, **una tool por paso**): `nan_gpu_status`, `nan_gpu_check` (model/job kind), `nan_gpu_check_image`, `nan_gpu_check_tensor`, `nan_gpu_prepare_python`, `nan_gpu_quote`, `nan_gpu_launch`, `nan_gpu_jobs`, `nan_gpu_show`, `nan_gpu_stop`, `nan_gpu_download`, `nan_gpu_publish`. `outputSchema` donde el resultado se consuma desde codemode. Anotaciones: `readOnlyHint` en status/check/quote/show, `destructiveHint` en launch/stop/publish.

- **S5** — issue §Propuesta 3, verbatim:

  > 3. **Aprobación de gasto determinista**: `/nan-gpu approve <quote-id> --max-eur EUR [--accept-unverified] [--accept-restricted]` escribe en el agent dir un registro de aprobación atado a quote id + tope en micros + expiración + consentimientos. `nan_gpu_launch` se niega sin registro válido o si el tope se aumenta o no coincide. El modelo no puede fabricar una aprobación (ni con prompt injection); sin UI, la única vía es el comando.

- **S6** — issue §Propuesta 4, verbatim:

  > 4. **Comando `/nan-gpu`** (humano) para los pasos deterministas (`status`, `quote`, `approve`, `show`, `stop`, `download`) y, si se quiere, `capabilities`; el juicio (elegir workload, explicar la oferta, analizar el report) queda en las tools. No se porta la skill comunitaria como prosa: el routing va en descripciones de tools y el comando; si hiciera falta, una skill fina publicada con `pi.skills` solo diría cuándo usarlas.

- **S7** — issue §Propuesta 5, verbatim:

  > 5. **Gates**:
  >    - `/nan-mcp` puede desconectar las tools GPU (toggle persistido en `nan-provider.json`, con env override, igual que media tools; aplicar en siguiente carga/`/reload`).
  >    - `/nan-settings` puede **bloquear las llamadas al comando `nan gpu`** (vía hook `tool_call` sobre `bash`/shell que rechaza invocaciones a `nan gpu` mientras esté bloqueado, para que no se salte el gate de tools). `src/nan-state.ts` guarda la clave.

- **S8** — issue §Propuesta 6, verbatim:

  > 6. **Tests sin red** (fixtures JSON del contrato del CLI + ejecución inyectada); `bun test` ≤ 5 s y typecheck limpio. READMEs EN/ES sincronizados.

- **S9** — issue §Decisión: forma de las tools, verbatim:

  > Recomendación: namespace `nan_gpu` + **una tool por paso** con `exposure: "deferred"` (la misma forma que `nan_stt`/`nan_embed`/`nan_rerank`). En codemode:
  >
  > - coste de prompt: `deferred` lista solo el namespace en la sección `codemode`; `tool_search`/`api("nan_gpu")` descubren por descripción;
  > - cada paso tiene parámetros distintos (quote vs show vs launch): esquemas pequeños y validación específica;
  > - las anotaciones por tool permiten que los hooks de permiso distingan lectura de gasto, cosa que una tool única con `action` no puede (todo quedaría `destructiveHint`);
  > - escala: añadir un paso = añadir una tool; una tool con enum de acciones obligaría a un union grande y a romper el esquema al crecer;
  > - en codemode se llama `tools.nan_gpu_quote(...)`; los pasos de solo lectura se pueden encadenar o paralelizar en un script; los que gastan quedan secuenciales tras la aprobación humana.
  >
  > Una tool única con `action` solo compensa en familias CRUD homogéneas, que no es este caso.

- **S10** — issue §Superficie REST adicional verificada (docs + OpenAPI, 2026-12-19), verbatim:

  > `https://nan.builders/es/docs/dedicated-gpu#con-tu-clave-personal-de-nan` y `https://nan.builders/openapi.json` documentan dos rutas de acceso a endpoints dedicados que el skill comunitario no separa bien, y que cambian el diseño de las tools:
  >
  > - **`GET /dedicated/v1/models`** lista SOLO tus endpoints activos (incluidos en cola y arrancando; cada entrada con `id` estable `dedicated/<endpoint_uuid>` y `base_model`). Acepta **clave dedicada** o, con suscripción activa, **la clave personal `sk-...` que este paquete ya resuelve** (workspace keys y platform tokens NO son válidos). Los endpoints dedicados quedan fuera de `GET /v1/models`. Una clave legacy lista solo su modelo original.
  > - **Chat con el endpoint**: con clave personal, `POST /v1/chat/completions` (URL habitual) con `model: "dedicated/<uuid>"`, cargando el **saldo de GPU**; con clave dedicada, `POST /dedicated/v1/chat/completions`. La ruta dedicada NO soporta tools, JSON schemas custom, controles de reasoning ni URLs remotas; la entrada de imagen requiere deployment con visión.
  > - **Tabla de errores determinista** (chat dedicado): `400 ambiguous_model` (varios endpoints del mismo repo → enviar el `id` completo), `404 model_not_found`, `409 endpoint_paused` / `endpoint_stopping`, `410 endpoint_stopped` / `endpoint_failed`, `413` request demasiado grande, `429`, `502`, `503` (loading; respetar `Retry-After`). El `id` se conserva tras una pausa.
  > - **Claves dedicadas**: hasta 10 activas por cuenta; cada una sirve para TODOS los endpoints actuales y futuros, solo funciona en `/dedicated/v1` y no da acceso al catálogo compartido; una clave por aplicación para revocar por separado.
  >
  > Implicaciones para el diseño de #120:
  >
  > 1. `nan_gpu_status` puede listar endpoints por REST con la clave personal **sin el CLI `nan`** (el paquete ya resuelve la clave); el CLI sigue siendo obligatorio para jobs (launch/show/stop/download/publish no tienen equivalente REST en el OpenAPI).
  > 2. La tabla de errores de chat dedicado entra en `src/gpu/policy.ts` como clasificador determinista (mismo patrón que `src/context-overflow-classifier.ts`): `503`+`Retry-After` → espera y reintento único; `409 endpoint_paused` → instrucción de reanudar (no reintento automático); `410` → terminal.
  > 3. Queda registrado para trabajo futuro (FUERA de esta issue): exponer endpoints dedicados como modelos de chat de pi exigiría un modo dedicado en el sanitizer (drop de tools/reasoning/schema) — la ruta dedicada los rechaza.

- **S11** — issue §Extensión propuesta: sección GPU en `/nan-usage` (verificado 2026-12-19), verbatim:

  > 1. Sección GPU añadida a `fetchUsageReport`: una segunda lectura REST (`GET /dedicated/v1/models`) con la misma clave y timeout; si 200 y no vacía, imprime los endpoints; si 401/403 o vacía, nada.
  > 2. Opcional (no bloqueante): si el binario `nan` está presente, ampliar con `nan gpu status --json` para mostrar `available_micros` y jobs activos, con timeout y degradación silenciosa si falla. Nunca requerido: `/nan-usage` debe seguir funcionando sin CLI.

- **S12** — issue §Criterios de aceptación, verbatim:

  > - C1 Ninguna tool ni comando lanza un job/endpoint sin registro de aprobación válido y no expirado; `--max-eur` jamás supera el aprobado; los flags de consentimiento salen de la matriz de la quote.
  > - C2 Micros enteros, formato y parseo de `--max-eur` ≤6 decimales; nunca redondeo; techo = `max_cost_micros`.
  > - C3 Outcomes inciertos verifican estado antes de reintentar; `launch_outcome_unknown` nunca reintenta a ciegas; release se verifica con `status` + `billing_ended_at`.
  > - C4 `nan` ausente, <0.2.14 o `capabilities` sin el kind pedido → parada ruidosa sin subir datos ni cotizar; Python arbitrario/imagen custom siempre STOP.
  > - C5 Resume solo train/finetune/simulation con checkpoint >3 h; publicación solo repos privados y con `--wait` comprobado si se usa.
  > - C6 `/nan-mcp` desconecta las tools GPU; `/nan-settings` bloquea las llamadas `nan gpu` por shell; ambos persistidos con la precedencia documentada.
  > - C7 Tools `deferred` con namespace `nan_gpu`, anotaciones correctas y `outputSchema`; `bun test` ≤5 s, typecheck limpio, network-guard intacto; READMEs EN/ES sincronizados.

- **S13** — issue source and dependency, verbatim:

  > Fuente de la política: helmcode/community-skills @ `e9ab510`, `skills/nan-gpu/SKILL.md`.
  > Depende de: `/nan-settings` (introducido en #119).

## Risk tier

Computed with the resolved CLI over the planned set:
`@gtrabanco/agentic-workflow@5.1.0-canary.20261220.1 ceremony tier classify --paths ...`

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

- **P1** — freeze ledgers and write the offline RED corpus
  `test/issue-120-nan-gpu.test.ts` (policy, CLI, tools, approval, gate,
  shell-guard, command, usage, docs groups) before implementation; add the
  test-decision row. (validator: suite fails on base because the new modules
  are absent)
- **P2** — implement `src/gpu/policy.ts`, `src/gpu/cli.ts`,
  `src/gpu/approvals.ts` and `src/gpu/dedicated.ts` with the deterministic
  policy, wrapper, cache/approval storage and REST client. (validator:
  policy/cli/approval/dedicated groups exit 0)
- **P3** — implement `src/gpu/operations.ts`, `src/gpu/tools.ts`,
  `src/gpu/command.ts`, `src/gpu/gate.ts`, `src/gpu/shell-guard.ts`,
  extend `src/nan-state.ts`, `src/commands.ts`, `src/index.ts` and
  `src/usage.ts`; update affected exact-list/usage tests and decisions.
  (validator: new suite + affected existing suites exit 0)
- **P4** — update README.md/README.es.md mirrors, AGENTS.md, one PATCH
  changeset fragment citing #120, decisions/evidence/obligations and session
  log; verify parity/no AI stamp/no version bump. (validator: parity and doc
  checks exit 0)
- **P5** — run full foreground gates (`bun test`, `bun run typecheck`),
  README parity, differential check on untouched output surfaces, remove
  scratch, complete evidence/obligations, commit and open the PR. (validator:
  `bun test` exits 0; `bun run typecheck` exits 0)

## Evidence

| date       | work                                                                          | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | checks                     |
| :--------- | :---------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------- |
| 2026-12-21 | P0 — state + ledgers                                                          | baseline `bun test` 1225 pass / 0 fail / 7962 expect / 82 files in 4.25 s; `bun run typecheck` exit 0 (136 files); risk tier computed `high`; ledgers frozen before code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ok                         |
| 2026-12-21 | O1 — RED corpus first                                                         | `bun test test/issue-120-nan-gpu.test.ts` on unmodified base `02bcdb2` → `Cannot find module '../src/gpu/cli.ts'` (0 pass / 1 fail / 1 error); on the change the suite is **37 pass / 0 fail / 409 expect**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ok                         |
| 2026-12-21 | O2–O12 — policy, CLI, approvals, dedicated REST, tools, command, gates, usage | `bun test test/issue-120-nan-gpu.test.ts test/compat.test.ts test/issue-85-native-media-tools.test.ts test/issue-107-raw-media-api.test.ts test/nan-usage-command.test.ts test/env-base-url.test.ts test/issue-72-readme-heading-parity.test.ts test/issue-70-repo-skills.test.ts test/repo-layout.test.ts test/issue-94-typebox-declaration.test.ts` → **146 pass / 0 fail / 906 expect / 10 files**; covers micros/consent/approval/launch refusal, capability+custom STOP, error/resume/funding/publish/artifact policy, CLI gates/stdout-stderr/exit-code/JSON, quote cache + approval record, 12 deferred tools namespace/annotations/outputSchema, /nan-mcp GPU gate, /nan-settings nanGpuShell hook, /nan-gpu command, usage dedicated GET + optional silent CLI enrichment | ok                         |
| 2026-12-21 | O13, O14 — docs, changeset and docs parity                                    | README EN/ES parity `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exit 0; both READMEs + AGENTS document /nan-gpu, nan_gpu_*, /nan-mcp gpu, nanGpuShell, NAN_GPU_TOOLS, approval, /dedicated/v1/models; `.changesets/2026-12-21-feature-f3a87fed.md` cites `issue: 120` type `feature`; `git diff 02bcdb2 -- package.json` empty (version 1.10.8 untouched); `rg -n "Author: Pi                                                                                                                                                                                                                                                                                                                                                                            | Generated by AI            | Co-authored-by" src test scripts .changesets`no match; new src/gpu + test file formatted with`bun fmt --no-script` (existing touched files follow the #123 no-baseline-rewrite precedent) | ok  |
| 2026-12-21 | O16 — differential against base                                               | `git archive 02bcdb2` scratch vs change over fixed date: `buildUsageMessage(report, date)` (backward-compatible Date overload), `parseUsageArgs`, `formatUsageError` and `nanMediaTools` definitions → **DIFF_CLEAN** (0 differences); scratch removed; `network-guard` stayed intact in the full suite                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ok                         |
| 2026-12-21 | O17 — deterministic gates                                                     | foreground `bun test` → **1262 pass / 0 fail / 8423 expect / 83 files** in **3.68 s** (real 3.711 s); `bun run typecheck` → exit 0 (146 files, no type errors)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ok                         |
| 2026-12-21 | P5 — commit, push and PR                                                      | committed slices on `feat/120-nan-gpu` (`666c8ec` ledgers/RED, `f78db87` policy/CLI/approvals/dedicated, `59247e0` tools/command/gates/usage + tests, `f98780a` docs/unit); pushed with pre-push gates green; opened **https://github.com/gtrabanco/pi-nan-provider/pull/125** with `Closes #120` and the English AI sign-off; PR body verified agent-composed                                                                                                                                                                                                                                                                                                                                                                                                                     | ok                         |
| 2026-12-21 | R1 — missed-feature audit (`--from-issue 120`)                                | issue body re-read from the forge via `gh issue view 120`; community skill re-fetched and read in full; every S2–S12 requirement matched against `src/gpu/*`, tools registry, gates and usage; `bun test` → 1262 pass / 0 fail / 3.65 s; `bun run typecheck` → exit 0 (146 files); README parity diff clean; PR #125 confirmed OPEN; 0 material findings, 2 report-notes (see Review section)                                                                                                                                                                                                                                                                                                                                                                                      | ok                         |
| 2026-12-21 | R2 — close-out ladder                                                         | `runner memory probe` → **degraded** (session-ambiguity finding; recorded, non-blocking); `runner review-receipt verify --pr 125` → exit 3 `missing-review-receipt` (no REVIEW-PASS marker yet — closing block routes to `/review-change`, `/audit-pr` not printed); `runner unit-route --triage` unavailable in this clone (substrate absent — the UNIT ROUTE/TRIAGE ERROR was recorded, degradation consistent with the SPEC's known issues); `runner gate-receipt run` → verdict `degraded` (no handshake gate: `scripts/local-gate.mjs` does not exist here — absence recorded, not fabricated)                                                                                                                                                                                | ok (degradations recorded) |
| 2026-12-21 | R3 — EXTERNAL VERIFY receipt committed                                        | owner receipt `docs/fix/issue-120-nan-gpu/external-verify.md` found untracked in the worktree: **VERIFIED, 0 blockers, 2 non-blocking advisories** (approval-cap binding direction; shell-guard grammar coverage) — consistent with this session's independent 0-material-findings audit; receipt now committed with this SPEC update                                                                                                                                                                                                                                                                                                                                                                                                                                              | ok                         |

## Progress log

2026-12-21 — intent resolved `proceed`; issue #120 fetched; baseline gates and risk tier recorded; ledgers cut before code.
2026-12-21 — P1: RED corpus `test/issue-120-nan-gpu.test.ts` authored and proven failing on base `02bcdb2` (missing `src/gpu/cli.ts`); test-decision row added.
2026-12-21 — P2: implemented `src/gpu/policy.ts` (micros, consent matrix, quote/approval, capabilities, errors, dedicated chat classifier, resume, funding, publication, safe tar inspection), `src/gpu/cli.ts` (injectable nan wrapper, version/capabilities gates, exit-code-first JSON, mutation uncertainty), `src/gpu/approvals.ts` (atomic quote cache + approval records) and `src/gpu/dedicated.ts` (GET /dedicated/v1/models).
2026-12-21 — P3: implemented operations/tools/command/gate/shell-guard glue, extended nan-state/commands/index/usage, registered the 12 deferred GPU tools, /nan-gpu command, shell hook and optional usage CLI enrichment; updated exact-list/usage suites with decision rows.
2026-12-21 — P4: README EN/ES mirrors (heading parity), AGENTS #120 facts, one feature changeset citing #120, decisions/evidence written; no package version bump.
2026-12-21 — P5: full gates green (1262/0/8423 in 3.68 s; typecheck 146 files clean), base-vs-change differential DIFF_CLEAN, scratch removed; committed, pushed and opened PR #125 with the AI sign-off; session log appended; awaiting owner external verification.
2026-12-21 — missed-feature audit: issue #120 body and the full community skill re-read; every verbatim requirement verified against the shipped code; 0 material findings, 2 report-notes recorded in the new Review section; evidence re-run green (1262/0/8423 in 3.65 s, typecheck clean, parity clean); close-out ladder run (memory probe degraded-but-recorded, review receipt absent → hand-off to /review-change).

2026-12-21 — closeout leg R2 (relay gpu-feature-close): duplicate changeset fragment
(`2026-12-21-feature-05b553e5.md`, #120 content cited as `issue: 121`) removed so each
issue carries exactly one fragment (the suite pins one `issue: 120` fragment); the
duplicated `NAN_GPU_KEY` row in the README.es.md env table (dropped twice by `3a90700`)
removed. Gates re-run at the repair: `bun test` 1277 pass / 0 fail in 3.77 s;
`bun run typecheck` clean (147 files); README EN/ES parity clean.

## Next

Owner external verification of PR #125: **done** — `external-verify.md` verdict VERIFIED (0 blockers, 2 non-blocking advisories recorded in the receipt; folding them is new scoped work, never a silent edit inside this unit). Remaining: `/review-change` to post the SHA-bound review receipt for PR #125 (the terminal `/audit-pr` gate requires it).

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/120
- Policy source: `helmcode/community-skills @ e9ab510`, `skills/nan-gpu/SKILL.md`
- Related units: `docs/fix/issue-119-nan-feedback-flow/SPEC.md`,
  `docs/fix/123-admission-layer/SPEC.md`

## Branch

`feat/120-nan-gpu`

## Depends on

`/nan-settings` (introduced in #119, present on baseline).

## Regression scope

- Existing `/nan-usage` fetch/render behavior (second dedicated fetch is
  additive; 401/403/empty emits no section).
- Existing media tools, `/nan-mcp` media toggle and `/nan-settings`
  feedbackModel/admission settings.
- Extension exact registration expectations updated only for the new GPU
  tools/commands and the new gate/persisted keys.

## Progress log (advisory fold)

2026-12-21 — owner instruction "fix the advisories": both receipt advisories folded. Advisory 1 (`src/gpu/policy.ts#buildGpuApprovalRecord`): the approval cap is bounded exactly at the quote's `max_cost_micros` — the `max_above_quote` refusal joins `max_below_quote`, equality is the only accepted value; approval-side pins updated with the decision row in `test/decisions.md`. Advisory 2 (`src/gpu/shell-guard.ts#segmentInvokesNanGpu`): the detector also catches backtick command substitution, `{ …; }` groups, `!` negation and `timeout`/`watch` wrappers; allowed set unchanged. Gates after the fold: `bun test` 1275 pass / 0 fail (the #120 suite 37 pass / 0 fail / 425 expect); `bun run typecheck` clean (147 files); README parity clean. Note: a concurrent session in this workspace repeatedly reverted the in-progress fold while it worked its own unit; the fold was re-applied and committed (`e1602eb`, `9bc8fce`) so the reverts can no longer erase it silently.
