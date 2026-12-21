# pi-ai loading, binding and extension API

- **Extension-side pi-ai imports + streaming-API instance binding (v0.6.10; verified on pi-ai 0.83.0–0.87.1 and pi 0.87.1):**
  statically import ONLY the bare `@earendil-works/pi-ai` root from `src/`. pi's
  extension loader maps that specifier to the compat entrypoint on the bundled
  CLI, Node-mode jiti aliases and compiled-binary virtualModules, and compat
  re-exports every lazy API factory — including `openAICompletionsApi`. A static
  SUBPATH import (`@earendil-works/pi-ai/api/...`) gets the alias applied as a
  prefix and resolves to `<compat.js>/api/...`, which does not exist: the whole
  extension fails to load (the v0.4.x load failure). Type-only subpath imports
  are erased before resolution and are safe.
  **Exception (issue #8):** on pi-web's sessiond-on-Bun loader (pi-web
  1.202609.0 / pi 0.87.0 / Bun) the bare root is NOT aliased to `/compat`
  (observed namespace = core, `import.meta.resolve` = core), and a bare SUBPATH
  specifier resolved to a stale hoisted `@earendil-works/pi-ai@0.85.1` under
  `~/.pi/agent/npm/node_modules`; its `estimateMessageTokens` lacks the `system`
  branch and crashes pi 0.87's string-content `system` transcript with
  `block.name.length`. `src/pi-ai-loader.ts` therefore binds the streaming
  factory to the same package instance the host loaded: use the root export
  when present, else resolve the bare root **from the host process entrypoint**
  (`process.argv[1]`) via
  `import.meta.resolve("@earendil-works/pi-ai", hostAnchor)` — an
  extension-relative resolve returns the extension tree's stale copy (the
  v0.6.10 regression that left #8 open) — then derive a FILE URL for
  `api/openai-completions.lazy.js` (then `compat.js`). No bare pi-ai subpath
  specifier is imported anywhere in `src/` (static or dynamic); failure is loud
  (`PiAiStreamingApiResolutionError`). Guarded by `test/extension-load.test.ts`
  and `test/issue-8-pi-ai-instance.test.ts`.
  **Anchor-authoritative since issue #90 (test pin reverted 2026-12-11):** with a
  host anchor present, the anchored resolve is the only attempt — a thrown
  resolver, an empty result or a runtime without `import.meta.resolve` raises
  `PiAiStreamingApiResolutionError` naming the anchor and the specifier, and the
  extension-relative retry that sat behind that failure is gone. That retry was
  pinned as desired behaviour by `test/issue-8-pi-ai-instance.test.ts`
  (`falls back to extension-relative resolution when the anchor is rejected`),
  contradicting this bullet; the audit reproduced it binding a stale
  `STALE-0.85-DECOY` with zero notices. The pin was reverted with the reason
  recorded in `test/decisions.md` and
  `docs/fix/issue-90-loader-anchor-failure/decisions.md`. Without an anchor
  (`hostAnchorUrl(process.argv[1])` undefined) the branch prints one
  informational notice (stdout, never stderr), naming the specifier, and then
  reads the extension tree — the only one it can name;
  `createRequire` lives in that branch alone, and it cannot anchor this package
  anyway (pi-ai publishes only `types`/`import` export conditions, so
  `require.resolve` throws `MODULE_NOT_FOUND`). Node honours the resolver's
  parent argument only under `--experimental-import-meta-resolve`; that bounds
  the branch rather than reopening the hole, because Node-mode pi aliases the
  bare root to `/compat` and the root-export branch wins first.
- The REAL pi-ai root (plain node/bun, outside pi) does not export
  `openAICompletionsApi`; `createProvider` and `envApiKeyAuth(name, envVars)` are
  on the root. `envApiKeyAuth` implements exactly: stored credential key wins →
  first set env var → unconfigured; `login()` prompts with `{ type: "secret" }`.
- pi awaits extension factories (`await factory(api)`) on 0.83.0 through 0.87.1
  alike, so the extension entrypoint may be async (v0.5.0: streaming-API
  resolution needs it).
- pi-ai 0.83.0 runtime surface verified identical for this package's needs:
  compat re-exports `index.js` (`createProvider`, `envApiKeyAuth`) and
  `api/openai-completions.lazy.js`; `createProvider` options (`auth`, `models`,
  `fetchModels(context)`, `filterModels(models, credential)`, `api`) and
  `RefreshModelsContext.credential` match 0.84.4; `registerProvider` has both
  the full-`Provider` and `(name, config)` overloads in 0.83's ExtensionAPI.
  (pi-ai 0.86 changed provider stream entry points to a branded `TranscriptContext`
  — see next bullet — but this package's runtime is untouched.)

- **pi-ai 0.86.0 `TranscriptContext` migration (verified 2026-09-29):** provider
  stream entry points (`Provider.stream`, `ProviderStreams.stream/streamSimple`,
  `StreamFunction`) now take a branded `TranscriptContext = { messages: Message[] }`
  instead of the public `Context = { systemPrompt?: string; messages; tools? }`.
  `normalizeContext(context: Context): TranscriptContext` (exported from the pi-ai
  root) folds prompt + tools into a leading system message
  `{ role: "system", content: <prompt>, toolsAdded: <tools>, timestamp: 0 }`.
  `Context` itself still exists and is what the public entry points accept, so raw
  `Context` literals only fail where a _provider-level_ stream is called directly
  (the 6 test call sites). Tests now build contexts with `normalizeContext(...)`.
  This package's `src/` files never hand-build a provider context, so no `src/`
  code changed: `wrapApiForStrictSanitization` forwards `context` untouched, and
  `withContextOverflowClassification` only _reads_ it for the estimate, which still
  counts prompt + tools because they ride inside `messages[0]`.
- pi 0.87 rejects extension tools that declare no parameter schema at registration;
  all this package's MCP tools declare TypeBox `parameters`, so they register fine.
  pi 0.87 also changed `pi.on()` to return an unsubscribe function (unused by
  this package).
- `pi.registerProvider(provider)` accepts a complete pi-ai `Provider`; pi's Models
  runtime then drives `fetchModels` refreshes (network refresh at interactive
  startup and periodically, cache-only at registration) and persists the overlay.
  A `fetchModels` rejection never blocks startup.

- **pi 0.99 virtual models do not break the provider, but they do interact with the
  cross-model thinking guard** (verified pi 0.99.1/0.99.2). A virtual model
  (`pi.registerVirtualModel`, api `pi-virtual`) can be registered under `nan` and
  route to physical `nan` models via `ctx.modelRegistry.find("nan", id)` — no
  provider-side change needed. Inside the extension `context` hook, though,
  `ctx.model` is the **selection** (the virtual entry), never the routed physical
  model (`core/virtual-models.js`; `agent-session.js` "The selection stays in
  agent state; only this request uses the routed model"), and the routed target is
  not exposed to the hook. `stripCrossModelThinking` therefore skipped virtual
  selections (`src/cross-model-thinking-guard.ts`, `VIRTUAL_MODEL_API`); otherwise
  its same-model check would strip reasoning on every continuation. (The guard
  was REMOVED in package 1.4.0 — pi-ai >= 1.3.0 drops cross-model thinking
  itself — so virtual selections now need no special handling.) Registered
  virtual models are otherwise transparent to the catalog/factory.

- **Factory-time ExtensionAPI has NO `modelRegistry`** (verified pi 0.99.1):
  The `ExtensionAPI` interface does not include `modelRegistry`; it exists only on
  `ExtensionContext` (the `ctx` passed to command/event handlers). At factory time,
  stored credentials are resolved via `readStoredCredential("nan")` from
  `@earendil-works/pi-coding-agent`. Command-time paths (`/nan-mcp`, `/nan-usage`,
  `/nan-debug`) use `ctx.modelRegistry`.
- models.json overrides compose **above** registered native providers.
- Capability values that diverge from models.dev are recorded as build-time
  `MANUAL_OVERRIDES` (mandatory provenance note) in `scripts/manual-overrides.ts`,
  applied by `scripts/generate-models.ts` — never hand-edited into
  `scripts/models.generated.ts` and never invented. e.g. deepseek-v4-flash
  image input (Vision-Exp variant; models.dev now also lists text+image,
  checked 2026-09-13, so the override is kept as a pin rather than a
  divergence). Re-verify
  overrides when the sources update: the qwen3.8-flash contextWindow 1,000,000
  override (maintainer-confirmed 2026-09-05) was withdrawn 2026-09-07 — the
  updated NaN docs still say 262K "the model's native window" and models.dev
  agrees at 262,144.

- **pi reports unhandled MCP registrations right after `session_start`** (verified
  on pi 0.99.1): `AgentSession.bindExtensions()` emits `session_start` and then
  calls `ExtensionRunner.reportUnhandledMcpServers()`, which raises
  `MCP server "<name>" is registered, but no loaded extension connects MCP
servers` whenever no loaded extension handles `mcp_servers_change`. A host
  that builds `DefaultResourceLoader` WITHOUT `extensionFactories` loads no
  `builtin:*` extension at all — PI WEB's `createAgentSessionServices` does
  exactly that (pi-web 1.202609.1, verified 2026-09-30 with a faithful loader
  run: packages load, `builtin:mcp` absent, no `/mcp` command), so its sessions
  have no MCP connector and `mcp.json` servers never connect either.
  This package no longer registers any MCP server (issue #85: the media bridge
  was replaced by native `pi.registerTool()` tools, which never need the
  connector), so the report has nothing to flag; the former defenses
  (`src/mcp/host-support.ts` + `test/mcp-host-connector.test.ts`) were deleted
  with the bridge. The fact stands for any FUTURE `registerMcpServer` use and
  for users' own `mcp.json` servers.
