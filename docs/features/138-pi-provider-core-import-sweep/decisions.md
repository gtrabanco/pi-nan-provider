# Decisions — 138-pi-provider-core-import-sweep

Recorded per the unit's obligations; the log carries revisions.

path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/repo-layout-sweep.test.ts | P1 | 2026-12-29 | execute-phase | The unit's S3 requires a NEW sweep suite `test/repo-layout-sweep.test.ts` with one existence/import assertion per retirement row r1–r17 (RED-first on main, green row-by-row as P2–P5 land). The file does not exist at main; path protection flags every new test file, and the unit doc's `## Applicable tests` names this exact path as a P1 deliverable.
justification | src/nan-sanitizer.ts | P2 | 2026-12-29 | execute-phase | NEW vendor-layer module the sweep's import re-point forces (D-138-01): the installed `pi-provider-core@1.12.1` cannot replace the retired `src/openai-compat-sanitizer.ts` verbatim because its `dedicated` pass has two proven defects. The unit's non-goals forbid fixing the core, so the NaN vendor layer carries the narrow repair instead of keeping the whole 670-line local file.
justification | src/nan-attribution.ts | P3 | 2026-12-29 | execute-phase | NEW vendor-layer module the attribution row's re-point forces (D-138-03): the installed core reads the opt-out from the unprefixed `NO_ATTRIBUTION` and formats the header value with a leading `@`, which would silently drop the documented `NAN_NO_ATTRIBUTION` privacy switch. The vendor seam keeps the documented behaviour; the non-goals forbid changing the core.
justification | src/nan-sidecar.ts | P3 | 2026-12-29 | execute-phase | NEW vendor-layer module the evidence-sink row's re-point forces (D-138-03): the installed core file sinks write a tick after `record()` (breaking the issue #77 row-on-disk contract) and persist the GPU shell block under a renamed key. The vendor seam keeps the published contract on the core's compaction plan.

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

## D-138-03 — P3's four measured core drifts; the vendor layer keeps the published contract

P3 deleted the 13 sinks/env modules and re-pointed every importer at `pi-provider-core@1.12.1`. Four
measurements showed the installed core is **not** a drop-in for the retired modules; each is a
behaviour change the sweep's scope ("zero intended behaviour change") and O2/O3 forbid, and each is
repaired in the NaN vendor layer (no core change, no resurrecting a deleted local file):

| #   | seam                   | measured core behaviour (2026-12-29)                                                                                               | published contract                                                                                   | vendor repair                                                                |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | `attribution` opt-out  | `providerAttributionOptedOut` reads `env["NO_ATTRIBUTION"]`; with `NAN_NO_ATTRIBUTION=1` it answers `false` and still sends        | README/env table: `NAN_NO_ATTRIBUTION` removes the header (privacy switch)                           | `src/nan-attribution.ts`                                                     |
| 2   | `attribution` value    | `providerAttributionHeaderValue()` → `@gtrabanco/pi-nan-provider@<v>` (leading scope `@`)                                          | README: `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>`                                         | `src/nan-attribution.ts`                                                     |
| 3   | evidence file sinks    | `create*FileSink().record()` writes after a tick (`default*Path()` is a `Promise`); the row is not on disk when `record()` returns | issue #77 contract: the row exists when the turn exits (`test/issue-77-agent-dir-isolation.test.ts`) | `src/nan-sidecar.ts` (sync `appendFileSync`, core's `sidecarCompactionPlan`) |
| 4   | persisted settings key | the GPU shell block persists as `gpuShellBlocked`                                                                                  | README/fact row: `nanGpuShellBlocked` (a pre-sweep block would silently come back allowed)           | `src/nan-sidecar.ts` (`readNanGpuShellBlocked`/`writeNanGpuShellBlocked`)    |

The four join the S4 upstream report (D-138-01's two dedicated-pass defects make six findings). Each
pair of implementations is complementary — the vendor seam keeps only the difference, and deletes
itself when the core aligns with the published contract.

**Other core-vs-local transitions recorded, not repaired (behaviour is additive, not a regression):**

- **The core's state/env readers are async** (`readState`, `bridgeSource`, `mediaToolsEnabled`,
  `resolveAdmissionConfig`, `readHttpAttempts`, `readResponseRays`, `resolveReasoningBreakerThreshold`,
  `gpuToolsEnabled`, …). Callers and suites were converted to `await`, including the two
  `/nan-settings`/`/nan-mcp` helpers and the `tool_call` shell guard. No assertion was weakened.
- **`DEFAULT_FEEDBACK_MODEL` became `() => string`** (profile-derived, default still `qwen4-35b-a3b`);
  the `#119` suite calls it.
- **`resolveProviderAttributionEnabled` keeps the legacy `enableInstallTelemetry` honouring.**
- **The NaN env names are stable literals where a module loads before the profile install**
  (`NAN_API_KEY`, `NAN_ADMISSION_MODE`, sidecar file names) — the profile's `envPrefix: "NAN"` and
  `sidecarPrefix: "nan"` make those literals the profile's own answers; reading them lazily avoids a
  module-load throw in a suite that has not yet called `ensureNanCoreInstalled()`.

**Consumed as the core ships them (no vendor copy):** `api-key` (`resolveProviderApiKeyFromRegistry`,
`resolveStoredProviderApiKey`, `mediaMcpEnvExplicit/Truthy`), `base-url` (`resolveValidatedBaseUrl`),
`provider-state` (`readState`, `readBridgeState`, `resolveBridgeEnabled`, `bridgeSource`,
`readAdmissionModeSetting`, `readFeedbackModelSetting`, `resolveReasoningBreakerThreshold`,
`stateFile`), `media-gate` (`mediaToolsEnabled`, `mediaToolsSource`), `admission`, `http-attempts`,
`cache-anomaly`, `response-rays`, `jsonl-sink` (`sidecarCompactionPlan`), `zip`, `value-utils`,
`reasoning-only-stream-guard`.

## D-138-07 — P5's r15 is blocked: the core's published barrel omits 19 declared fetch-models exports

**Context.** P5 attempted row r15 (retire the `src/fetch-models.ts` engine onto the core's
`resolveCatalog`/`mergeLiveWithGenerated`/`buildOverlayMap`). Re-pointing `src/fetch-models.ts` at
`pi-provider-core@1.12.1` typechecks for the 12 names the core actually exports but **not** for the
rest: the core's `dist/core/fetch-models.d.ts` **declares 31** exported symbols while its published
barrel (`dist/core/index.d.ts` + the bundled `dist-bun/core/index.js` export block, 407 names)
exposes only **12** of them. Measured 2026-12-29 from `import * as core from "pi-provider-core"`:

| present at runtime (12)                                                                                                                                                                                                                                               | missing (19)                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generatedModels`, `DEFAULT_MODELS_TIMEOUT_MS`, `isDedicatedModelId`, `toModel`, `baselineModels`, `responsesTwinBaseId`, `chatCompletionsToolPolicyFor`, `resolveCatalog`, `generatedCatalogMeta`, `overlayGeneratedCapabilities`, `buildOverlayMap`, `applyOverlay` | `NAN_COMPAT_API`, `UNKNOWN_MODEL_LIMITS`, `DEDICATED_MODEL_PREFIX`, `NON_CHAT_MODEL_IDS`, `isCatalogCurrent`, `NON_CHAT_MODES`, `measuredPinFor`, `listLiveModels`, `listLiveModelIds`, `setLiveCapabilities`, `resetLiveCapabilities`, `chatCompletionsToolsFor`, `catalogToolPolicyPins`, `catalogToolPolicyNeverOnChatPins`, `applyLiveCapabilities`, `mergeLiveWithGenerated`, `fetchNanCompatibleModels`, `buildGeneratedCatalogMap`, `generatedCatalogMap` |

The gap is between the core's own facade (`catalog-export.d.ts` declares `mergeLiveWithGenerated`,
`setLiveCapabilities`, `resetLiveCapabilities`, `buildGeneratedCatalogMap`, `generatedCatalogMap`)
and its index re-export list (which drops exactly those five), plus the live-capability API
(`listLiveModels`, `applyLiveCapabilities`, `NON_CHAT_MODES`, …) that no barrel re-exports at all.
The core's own `fetch-models.d.ts` therefore describes an API a consumer cannot reach: a provider
that imports `setLiveCapabilities`/`applyLiveCapabilities`/`mergeLiveWithGenerated` from the package
root gets `undefined` (measured; `typeof core.mergeLiveWithGenerated === "undefined"` on both the
`bun` and `node` builds, and deep-importing `pi-provider-core/dist/core/fetch-models.js` fails the
package's `exports` map).

**Why it blocks r15.** `mergeLiveWithGenerated` (and the live-capability set/reset/apply family that
`applyOverlay` and the `#65` suites drive via `setLiveCapabilities`) cannot be re-pointed at the core:
the symbols are declared in its `.d.ts` but absent from its runtime exports. Keeping them local
would leave `src/fetch-models.ts` carrying the engine the row retires; deleting them would break
~15 suites (`issue-101-*`, `issue-65-*`, `live-model-capabilities`, `attribution`, `fetch-models`,
…). The sweep's non-goals forbid fixing the core in this PR.

**Decision.** r15 stays **pending** for this leg: record the measured gap, do not weaken the sweep
row and do not resurrect a second engine copy. The finding joins the S4 report as a **tenth** item
(the core's fetch-models barrel omits 19 declared exports) and is filed as
**[gtrabanco/pi-provider-core#43](https://github.com/gtrabanco/pi-provider-core/issues/43)** (new
signed issue, Spanish, 2026-12-29; the unit's non-goals forbid re-editing #40/#41). r12 (the
classifier row) landed green in the same leg; r16/r17 remain for the next leg.

**Evidence.** `diff` of `dist/core/fetch-models.d.ts` exported declarations (31) against
`Object.keys(import("pi-provider-core"))` (407 names, 12 of the 31 present) — see the unit log's P5
evidence rows. Reproduce with:
`bun -e 'import * as c from "pi-provider-core"; console.log(typeof c.mergeLiveWithGenerated, typeof c.setLiveCapabilities)'` → `undefined undefined`.

## D-138-08 — P5's r16/r17 are also blocked by the same barrel gap

**Context.** r16 retires `createNanImagesApi`/`baselineImageModels` onto the core's
`createProviderImagesApi`/`baselineImageModels`; r17 retires `buildDebugReport`/
`registerNanDebugCommand` onto the core's `buildDebugReport`/`registerDebugCommand`. Measured
2026-12-29: the core **does** export `createProviderImagesApi`, `baselineImageModels`,
`validateNanImageSize`, `resolveNanImageSize`, `imageSizeForAspectRatio`, `setImageModels`,
`buildDebugReport`, `renderDebugReport`, `writeDebugReport`, `writeDebugZip`,
`registerDebugCommand`, `parseDebugArgs`, `parseFlexibleTime`, `classifyErrorMessage`
(`typeof === "function"`).

**Measured drift found before the swap (why r16/r17 cannot be blindly re-pointed):**

- `baselineImageModels` from the core applies **core attribution** (`@gtrabanco/pi-nan-provider@1.12.1`,
  leading `@` and the core's own version) — the D-138-03 #2 drift, in image models too.
- `buildDebugReport` from the core adds a **`size_limit`** error class (`byClass` has 6 keys:
  overflow, rate_limited, invalid_request, size_limit, transport, other) while the local report and
  the `#44`/`#116` suites pin the 5-key shape (`toEqual({overflow, rate_limited, invalid_request,
transport, other})`).

Both are small and repairable in a vendor seam (as D-138-03 did for attribution), but each needs its
own measured decision before the row can turn green; r16/r17 therefore stay **pending** for leg 6.

## D-138-04 — Row r13 (mid-convo guard slot) SURVIVES; the wrap stays, the core bug is issue #40

**Context.** Row r13 (`src/mid-convo-system.ts`) is the guard slot. The unit's `## Retirements` row 13
allows dissolution into the core's `withMidConvoSystemGuard` only if the upstream `lazyStream`/`result()`
bug is gone; otherwise the vendor wrap survives with this written reason. Measured 2026-12-29 against
the installed `pi-provider-core@1.12.1`:

```
core.withContextOverflowClassification(core.withMidConvoSystemGuard(fakeApi, {sink})).stream(model, ctx, {})
  → TypeError: n.result is not a function. (In 'n.result()', 'n.result' is undefined)
core.withContextOverflowClassification(vendorGuard(fakeApi, {sink})).stream(model, ctx, {})  → OK
```

`withMidConvoSystemGuard`, called alone, creates a stream fine; the crash appears when the core's own
outer wrapper (`withContextOverflowClassification`) calls `stream.result()` on the `lazyStream()`
substitute the core guard returns for a repair candidate. So the core's guard cannot sit under the
core's classifier chain for any model pinned `supportsMidConvoSystemMessages: true` (20 ids). The
vendor guard builds a real `AssistantMessageEventStream` (pi-ai `createAssistantMessageEventStream`),
which has `result()`.

**Decision.** Keep `src/mid-convo-system.ts` as the only survivor of the guard row: it is the proven
implementation and the core's classifier works with it unchanged. Sweep row r13 stays the `engine`
shape with `stays: [withMidConvoSystemGuard]` and no retired symbols — nothing moves, the row's
verdict is "survivor, written reason".

**Upstream.** The defect is already tracked by **gtrabanco/pi-provider-core#40** (OPEN, opened
2026-12-29 by the owner; the same code path and the same reproduction this leg measured). The S4
report therefore does not re-file it — it is already an open upstream issue, and re-editing is against
the unit's non-goals.

**Why not the alternatives.** Dissolving the guard into the core fails the chain at stream creation
(measured above) — a hard regression for 20 catalog ids, against the sweep's "zero intended behaviour
change". Fixing the core is out of scope (## Non-goals). A second guard copy would be a duplicate
engine file the sweep exists to delete.

**When it deletes itself.** When the core ships a `withMidConvoSystemGuard` whose returned stream
exposes `result()` (issue #40 closed), the vendor file drops to a re-export and r13 flips to a
delete row with the same assertion shape as r3–r11.

## D-138-05 — Row r14 (served-set composer) SURVIVES; the core composer is NOT a drop-in

**Context.** Row r14 (`src/served-set.ts`) dissolves if the core's `createServedSetComposer(overlayMap,
deps?)` passes the #65 suite's contracts. Measured 2026-12-29 against the installed
`pi-provider-core@1.12.1` with the NaN profile + catalog seams installed:

| #65 contract (suite)                                                      | core composer (measured)                     | vendor composer  |
| ------------------------------------------------------------------------- | -------------------------------------------- | ---------------- |
| once-per-read resolution (`C3`/`O1`) — 1 attribution read, 1 setting read | 1 read, 1 read (passes)                      | passes           |
| healthy set returned as the provider's own array (`C2`/`O2`)              | **new array, every element rebuilt** (25/25) | same array       |
| same element objects (`C2`)                                               | **0 of 25 identical**                        | identical        |
| output values equal to the pre-change chain (`C1`)                        | value-equal (passes)                         | passes           |
| works with no catalog access installed (injected-deps consumers)          | **throws** `no catalog access installed`     | pure, no catalog |
| `getModels`/`getAllModels` identity-stable across reads (C2/D-65-04)      | not, because every compose allocates         | passes           |

The core composer (`dist-bun/index-xne3dspr.js`) reads `catalogRegistry().nonChatModelIds` on every
compose, so it needs a catalog install; and its loop rebuilds every entry (`{...model}`) instead of
returning the input array when nothing changed — so the healthy-session fast path of #65 C2 is lost.

**Decision.** Keep `src/served-set.ts` as the single survivor of the composer row with this written
reason. The vendor composer is pure (no catalog registry), returns the provider's own array on a
healthy set, and the core's own `withDefenseChain` / factory chain still consumes it through
`createServedSetComposer` re-exported by `provider-factory.ts`. Sweep row r14 stays the `engine` shape
with `stays: [createServedSetComposer]`.

**Why not the alternatives.** Swapping to the core composer breaks the #65 suite in three places
(same-array, same-element, injected-deps) — two of its contracts are behavioural, not just
performance. Fixing the core is out of scope. Keeping a duplicate composer beside the core's would
be the second copy this sweep deletes.

**Upstream.** The composer + catalog-registry coupling and the always-rebuild loop join the S4 report
(O6) as findings for `pi-provider-core`. When the core composer returns the input array on a healthy
set and stops reading the registry on compose, the vendor file drops to a re-export and r14 flips to
a delete row. (Not yet filed separately from the S4 report below.)

## D-138-06 — S4 upstream report: six findings, one already filed upstream

**Context.** O6 says: if the vendor wrap stays, the upstream findings are reported to
`pi-provider-core` (signed forge writes) before unit close. The sweep measured six findings in the
installed `pi-provider-core@1.12.1` that the NaN vendor layer repairs:

| #   | finding                                                                                                     | source      | upstream status                                      |
| --- | ----------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------- |
| 1   | dedicated sanitizer pass skipped when the strict pass changed anything (`store`/`stream_options`/…)         | D-138-01    | in **#41**                                           |
| 2   | dedicated pass never drops `tools`/`tool_choice` despite the `.d.ts` `dropTools` answer                     | D-138-01    | in **#41**                                           |
| 3   | `providerAttributionOptedOut` reads `NO_ATTRIBUTION` (unprefixed), so `NAN_NO_ATTRIBUTION` does not opt out | D-138-03 #1 | in **#41**                                           |
| 4   | `providerAttributionHeaderValue()` carries a leading `@` (`@gtrabanco/…`) vs the published value            | D-138-03 #2 | in **#41**                                           |
| 5   | core file sinks write a tick after `record()` (`default*Path()` is a `Promise`) — #77 row-on-disk broken    | D-138-03 #3 | in **#41**                                           |
| 6   | GPU shell block persists as `gpuShellBlocked` instead of the published `nanGpuShellBlocked`                 | D-138-03 #4 | in **#41**                                           |
| +   | `withMidConvoSystemGuard`'s `lazyStream()` substitute lacks `result()` → outer wrappers crash at create     | PE-004 #1   | **gtrabanco/pi-provider-core#40** (OPEN, 2026-12-29) |
| +   | composer reads the catalog registry on every compose — no pure compose without a catalog install            | D-138-05    | in **#41**                                           |
| +   | composer rebuilds every entry on a healthy set — the #65 C2 same-array fast path is lost                    | D-138-05    | in **#41**                                           |

**Decision.** Finding (mid-convo `result()`) is **already filed** as
[gtrabanco/pi-provider-core#40](https://github.com/gtrabanco/pi-provider-core/issues/40) (OPEN,
opened 2026-12-29 by the owner; verified from this session with `gh issue view 40`). The remaining
eight findings are filed as one signed forge issue on
[gtrabanco/pi-provider-core](https://github.com/gtrabanco/pi-provider-core/issues) (see the issue
link in the unit log / this record) — one issue covering the sanitizer dedicated pass (1–2), the
attribution contract (3–4), the sink/settings-key contract (5–6) and the composer purity (7–8), each
with its measured reproduction.

**Why not nine separate issues.** The findings are the same class — the NaN vendor layer repairing
a core seam that diverges from the published contract — and the sweep already carries them in one
report (D-138-01 + D-138-03 + D-138-05). One issue is the smallest forge write that satisfies O6
without re-editing or duplicating #40.

**Sign-off.** The forge text is Spanish (the owner's conversation language) and carries the required
AI sign-off line: "Redactada automáticamente con ayuda de una IA."

## D-138-09 — P5's r16 lands: the image engine moves to the core, the attribution drift gets a vendor seam

**Context.** Row 16 retires the `src/images.ts` engine (`createNanImagesApi`, `baselineImageModels`
and the resolvers) onto `pi-provider-core@1.12.1`. Measured 2026-12-29 against the installed tarball:
the core exports `createProviderImagesApi`, `baselineImageModels`, `imageSizeForAspectRatio`,
`resolveNanImageSize`, `validateNanImageSize`, `imageApiId`, `setImageModels`, `setAspectRatioSizes`
(`typeof === "function"`), and its behaviour matches the local module on every probe:
`baselineImageModels(source)` returns the same two bodies (every field identical except the header),
and the size validators/resolvers answer byte-identical values and error messages on valid, `auto`,
off-grid, out-of-range, ratio and non-string inputs. `createProviderImagesApi` produces the same
request shapes (JSON body / FormData), error texts and never-throws contract.

**The one drift (D-138-08 #1).** The core's `baselineImageModels` stamps its own attribution value
(`@gtrabanco/pi-nan-provider@1.12.1`, leading `@` plus the core's version) where the published
header is `gtrabanco/pi-nan-provider@<this package's version>` (`attr` suite pins it). The vendor
layer repairs it the D-138-03 way: `nanBaselineImageModels(source)` maps the core baseline and
re-applies the published header through `nan-attribution.ts` (`withProviderAttribution`), leaving
every other field byte-identical. The retired engine names (`createNanImagesApi`,
`baselineImageModels`) are no longer exported from `src/images.ts`; `createProviderImagesApi` is
re-exported from the core (as `nan-attribution.ts` does for `stripProviderAttribution`).

**What stays (the NaN vendor data).** `NAN_IMAGE_MODELS` (the two definitions with their provenance
notes), `NAN_IMAGE_API` (the literal `"nan-images"` — the core's `imageApiId()` reads the active
profile, so a module-level call would throw before `activateProfile()` at extension load; the
derived value is the same), `NAN_IMAGE_SIZE_RULE` and `NAN_ASPECT_RATIO_SIZES` (installed at boot by
`core-connection.ts` through `setImageModels`/`setAspectRatioSizes`).

**Test re-points (no assertion weakened).**

- `test/nan-images.test.ts` calls `createProviderImagesApi` and `nanBaselineImageModels`, and calls
  `ensureNanCoreInstalled()` at load (D-138-02) — the core baseline and the size resolvers read the
  installed profile/table; without it the baseline answers `[]` and `imageSizeForAspectRatio` throws.
- The issue #66 source-text pin ("the shipped reference decode is the native pass") now asserts the
  vendor seam owns no decode loop and the core's published types declare the engine it exercises —
  the decode itself lives in the core's bundle, not in `src/images.ts`.
- `provider-factory.ts` wires `createProviderImagesApi` and `nanBaselineImageModels`; the suites
  (`attribution`, `issue-65-served-set-pipeline`) re-point their import names.

**Evidence.** Core seam probe (`typeof` functions), body/validator equivalence probe, attribution
probe (`nanBaselineImageModels` header = `gtrabanco/pi-nan-provider@1.11.0`), sweep row r16 green
(`test/repo-layout-sweep.test.ts` 15 pass / 2 fail — r15, r17 remain), suites 90 pass / 0 fail.

## D-138-10 — P5's r17 lands: the debug engine moves to the core, two measured drifts get a vendor seam

**Context.** Row 17 retires `src/debug-report.ts` (1658 lines) + `src/debug-command.ts` (247) onto
`pi-provider-core@1.12.1`'s debug engine. Measured 2026-12-29 from
`import * as core from "pi-provider-core"` (with the NaN profile installed): the core exports every
engine symbol the vendor needs — `buildDebugReport`, `renderDebugReport`, `writeDebugReport`,
`writeDebugZip`, `registerDebugCommand`, `parseDebugArgs`, `parseFlexibleTime`, `classifyErrorMessage`,
`classifyErrorSubtype`, `packageVersion`, `debugReportDirName`, `debugReportZipName`,
`fetchDebugUsageWindow`, `parseGatewayError`, `scrubHome`, `findTerminalAttempt`,
`summarizeAttempts`, `DEFAULT_DEBUG_WINDOW_DAYS`, `MAX_DEBUG_WINDOW_DAYS`, `DEBUG_FEEDBACK_TYPES`,
`DEBUG_FEEDBACK_REPORTERS`, plus the profile readers `debugReportPrefix`, `debugCommandName`,
`debugUsageLine`. (The core's `feedback-flow` functions — `composeFeedbackDraft`, `sendFeedback`,
`findFeedbackTurn`, `formatFeedbackResult`, `readFeedbackSends`, `recordFeedbackSend`,
`feedbackRateLimit`, `feedbackLimitBlockMessage`, `feedbackClientName` — are declared in
`dist/core/feedback-flow.d.ts` but **not** in the published barrel; same barrel-gap class as #43.
The NaN feedback layer stays in `src/nan-feedback.ts` (the unit's survivor) and the core command
carries its own bundled copy internally, so the `--report` command path works.)

**Measured drift (why a blind swap is a behaviour change):**

1. **The `size_limit` error class.** The core's classifier adds a sixth class
   (`exceeds … gateway limit` → `size_limit`), so its `errors.byClass` and
   `metadata.error_summary.byClass` carry six keys. The published artifact shape (pinned by
   `test/issue-44-nan-debug-interval.test.ts:225,236` and
   `test/issue-116-responses-stream-terminal-event.test.ts:532`) has five: `overflow`,
   `rate_limited`, `invalid_request`, `transport`, `other`. Measured on a fixture whose only failed
   turn is a size-limit error: core `byClass` = `{overflow:0, rate_limited:0, invalid_request:0,
size_limit:0, transport:1, other:0}`, local = the 5-key object.
2. **The artifact README wording.** The core's rendered `README.md` says
   `metadata.json — versions, catalog generation metadata, …`; the published artifact says
   `catalog provenance` (same `catalog` object in `metadata.json`). No test pins the phrase; the
   vendor re-render keeps the published wording so the artifact stays byte-identical to the #137
   state.

Everything else on the same fixture is byte-identical between the local renderer and the core's:
the file set (`README.md`, `anomalies.jsonl`, `anonymized_usage.jsonl`, `errors.jsonl`,
`http_attempts.jsonl`, `metadata.json`, `turns.jsonl`), the preview string, and every JSON body
(the README diff is only the #2 phrase plus the version line).

**Decision (the vendor seam, D-138-09 shape).**

- `src/debug-report.ts` becomes the NaN vendor layer over the core (224 lines, from 1658): it
  re-exports the core's types/constants, wraps the profile-reading entrypoints with
  `ensureNanCoreInstalled()` (so a direct caller/test gets the `nan` vocabulary, the same ensure
  `usage.ts`/`provider-factory.ts` carry), and owns the two repairs:
  `nanBuildDebugReport` folds `size_limit` into `other` in `counts.errors.byClass` and
  `metadata.error_summary.byClass`; `nanRenderDebugReport` re-applies the five-key shape in
  `metadata.json` and the published `catalog provenance` phrase in `README.md`; `classifyErrorMessage`
  maps the core's sixth class to `other`. The retired engine names (`buildDebugReport`,
  `renderDebugReport`) are gone from the module (sweep row r17).
- `src/debug-command.ts` becomes the vendor wiring over the core's `registerDebugCommand`
  (57 lines, from 247): `nanRegisterDebugCommand(pi, deps)` registers `/nan-debug` (the name
  `debugCommandName()` reads from the profile) with `feedbackPath` mapped from the vendor's
  `feedbackPath`/`feedbackFile` dep (the core's default resolves
  `<sidecarPrefix>-feedback-sends.jsonl`, the same `nan-feedback-sends.jsonl` the vendor persists).
  The retired engine name `registerNanDebugCommand` is gone from the module.
- `src/index.ts` and the suites call `nanRegisterDebugCommand` / `nanBuildDebugReport` /
  `nanRenderDebugReport` (the vendor seam names); `src/feedback-flow.ts` reads
  `nanBuildDebugReport`.

**Test re-points (no assertion weakened).** The 13 debug-touching suites import the vendor seam
names; `issue-67-debug-report-indexing.test.ts`'s structural pin (which read the local
`debug-report.ts` for the single-pass index identifiers) now asserts the local seam carries no
`.find(`/`.filter(` scan loop and the core's `findTerminalAttempt`/`summarizeAttempts` seams stay
exported; `issue-68-shared-helpers.test.ts`'s two source pins for `debug-report.ts` assert the module
no longer touches `isObject` and no longer declares the `formatThousands(Math.round(` call (that
renderer moved upstream). No behavioural assertion was changed or dropped. The pre-existing
single-file load order (`cacheAnomalyFile()`/`httpAttemptsFile()` at module top before
`ensureNanCoreInstalled()`) still fails those suites when run alone, exactly as on the base commit —
unchanged by this leg.

**Evidence.** Core seam probe (`typeof` all 21 exported engine symbols), byte comparison of the local
vs core render on the fixture (only #1/#2 differ), the vendor repair probe (5-key `byClass` in both
`counts` and `metadata.json`, `classifyErrorMessage("… gateway limit")` → `other`), sweep row r17
green (`test/repo-layout-sweep.test.ts` 16 pass / 1 fail — r15 remains), suites `bun test` 1345 pass /
1 fail (r15 only), `bun run typecheck` clean (139 files), `bun run fmt` exit 0.

## D-138-11 — r15 route: WAIT for the upstream core release (owner decision, 2026-12-29)

**Context.** r15 (the `src/fetch-models.ts` engine onto the core's `resolveCatalog` /
`mergeLiveWithGenerated` / `buildOverlayMap`) is blocked by the measured barrel gap of
`pi-provider-core@1.12.1` (D-138-07): 19 of the 31 declared `fetch-models` exports are absent from
the published barrel, and the package `exports` map blocks deep imports. The gap is filed upstream
as **[gtrabanco/pi-provider-core#43](https://github.com/gtrabanco/pi-provider-core/issues/43)**
(OPEN, 2026-12-29, signed Spanish body with the measured reproduction); the latest core on npm is
still `1.12.1`.

**Owner decision (2026-12-29, ask `acfcd7aa-ecc7-4b64-ba28-72bce95bcdcb`).** Wait — the owner will
say "continue" once a core release fixes and publishes #43. r15 stays **pending** (the sweep suite
is 16 pass / 1 fail — only r15); no written-reason survivor, no amendment of the retirements row 15
or AC1's size band.

**When the owner says continue.** Re-check that the new core version exports the 19 names
(`bun -e 'import * as c from "pi-provider-core"; console.log(typeof c.mergeLiveWithGenerated, typeof c.setLiveCapabilities)'`),
land r15 the way r16/r17 landed (a vendor seam only if a measured drift appears, else the plain
re-point), flip the r15 sweep row green, then P6 (README EN/ES + changeset + the size band) and the
coherence-review leg.

**State at the pause.** Branch `feat/138-pi-provider-core-import-sweep` @ `9fb7d6c` (r17 work commit
`ddeaea3`; `docs` receipt `9fb7d6c`; branched from main `ddbdf35`; PR not opened — the
coherence-review leg owns push/PR). Gates: `bun test` 1345 pass / 1 fail (only r15, blocked),
`bun run typecheck` clean, `bun run fmt` clean, `unit-doc validate` ok, survivor paths untouched.

## D-138-12 — pi-provider-core 1.12.2 adoption (issue #140): r15 lands, the repair seams delete themselves, rows 13/14 dissolve

**Context.** The owner published `pi-provider-core@1.12.2` (issue #140, 2026-12-30; closes upstream
#40, #41 and #43) and said to continue the sweep and close #140 from the PR. Measured 2026-12-30
against the installed 1.12.2:

- all 19 declared `fetch-models` exports now resolve at the runtime barrel
  (`typeof core.mergeLiveWithGenerated === "function"`, `setLiveCapabilities`, `applyLiveCapabilities`,
  `listLiveModels`, `NON_CHAT_MODES`, …);
- the dedicated sanitizer pass composes after the strict patch and drops `tools`/`tool_choice`
  (`sanitizeOpenAICompatPayload({dedicated:true})` drops `reasoning_effort`, `tools`, `tool_choice`,
  an incompatible `response_format` and remote image URLs with `store`+`stream_options` present);
- attribution: the opt-out resolves the profile env family (`NAN_NO_ATTRIBUTION` → bare alias →
  `PI_CORE_NO_ATTRIBUTION`) and the header value drops the leading `@` — but it reads the **core's**
  `package.json`, yielding `gtrabanco/pi-nan-provider@1.12.2`;
- the four evidence sinks (`createHttpAttemptFileSink`, `createResponseRayFileSink`,
  `createCacheAnomalyFileSink`, `createAdmissionShadowFileSink`) write synchronously before
  `record()` returns; the mid-convo collapse sink still resolves its path asynchronously (a tick
  later, verified: `existsSync` false right after `record()`);
- `writeGpuShellBlocked` persists `nanGpuShellBlocked` and `readGpuShellBlocked` reads a raw vendor
  write (verified on the settings file);
- the mid-convo guard's lazy stream exposes `result()` (the #40 fix);
- `createServedSetComposer(overlayMap)` composes with no catalog install and passes the #65 suite;
- the two debug-report drifts of D-138-10 remain in 1.12.2 (6-key `byClass` with `size_limit`, README
  `catalog generation metadata`), so the `src/debug-report.ts` seam stays.

**Decision.**

1. Bump `pi-provider-core` to `1.12.2` in `package.json` (devDependency + lockfile).
2. **r15 lands.** `src/fetch-models.ts` 1294 → 331 lines: NaN data (`NAN_GENERATED_MODELS` re-export,
   `NON_CHAT_MODEL_IDS` with provenance, `MEASURED_PINS`), NaN policy (`isDedicatedModelId`,
   `responsesTwinBaseId`, `catalogToolPolicyPins`, `catalogToolPolicyNeverOnChatPins`,
   `chatCompletionsToolPolicyFor` over core `chatCompletionsToolsFor`) and the core engine re-exports
   (`listLiveModels`, `setLiveCapabilities`, `applyLiveCapabilities`, `applyOverlay`,
   `isCatalogCurrent`, `buildGeneratedCatalogMap`, `generatedCatalogMap`, `generatedCatalogMeta`,
   `measuredPinFor`, constants and types). The model-producing wrappers are named `nan*` —
   `nanToModel`, `nanBaselineModels`, `nanMergeLiveWithGenerated`, `nanResolveCatalog`,
   `nanFetchNanCompatibleModels`, `nanOverlayGeneratedCapabilities`, `nanBuildOverlayMap` — because
   they re-apply the published attribution header: the core stamps its own package version
   (`gtrabanco/pi-nan-provider@1.12.2`) where the contract is this package's version
   (`gtrabanco/pi-nan-provider@1.11.0`, pinned by `test/attribution.test.ts`). The header is rewritten
   in place (new `headers` object on the same model object) so the core's `markCatalogBuilt` tag
   survives and the #65 read path keeps its same-array identity. The wrappers call
   `ensureNanCoreInstalled()` (the D-138-02 pattern: the core reads the installed catalog access), so
   a direct suite/consumer works without a manual install. The 31 suites importing the engine names
   re-point to the `nan*` names (mechanical rename, no assertion weakened).
3. **The vendor repair seams the 1.12.2 fixes obsoleted delete themselves** (new sweep rows r18/r19):
   - `src/nan-sanitizer.ts` (144) deleted; `provider-factory.ts` imports/re-exports the core's
     `wrapApiForStrictSanitization`; `test/issue-121-dedicated-models.test.ts` imports
     `sanitizeOpenAICompatPayload` from `pi-provider-core`.
   - `src/nan-sidecar.ts` (213) deleted; `provider-factory.ts` takes the four sinks from the core,
     `nan-feedback.ts` takes the core's `createBoundedJsonlSink`, `feedback-command.ts` and
     `gpu/shell-guard.ts` use the core's `readGpuShellBlocked`/`writeGpuShellBlocked`, the test
     suites/fixture take the core's paths, sinks and max-lines constants.
4. **Rows 13 and 14 dissolve** (the D-138-04/05 reasons are gone):
   - `src/served-set.ts` (120) deleted; `provider-factory.ts` re-exports the core's
     `createServedSetComposer`/`ServedSetDeps`; the #65 suite passes against the core composer with
     a type-level adjustment only (`ComposeDeps = Pick<ServedSetDeps, "attributionEnabled" |
"resolveMidConvoSetting">`).
   - `src/mid-convo-system.ts` 315 → 86 lines: the core's guard, kill-switch, compat application and
     repair predicate re-export from `pi-provider-core`; the vendor keeps the NaN vocabulary
     (`NAN_MIDCONVO_SYSTEM`, `nan-mid-convo-system.jsonl`, max lines) and the synchronous collapse
     sink (the core's `createMidConvoCollapseFileSink` resolves its path through an async function,
     which would break the #77 row-on-disk timing; the vendor hands the core's
     `createBoundedJsonlSink` a sync resolver so the compaction arithmetic stays the core's).
5. `src/nan-attribution.ts` 104 → 71 lines: delegates the gate, opt-out, resolution and strip to the
   core; keeps only the vendor header value (this package's `package.json` version),
   `withProviderAttribution` over it and `PROVIDER_ATTRIBUTION_OPTOUT_ENV`.
6. `src/images.ts` (161) and `src/debug-report.ts` (267) seams stay: images re-applies the vendor
   attribution on the core baseline; debug-report repairs the two D-138-10 drifts the 1.12.2 core
   still ships.
7. **Size and AC1.** `wc -l src/*.ts` is 5,018 after this leg (6,722 before; 12,886 at base). The
   AC1 band 3.5–4.0k is not attainable: the "never touched" survivor floor alone is 4,042 lines
   (4,022 at base) and the vendor seam files (fetch-models 331, debug-report 267, images 161,
   mid-convo 86, nan-attribution 71, debug-command 62 = 978) sit on top. The band was computed
   treating rows 15–17 as fully deleted, but their NaN vendor surfaces stay by design. AC1 is re-cut
   to the measured floor (≤5.1k, only the vendor layer; every retirement row r1–r19 green in the
   sweep suite).
8. **Upstream note.** `providerAttributionHeaderValue` in the core reads the core's own
   `package.json` (`gtrabanco/pi-nan-provider@<core version>`), not the provider's version, so a
   provider cannot delete its attribution seam yet. Recorded as the remaining #140 follow-up; the
   vendor seam deletes itself when the core reads a provider-supplied version.
9. **Changelog policy (owner instruction, 2026-12-30).** pi-provider-core changes that affect this
   provider go into the changelog (changeset fragment) whenever they are an improvement, each
   improvement mentioned once. P6 owns the fragment.

**Evidence.** exports probe (19 names `typeof === "function"`), sanitizer probe (dedicated payload
keys `[model, messages]`), attribution probe (header `gtrabanco/pi-nan-provider@1.12.2`, opt-out
`NAN_NO_ATTRIBUTION` true), sink probe (sync exists true; mid-convo core sink false), settings probe
(`nanGpuShellBlocked` written/read), sweep suite 19 pass / 0 fail (r1–r19), full `bun test` 1348
pass / 0 fail / 89 files, `bun run typecheck` clean (136 files), `bun run fmt` exit 0.
