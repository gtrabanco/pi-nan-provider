# Pre-spec — complete #136 engine adoption: import sweep to pi-provider-core

Date: 2026-12-29 · Source: issue #138 (owner, 2026-12-28)

## Checklist

- [x] The request names a concrete technical direction: finish the `## Retirements` table of #136's SPEC that PR #137 left executed only on the factory/usage/CI row — delete the local duplicate engine rows and consume the `pi-provider-core@1.12.1` seams the tarball already exports (`composeDefenseChain({ sinkMode: "own-sink" })`, `createServedSetComposer(overlayMap, deps?)`, `resolveCatalog`/`baselineModels`/`buildOverlayMap`/`buildDebugReport`, adaptadores `pi-provider-core/pi`).
- [x] The request carries its own measured data (verified against `main` this session): ~1.135 dead lines with 0 importers (`src/pi-ai-loader.ts` 465, `src/openai-compat-sanitizer.ts` 670), 15+ byte-identical-to-core rows (admission 839, http-attempts 609, reasoning-only-stream-guard 572, fetch-models engine 1294, images engine 523, debug-report 1658…), src total ~12.886 → target ~3.500–4.000 vendor-only.
- [x] The request states the per-row criterion (5 grupos: muertos / sinks+env / composer / motores / slot mid-convo guard), the survivors list (media tools #85/#107, GPU #120, feedback #119, `NAN_MODEL_FACTS` #47, catálogo), the validators (test-first existence/import assertions, one per row), upstream reports (3 hallazgos del leg 2 de #136 → pi-provider-core) and done criteria (line counts, gate verde, README EN/ES paridad + changeset, SPEC retirement table done⇄deletion bidirectional).
- [x] Prior owner decisions on record: #136's SPEC retirement table + R1 report-note ("deleting them is a candidate follow-up sweep"), owner quote 2026-12-28 («la idea es no escribir el núcleo del provider sino solamente mantener el catálogo de nan»), the scoping decision of 2026-12-24 (vendor data vs core engine), the shared-factory rule in repo AGENTS.md.
- [x] Delivery route fixed by the owner: this invocation — `unit-lane --from-issue 138`, fresh unit folder `docs/features/138-pi-provider-core-import-sweep/` (re-plan, not re-execution of #136's SPEC).

## Questions

questions: none — the issue is explicit on scope, seams, survivors, validators, done criteria and sequencing (merge #137 → this issue → new unit-lane). The one in-issue choice (mid-convo guard row: report the `lazyStream`/`result()` bug upstream and keep the vendor wrap vs fix core-first) is framed by the issue itself as a decision to take with evidence in the lane (`decisions.md`), and the composer row (dissolve `served-set.ts` vs keep the single survivor with a written reason) is a measured plan-stage decision on `ServedSetDeps`'s coverage of #65's test cases — both are research-first, owner-visible at the plan review, never silent defaults.

## Triage pointer

`--from-issue 138` — unit folder `docs/features/138-pi-provider-core-import-sweep/`; the issue body is the migration map (5-row criterion table) and the validators section is the test-first lesson of #136.
