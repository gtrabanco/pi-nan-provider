# catalog overlay and served-set pipeline (issues #19/#65)

- **Stale persisted catalog shadowing (issue #19, verified on pi-ai/pi 1.0.0):**
  pi-ai's `createProvider`-built `refreshModels` restores
  `context.stored.models` VERBATIM in the cache-only phase
  (`dynamicModels = restored`, a closure variable unreachable from outside) and
  `currentModels()` lets a dynamic entry REPLACE the static baseline entry with
  the same id+type — so a `models-store.json` entry written by an older package
  version (e.g. without `thinkingLevelMap`) shadows the newer generated
  capability data whenever its `checkedAt` is fresh; `ModelsStoreEntry` has no
  version/staleness signal. pi's `ModelsImpl` resolves models exclusively via
  the provider object's `getModels()`/`getAllModels()`. Fix: `src/provider-factory.ts`
  wraps both accessors (`withStaleCatalogOverlay`) to apply generated-catalog
  capability data at READ time (chat ids from the generated catalog, image ids
  from `baselineImageModels`) — the store decides which ids exist, the
  generated catalog decides capability data; uncatalogued ids (live-only
  `glm5.3`, ghosts) pass through untouched. `refreshModels` is NOT overridden:
  the network phase already persists correct merged data. Option (a) of the
  reporter (version-stamping persisted entries) is NOT implementable
  provider-side: the store write path belongs to pi-ai.

- **The read path is one pass per served set (issue #65, package 1.8.3
  branch):** `createServedSetComposer` in `src/provider-factory.ts` resolves the
  attribution gate and `NAN_MIDCONVO_SYSTEM` ONCE per `getModels()`/
  `getAllModels()` call (they used to be resolved per model — the env parse was a
  default argument) and walks the set once, applying the documented precedence:
  overlay (which already owns the live caps; there is no fourth wrapper) →
  kill-switch → attribution strip last. A model is copied only when a stage
  acts on it, and a set that needs nothing is returned as the provider's own
  array — the healthy-session case, allocation-free. "Needs nothing" is
  decided by a marker, not by comparing capability fields: `toModel` (and
  `withLiveCaps` on top of it, i.e. every baseline and live-merged entry) tags
  its result in a module `WeakMap` with the current live-caps generation, and
  `applyOverlay` serves a tagged entry untouched only while
  `isCatalogCurrent(model)` holds. A persisted store entry is a plain object,
  never tagged, so it always takes the overlay — the #19 behaviour is unchanged
  for exactly the case that needs it — and `setLiveCapabilities`/
  `resetLiveCapabilities` bump the generation so a caps change re-applies on the
  next read. A field-list comparison was rejected on purpose: it drifts the day
  `toModel` grows a field, silently keeping a stale value. Regression tests:
  `test/issue-65-served-set-pipeline.test.ts`.
