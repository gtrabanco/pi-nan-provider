# Decisions — 138-pi-provider-core-import-sweep

Recorded per the unit's obligations; the log carries revisions.

path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/repo-layout-sweep.test.ts | P1 | 2026-12-29 | execute-phase | The unit's S3 requires a NEW sweep suite `test/repo-layout-sweep.test.ts` with one existence/import assertion per retirement row r1–r17 (RED-first on main, green row-by-row as P2–P5 land). The file does not exist at main; path protection flags every new test file, and the unit doc's `## Applicable tests` names this exact path as a P1 deliverable.
justification | src/nan-sanitizer.ts | P2 | 2026-12-29 | execute-phase | NEW vendor-layer module the sweep's import re-point forces (D-138-01): the installed `pi-provider-core@1.12.1` cannot replace the retired `src/openai-compat-sanitizer.ts` verbatim because its `dedicated` pass has two proven defects. The unit's non-goals forbid fixing the core, so the NaN vendor layer carries the narrow repair instead of keeping the whole 670-line local file.

## D-138-01 — The core's `dedicated` pass is defective; the vendor layer repairs it (not the core)

**Context.** P2 retired `src/openai-compat-sanitizer.ts` and re-pointed 11 test suites plus 3 bench harnesses to `sanitizeOpenAICompatPayload` from `pi-provider-core@1.12.1`. Running them exposed two defects in the installed core, both reproducible against the tarball:

1. **The dedicated pass is skipped whenever the strict pass changed something.** `sanitizeOpenAICompatPayload` returns from its top-level patch branch (`if (Re(p, r)) return p;`) before reaching the dedicated pass, so a payload carrying `store` / `stream_options` / `max_completion_tokens` / a dropped empty `tools` keeps `reasoning_effort`, remote image URLs and an incompatible `response_format`.
2. **When the pass does run it never drops function tools or `tool_choice`.** The `.d.ts` documents `dropTools` as the dedicated answer, but the pass itself only removes reasoning controls, remote images and `response_format`.

Measured 2026-12-29 against `pi-provider-core@1.12.1` (dist-bun and the `./core` export agree):

| input (`model: "dedicated/<uuid>"`)                                        | core result                                        | retired local result                                  |
| -------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------- |
| `{tools, tool_choice, reasoning_effort, temperature}` + `{dedicated:true}` | tools+tool_choice STAY, `reasoning_effort` dropped | tools+tool_choice dropped, `reasoning_effort` dropped |
| same + `store:true` + `{dedicated:true}`                                   | **nothing** dropped (patch branch returns first)   | tools+tool_choice+`reasoning_effort` dropped          |
| `{tools,…}` + `{dedicated:true, dropTools:true}`                           | tools dropped, `reasoning_effort` STAYS            | all dropped                                           |

**Decision.** Keep the sweep moving without touching the pinned dependency: `src/nan-sanitizer.ts` is the NaN vendor layer's sanitizer seam — it calls the core's `sanitizeOpenAICompatPayload` and, for `dedicated: true` only, re-applies the dedicated deletions the core owes (`reasoning_effort`/`reasoning`, a `response_format` outside `text`/`json_object`, remote image URLs). Shared ids are untouched: the wrapper returns the core's answer verbatim. `wrapNanApiForStrictSanitization` composes the same repair after the core wrapper's `onPayload` for `dedicated/<uuid>` models, and `src/provider-factory.ts` re-exports it as `wrapApiForStrictSanitization` so the factory chain and every consumer keep one entrypoint.

**Why not the alternatives.** Fixing the core is out of scope (`## Non-goals`: no `pi-provider-core` change, the report is a forge write). Restoring the local `src/openai-compat-sanitizer.ts` would put a 670-line duplicate back and fail sweep row r2. Leaving the core's behaviour unfixed would regress the #121 AC3 dedicated-payload contract the local file honoured — a silent behaviour change, which the sweep's scope forbids.

**Upstream.** The two defects join the S4 findings to report to `pi-provider-core` (P4 owes that report: D-row `O6`). The repair deletes itself when the core ships the fix: the wrapper then returns the core answer unchanged and the assertions keep passing.

## D-138-02 — The migrated suites install the NaN core seams they now depend on

The re-pointed suites (`issue-110`, `issue-101`, `issue-8`, `issue-121`) call the core's `modelToolDropOptions`, `wrapApiForStrictSanitization` and `resolvePiAiSpecifier`, which read the active profile and the catalog adapter. Before the sweep those reads were local and needed no install. Each suite now calls `ensureNanCoreInstalled()` (the same idempotent call the pi entrypoint makes) at module load. No assertion changed — only the environment the suite runs in.
