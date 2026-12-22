# Issue #112 — `/v1/responses` reasoning items lose `status` before replay

Source: https://github.com/gtrabanco/pi-nan-provider/issues/112 (by socramreysa,
2026-12-15). Baseline: `main` @ `86416d2`, `package.json` 1.10.3, resolved CLI pin
`@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`. This unit works locally on
`main` (`docs/fix/112-responses-reasoning-status/`, aw-local-apply portable
projection — the owner skill's routing targets do not exist in this repository).

## Objective

Strip the `status` field from `type: "reasoning"` items inside the outgoing
`input` array of every `/v1/responses` payload, so a multi-turn pi session can
replay the reasoning items NaN itself emitted without provoking the gateway's
`400 {"message":"Unknown parameter: 'input[N].status'."}` (S3–S6).

## Why

pi-ai's `openai-responses` replays each thinking block's `thinkingSignature`
verbatim as an `input` item; NaN emits reasoning items with
`status: "completed"` but rejects that same field when the client resends the
item (issue #112 isolation table, PE-001). The provider's shared sanitizer
(`wrapApiForStrictSanitization`) currently returns any payload without a
`messages` array unchanged, so responses-shaped payloads bypass it entirely
(PE-003). The `-responses` twins from issue #110 therefore die on the second
turn whenever reasoning history is replayed.

## User outcome

A multi-turn session on `nan/gpt-6.1-sol-responses` (or any `-responses` twin)
with reasoning on resends its reasoning items with their `encrypted_content`,
`id`, `summary` and other fields intact but **without** `status`; the gateway
accepts the replayed item instead of answering 400. Chat-completions payloads
and every non-reasoning responses item keep the exact bytes they had before.

## Acceptance criteria

Frozen at cut. Each row names the check that proves it.

| id  | S#                                | Criterion                                                                                                                                                                                                                                                                                                                   | Check                                                                                                                                                                                           |
| :-- | :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S3, S5, S6                        | A `/v1/responses` payload (`input` array) loses `status` from every `type: "reasoning"` item while keeping `encrypted_content`, `id`, `type`, `summary` and every other field; a reasoning item without `status` is unchanged                                                                                               | `bun test test/issue-112-responses-reasoning-status.test.ts` exits 0 (sanitizer reproducer group)                                                                                               |
| C2  | S4, S5, S6                        | The strip reaches the twins through `wrapApiForStrictSanitization`'s `onPayload` chain; the pre-existing `messages` path is byte-identical, and non-reasoning `input` items (`message`, `function_call`), their `status` fields, `input` ordering and top-level fields (`model`, `store`, `tools`, `stream`) stay untouched | the wrapper group of the new suite exits 0; `bun test test/openai-compat-sanitizer.test.ts test/issue-110-gpt-tools-responses.test.ts test/issue-101-tool-endpoints-precedence.test.ts` exits 0 |
| C3  | S1 (probe budget), PE-001, PE-008 | No live probe is run: the reproduction is the issue's own isolation table and the fix is proven offline by the new suite (0 credits spent, ≤ the 0.1-credit preference); the decision is recorded                                                                                                                           | `rg -n "0 credits                                                                                                                                                                               | no live probe" docs/fix/112-responses-reasoning-status/SPEC.md` matches |
| C4  | S1, S9 (repo AGENTS.md)           | Docs ship in the same change: both READMEs describe the `/v1/responses` reasoning-item sanitization with heading parity, `CHANGELOG.md` carries `1.10.4`, `package.json` is `1.10.4` with matching README badges, and `AGENTS.md` records the durable fact                                                                  | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "1\\.10\\.4" package.json CHANGELOG.md` matches 2 files; `rg -n "issue #112" AGENTS.md` prints 1          |
| C5  | S1, repo AGENTS.md                | The full deterministic gate is green and the base-vs-change differential shows only the requested payload change: `status` removed from reasoning `input` items, nothing else                                                                                                                                               | `bun test` exits 0 (0 fail); `bun run typecheck` exits 0; differential receipt recorded in `## Evidence`                                                                                        |

## Impact

- `src/openai-compat-sanitizer.ts` — responses-shaped payload branch on
  `input` items of `type: "reasoning"`; chat path untouched.
- `src/provider-factory.ts` — comment updated: the shared sanitizer is no longer
  a structural no-op on responses payloads (no behavior change in the wrapper).
- `test/issue-112-responses-reasoning-status.test.ts` (new), `test/decisions.md`
  (new-corpus justification row).
- `README.md` / `README.es.md` (mirrored sanitizer row + Responses note + badge),
  `CHANGELOG.md` (1.10.4), `package.json` (1.10.4), `AGENTS.md` (#112 fact),
  `docs/LOGS.md` (session entry), `docs/fix/112-responses-reasoning-status/`
  (this unit, `decisions.md`).

## Non-goals

- **Stripping `status` from `message` / `function_call` / other item types** —
  the issue measured that NaN accepts their `status` today and only offered the
  broader strip as innocuous (S5, S6); the narrow scope keeps accepted items
  byte-identical (D-112-01).
- **Changing chat-completions sanitization** — no field or rule of the `messages`
  path moves (#52/#89/#101/#110 contracts stay byte-identical).
- **Probing the live gateway** — the issue already measured the field matrix
  (S3, S5); the user's probe budget is an allowance, not a requirement, and
  0 credits is preferred over 0.1 (S1, PE-008).
- **Fixing the unmeasured `/v1/responses` surface** named in issue #110
  (mid-convo system, stream-cut marker, usage, cache, error shapes) — out of
  scope; this unit only removes the replayed `status` field.

## Future cost

One extra early branch in the sanitizer with no new transport or config surface.
If NaN later starts rejecting `status` on other response item types, the same
helper can widen its type predicate (one line) without touching the chat path.

## Applicable tests

- `test/issue-112-responses-reasoning-status.test.ts` — the new corpus.
- `test/openai-compat-sanitizer.test.ts` — chat path regression surface.
- `test/issue-110-gpt-tools-responses.test.ts` — twins dispatch and the
  responses-shaped wrapper test (the existing payload has no reasoning `status`,
  so its deep-equal assertion must still hold).
- `test/issue-101-tool-endpoints-precedence.test.ts` — shared tool policy
  contract.

## Known pre-existing issues

- The repo-local `unit-doc` writer refuses this clone (it resolves
  `docs/features/<slug>` or a `docs/fix/_TEMPLATE/SPEC.md` that does not exist
  in this clone), so the unit doc and ledgers are written in the established
  repository shape (`docs/fix/110-gpt-responses-tools/` precedent).
- `.agentic-workflow/journal/` does not exist (its absence is the opt-in and the
  writer refuses to create it), so the session entry lives in `docs/LOGS.md`
  directly; `docs/ROADMAP.md` does not exist either, so there is no roadmap row
  to route through `ceremony roadmap`.
- The `/v1/responses` route's mid-conversation system handling, stream-cut
  marker, usage reporting, cache fields and error shapes remain unmeasured
  (issue #110 PE-007); issue #112 measured only the reasoning-item `status`
  replay matrix quoted in S5.

## Verbatim request (frozen)

- **S1** — owner instruction: `Apply to this repository: issue https://github.com/gtrabanco/pi-nan-provider/issues/112 Si necesitas lanzar una sonda, puedes siempre que no gastes más de 100 créditos en total, si gastas 0.1 créditos mejor que 100`
- **S2** — issue title: `responses: NaN emite los ítems reasoning con status y rechaza ese campo al reenviarlos (400 Unknown parameter: 'input[N].status')`
- **S3** — issue §Resumen: `NaN **emite** los ítems \`reasoning\` de \`/v1/responses\` con \`status: "completed"\`, y después **rechaza** ese mismo campo cuando el cliente reenvía el ítem dentro de \`input\` en el turno siguiente:`; the quoted error is `400 {"message":"Unknown parameter: 'input[N].status'.","type":"invalid_request_error","param":null,"code":"400"}`; and: `Pi guarda el ítem \`reasoning\` tal cual (en \`thinkingSignature\`) y lo reenvía, así que cualquier sesión multi-turno con razonamiento activo muere en cuanto hay que reenviar un reasoning item. Lo vi en una sesión real de pi con el provider local \`nan-responses\` (\`api: openai-responses\`, workaround del issue [#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)) con \`gpt-6.1-sol\` y 223k de contexto: \`Error: nan-responses API error (400): {"message":"Unknown parameter: 'input[370].status'. trace_id: ***"}\`.`
- **S4** — issue §Resumen: `Aplica a los gemelos \`-responses\` del PR [#111](https://github.com/gtrabanco/pi-nan-provider/pull/111): el sanitizador de \`wrapApiForStrictSanitization\` es un no-op estructural sin \`messages\` (payload de responses), así que el \`input\` sale tal cual.`
- **S5** — issue §Aislamiento con curl (2026-12-15): `Obtengo un ítem \`reasoning\` real desde el stream de \`gpt-6.1-sol\`:`and the replay table:`completo (\`status\` + \`encrypted_content\`)`→`**400** \`Unknown parameter: 'input[0].status'.\``; `sin \`status\` (con \`encrypted_content\`)`→`**200**`; `sin \`encrypted_content\` (con \`status\`)`→`**400** mismo error de \`status\``; `sin \`status\` ni \`encrypted_content\``→`**200**`. Also: `Y en otros tipos de ítem el \`status\` sí se acepta:`with table`message`(assistant) →`200`, `function_call`→`200`, `reasoning`→`400`; and: `O sea: el único campo que molesta es \`status\`, y sólo en los ítems \`reasoning\`.`
- **S6** — issue §Fix propuesto: `En el transporte \`/v1/responses\` (el sanitizador que corre en \`onPayload\` para los gemelos \`-responses\`), borrar \`status\` de los ítems con \`type: "reasoning"\` dentro de \`input\`:`and`(borrarlo de cualquier ítem de \`input\` también es inocuo: hoy \`message\` y \`function_call\` lo aceptan, y el gateway no lo necesita). De paso deja funcionando el workaround local del comentario #issuecomment-7746331303, que hoy depende de un proxy si se quiere multi-turno.`
- **S7** — issue §Relación con #110 / #111: `Es el mismo camino de \`/v1/responses\` que agregó [#111](https://github.com/gtrabanco/pi-nan-provider/pull/111) y que a mí me tocó armar local en \`models.json\` mientras esperaba. [#111](https://github.com/gtrabanco/pi-nan-provider/pull/111) quedó mergeado sin este sanitizado; lo encontré usando ese provider local y después al probar los gemelos.`
- **S8** — issue activity comment by gtrabanco: `Pero con 1.10.3?` (baseline confirmation target).
- **S9** — assumption from repository rules (AGENTS.md, not a user sentence): code changes bump `package.json` PATCH version in the same change, add a `CHANGELOG.md` entry, keep `README.md` and `README.es.md` mirrored with matching badges, and record durable facts in `AGENTS.md`.

## Risk tier

Computed, never chosen (owner: `skills/execute-phase/references/risk-tiers.md`),
produced by the resolved pin `@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`:

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "4 path(s) carry executable content: package.json, src/openai-compat-sanitizer.ts, src/provider-factory.ts, …",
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
			"src/openai-compat-sanitizer.ts",
			"src/provider-factory.ts",
			"test/issue-112-responses-reasoning-status.test.ts",
			"test/decisions.md",
			"README.md",
			"README.es.md",
			"CHANGELOG.md",
			"package.json",
			"AGENTS.md",
			"docs/LOGS.md",
			"docs/fix/112-responses-reasoning-status/SPEC.md",
			"docs/fix/112-responses-reasoning-status/decisions.md"
		],
		"escalating": [
			"package.json",
			"src/openai-compat-sanitizer.ts",
			"src/provider-factory.ts",
			"test/issue-112-responses-reasoning-status.test.ts"
		],
		"inert": [
			"AGENTS.md",
			"CHANGELOG.md",
			"README.es.md",
			"README.md",
			"docs/LOGS.md",
			"docs/fix/112-responses-reasoning-status/SPEC.md",
			"docs/fix/112-responses-reasoning-status/decisions.md",
			"test/decisions.md"
		]
	}
}
```

## Tasks

- **P1** — path-protection record + RED corpus: `test/issue-112-responses-reasoning-status.test.ts`
  (direct sanitizer reproducer from the issue table, non-target preservation,
  wrapper onPayload path), `test/decisions.md` row, unit `decisions.md`
  (validator: new suite RED on the pre-fix tree while the pinned pre-existing
  suites stay green).
- **P2** — S3–S6 implementation: responses-shaped branch in
  `src/openai-compat-sanitizer.ts` stripping `status` from `input` items with
  `type: "reasoning"`; comment sync in `src/provider-factory.ts`
  (validator: new suite green; pre-existing sanitizer/#110/#101 suites green).
- **P3** — docs + release: README.md / README.es.md, `CHANGELOG.md` 1.10.4,
  `package.json` 1.10.4, badges, `AGENTS.md` #112 fact (validator: C4 checks).
- **P4** — full gates + differential + session log (validator: C5 checks and
  `docs/LOGS.md` entry).

## Evidence

| date       | work                                    | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | checks |
| :--------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- |
| 2026-12-15 | P1 — RED corpus + ledgers               | `test/issue-112-responses-reasoning-status.test.ts` written before the src change: **3 pass / 3 fail** on the pre-fix tree (`sanitizer removes status…`, `strips every reasoning item…`, `wrapped responses api strips status…` all fail on `Expected: false / Received: true` for `status` present); the non-target/odd-payload/chat cases pass by construction. Pre-existing suites `test/openai-compat-sanitizer.test.ts`, `test/issue-110-gpt-tools-responses.test.ts`, `test/issue-101-tool-endpoints-precedence.test.ts`: **62 pass / 0 fail**. Path-protection records in `decisions.md`; `test/decisions.md` row added. Ledgers validated: `bunx @gtrabanco/agentic-workflow@5.1.0-canary.20261215.1 unit-doc 112-responses-reasoning-status validate` → `{"ok": true, "violations": []}`. Commit `1e1b3de` | ok     |
| 2026-12-15 | P2 — implementation                     | `src/openai-compat-sanitizer.ts` gains the responses branch (`sanitizeResponsesPayload` + `sanitizeResponsesInputItem`): non-`messages` payloads with an `input` array strip `status` from `type: "reasoning"` items only, copy-on-change; `src/provider-factory.ts` comment synced. New + shared suites: **68 pass / 0 fail / 409 expect**; `bun run typecheck` exit 0. Commit `d4434df`                                                                                                                                                                                                                                                                                                                                                                                                                           | ok     |
| 2026-12-15 | P3 — docs + release                     | README.md / README.es.md mirror the sanitizer row + Responses note and move badges to 1.10.4; `CHANGELOG.md` carries `## [1.10.4] - 2026-12-15`; `package.json` 1.10.4; AGENTS.md records the #112 fact. `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exit 0; `rg -c "1\.10\.4" package.json CHANGELOG.md README.md README.es.md` = 1 each; `rg -n "issue #112" AGENTS.md` = 1 line; no live probe (0 credits, PE-008/D-112-04)                                                                                                                                                                                                                                                                                                                                                            | ok     |
| 2026-12-15 | P4 — gates + differential + session log | `bun test` (foreground, full suite) → **1105 pass / 0 fail / 7289 expect / 76 files** in 4.23 s; `bun run typecheck` → exit 0. Differential against a `git archive HEAD` copy of base `86416d2` in `mktemp -d`: **17 curated + 500 seeded-fuzz payloads** — chat and non-target payloads byte-identical, every responses diff exactly `status` removed from `type: "reasoning"` input items, no-target payloads unchanged by identity (no mutation of caller payloads). Scratch removed; `docs/LOGS.md` session entry added                                                                                                                                                                                                                                                                                         | ok     |

## Progress log

2026-12-15 — issue #112 fetched; baseline `main` @ `86416d2`, package 1.10.3,
gates green (`bun test` 1099 pass / 0 fail / 4.06 s; `bun run typecheck` exit 0);
unit cut with planning ledgers frozen before any code change. P1 RED corpus
(3 fail / 3 pass; commit `1e1b3de`), P2 responses reasoning `status` strip
(commit `d4434df`), P3 docs + 1.10.4, P4 full gates + differential + session log.
All obligations verified; no live probe (0 credits). Handoff to owner as
external verifier.

## Next

Owner external verification of the diff: three work-unit commits on `main`
(`1e1b3de` corpus + ledgers, `d4434df` implementation, the docs/release commit).
Nothing pending inside the unit.

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/112
- Parent transport unit: `docs/fix/110-gpt-responses-tools/`
- Applied workflow: `skills/aw-local-apply/SKILL.md` (train 5.0.1), portable
  projection; resolved CLI pin
  `@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`.

### Planning evidence

| id     | authority-kind            | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | source                                                                                                                                   | freshness                              | affected-decision-or-obligation                        |
| :----- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- | :----------------------------------------------------- |
| PE-001 | measured (reporter)       | NaN emits `/v1/responses` reasoning items with `status: "completed"` and rejects that field when replayed in `input` (`400 Unknown parameter: 'input[0].status'.`); the full item (status + encrypted_content) answers 400, without status (with encrypted_content) answers 200, without encrypted_content (with status) answers 400, without both answers 200; `status: "completed"` is accepted on `message` and `function_call` items (200) and only rejected on `reasoning` (400) | issue #112 §Resumen + §Aislamiento con curl (2026-12-15), quoted verbatim in S3/S5                                                       | fresh (2026-12-15)                     | O1, O2, O3; the narrow reasoning-only strip (D-112-01) |
| PE-002 | documented (code-read)    | pi-ai 1.10.0's `openai-responses` replays a thinking block's `thinkingSignature` verbatim (`JSON.parse(block.thinkingSignature)` then `output.push(reasoningItem)`) and stores the streamed reasoning item verbatim into `thinkingSignature` (`slot.block.thinkingSignature = JSON.stringify(item)`), so an emitted `status` field reaches the next request's `input` unchanged                                                                                                       | installed `node_modules/@earendil-works/pi-ai/dist/api/openai-responses-shared.js:254-256,657-661`                                       | verified 2026-12-15 on the pinned tree | O1, O3; why the sanitizer is the right boundary        |
| PE-003 | documented (code-read)    | `sanitizeOpenAICompatPayload` currently returns any payload without a `messages` array unchanged, so the responses-shaped `input` (no `messages`) exits the `onPayload` sanitizer untouched; `wrapApiForStrictSanitization` wraps both `openai-completions` and `openai-responses` api entries                                                                                                                                                                                        | `src/openai-compat-sanitizer.ts` early return + `src/provider-factory.ts:170-190,484-494`, read 2026-12-15                               | verified 2026-12-15                    | O1, O2, O3; the new branch placement                   |
| PE-004 | documented (repo state)   | Baseline `main` @ `86416d2`, `package.json` 1.10.3, `bun test` 1099 pass / 0 fail / 7257 expect / 75 files (4.06 s), `bun run typecheck` exit 0                                                                                                                                                                                                                                                                                                                                       | run in this session on the unmodified tree                                                                                               | 2026-12-15                             | O4, O5; baseline gates and PATCH target 1.10.4         |
| PE-005 | documented (code-read)    | `test/issue-110-gpt-tools-responses.test.ts` pins a responses-shaped payload through `wrapApiForStrictSanitization` with a user input item and deep-equals it to the original payload; with no reasoning `status` field in that fixture, the new branch must return the same payload (identity/equality preserved)                                                                                                                                                                    | `test/issue-110-gpt-tools-responses.test.ts` "the wrapped responses api still hands its payload to the sanitizer chain", read 2026-12-15 | verified 2026-12-15                    | O2; preserve no-op for payloads with nothing to strip  |
| PE-006 | documented (code-read)    | `sanitizeOpenAICompatPayload` currently mutates no input payload (spread + `messages.map`) and existing chat suites pin field-level outputs; a responses branch must keep the same copy-on-change contract and leave the chat path byte-identical                                                                                                                                                                                                                                     | `src/openai-compat-sanitizer.ts`, `test/openai-compat-sanitizer.test.ts`, read 2026-12-15                                                | verified 2026-12-15                    | O2, O5; differential baseline                          |
| PE-007 | documented (repo history) | The repo's extraction rule: frozen failure reproducers become failing checks before implementation; the issue's isolation table is the reproducer corpus; no live probes are required when the issue already measured the behaviour                                                                                                                                                                                                                                                   | AGENTS.md week-2 rule; `docs/fix/110-gpt-responses-tools/SPEC.md` PE-011                                                                 | checked 2026-12-15                     | O1, O4; P1 ordering and 0-credit decision              |
| PE-008 | owner instruction (S1)    | A live probe is allowed but capped at 100 credits total, with 0.1 credits preferred over 100; the issue's curl isolation table already establishes the field matrix, so this unit spends 0 credits and makes no network call                                                                                                                                                                                                                                                          | owner message S1; issue #112 §Aislamiento                                                                                                | 2026-12-15                             | O4; no-probe decision                                  |

### Obligations

| obligation-id | authority-source                      | affected-use-case-or-invariant                                                                                                                                                                                                                                                                                                                                                        | phase  | task                                                                                                           | implementation-owner        | validator                                                                                                                                                                                             | required-evidence                                 | status   |
| :------------ | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- | :------------------------------------------------------------------------------------------------------------- | :-------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ | :------- |
| O1            | S3, S5, S6                            | Every `input` item with `type: "reasoning"` in a `/v1/responses` payload loses `status` while keeping `encrypted_content`, `id`, `type`, `summary` and every other field; a reasoning item without `status` is unchanged; the payload is not mutated in place                                                                                                                         | P2     | `sanitizeResponsesPayload` branch in `src/openai-compat-sanitizer.ts`                                          | pi-nan-provider maintainers | `bun test test/issue-112-responses-reasoning-status.test.ts` exits 0                                                                                                                                  | test output lines in `## Evidence`                | verified |
| O2            | S4, S5, S6, PE-005, PE-006            | The responses strip runs through `wrapApiForStrictSanitization`'s `onPayload` chain for the `-responses` twins; non-reasoning `input` items (including their accepted `status`), item order, top-level fields (`model`, `store`, `tools`, `stream`), payloads without `input`, and the chat `messages` path stay byte-identical; a responses payload needing no strip keeps its shape | P2     | new branch + no-op preservation in `src/openai-compat-sanitizer.ts`; comment sync in `src/provider-factory.ts` | pi-nan-provider maintainers | `bun test test/issue-112-responses-reasoning-status.test.ts test/openai-compat-sanitizer.test.ts test/issue-110-gpt-tools-responses.test.ts test/issue-101-tool-endpoints-precedence.test.ts` exits 0 | test output lines in `## Evidence`                | verified |
| O3            | S4                                    | The twins' `/v1/responses` path is covered end to end at the payload boundary: a wrapped responses api receives the payload with a reasoning item and the sanitizer removes `status` before the user/next hook sees it                                                                                                                                                                | P2     | wrapper coverage in `test/issue-112-responses-reasoning-status.test.ts`                                        | pi-nan-provider maintainers | `bun test test/issue-112-responses-reasoning-status.test.ts` exits 0                                                                                                                                  | test output lines in `## Evidence`                | verified |
| O4            | S1, PE-007, PE-008                    | No live probe is run (0 credits spent, under the user's 100-credit cap and preferred 0.1); the task budget/provenance decision is recorded and no test hits the network                                                                                                                                                                                                               | P1     | decision record in `docs/fix/112-responses-reasoning-status/decisions.md` + SPEC C3/PE-008                     | pi-nan-provider maintainers | `rg -n "0 credits\|no live probe" docs/fix/112-responses-reasoning-status/SPEC.md docs/fix/112-responses-reasoning-status/decisions.md` matches; `bun test` exits 0 under the network guard           | rg and test output in `## Evidence`               | verified |
| O5            | S1, S9 (repo AGENTS.md)               | Docs and release ship in the same change: both READMEs mention the `/v1/responses` reasoning-item sanitizer with heading parity and matching badges, `CHANGELOG.md` + `package.json` at 1.10.4, `AGENTS.md` records the #112 fact, `test/decisions.md` carries the new-corpus justification row, and `docs/LOGS.md` has the session entry                                             | P3, P4 | README.md / README.es.md / CHANGELOG.md / package.json / AGENTS.md / test/decisions.md / docs/LOGS.md          | pi-nan-provider maintainers | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "1\\.10\\.4" package.json CHANGELOG.md` matches 2 files; `rg -n "issue #112" AGENTS.md` prints 1                | command output in the handoff verification block  | verified |
| O6            | S1, repo AGENTS.md verify-before-done | The full deterministic gate is green and a base-vs-change differential proves the only payload change is the reasoning `status` strip; pre-existing suite results survive                                                                                                                                                                                                             | P4     | full gates + differential in `mktemp -d`                                                                       | pi-nan-provider maintainers | `bun test` exits 0; `bun run typecheck` exits 0                                                                                                                                                       | command outputs in the handoff verification block | verified |
