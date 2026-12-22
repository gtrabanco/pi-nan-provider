# Consumed surface (the tarball-diff datum)

The exact slice of the two host packages this repository reads, plus the symbols
it imports. `npm pack` both versions, extract, and `cmp` each path below. The
list moves only in the PR that makes `src/` consume something new.

## pi-ai (`@earendil-works/pi-ai`)

| path                              | why it matters here                                                                                            |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| `dist/compat.js`                  | the bare-root alias target for extensions; re-exports the lazy streaming factory                               |
| `dist/index.js`                   | root exports: `createProvider`, `envApiKeyAuth`, `normalizeContext`, `collapseSystemMessages`, `PI_AI_VERSION` |
| `dist/models.js`                  | `getSupportedThinkingLevels`, `clampThinkingLevel`, `ThinkingLevelMap`                                         |
| `dist/models.d.ts`                | `BaseModel` (`rank`/`label` when it grows)                                                                     |
| `dist/index.d.ts`                 | the type surface `src/` imports through the root                                                               |
| `dist/api/openai-completions.js`  | the wire: request build, transcript, tool-call ids, `reasoning_effort` mapping, `stream_options`               |
| `dist/api/simple-options.js`      | `buildBaseOptions` / `clampMaxTokensToContext` (the `streamSimple` budget)                                     |
| `dist/utils/transcript.js`        | `resolveTranscript` + `collapseSystemMessages` — probe trigger #1                                              |
| `dist/utils/overflow.js`          | `isContextOverflow` patterns (issue #3/#18 classifiers)                                                        |
| `dist/utils/retry.js`             | `isRetryableAssistantError` and the retryable/non-retryable pattern sets                                       |
| `dist/utils/identity.js`          | `PI_ATTRIBUTION` / `getIdentityHeaders`                                                                        |
| `dist/env-api-keys.js`            | `envApiKeyAuth` variable names                                                                                 |
| `dist/types.d.ts`                 | `OpenAICompletionsCompat`, `ProviderStreams`, `Context`, `Message`                                             |
| `dist/compat.d.ts`                | the extension-facing re-export types                                                                           |
| `dist/providers/compat-schema.js` | the compat-key schema `getCompat` validates against                                                            |

## pi-coding-agent (`@earendil-works/pi-coding-agent`)

| path                              | why it matters here                                                     |
| :-------------------------------- | :---------------------------------------------------------------------- |
| `dist/core/provider-composer.js`  | composes `models.json` over registered providers (mid-convo precedence) |
| `dist/core/model-resolver.js`     | fuzzy model lookup; rank-aware since 1.9.0                              |
| `dist/core/extensions/loader.js`  | extension load, the bare-root alias, pending namespaces, resource dedup |
| `dist/core/extensions/types.d.ts` | `ExtensionAPI`, `ExtensionContext`, `ToolDefinition`                    |
| `dist/index.d.ts`                 | the root type exports the extension imports                             |
| `dist/config.js`                  | `CONFIG_DIR_NAME` / agent-dir resolution                                |

## Symbols `src/` imports

Check each still exists (missing → an explicit finding, not a shrug):

- `createProvider`, `envApiKeyAuth` (root)
- `registerProvider` (both overloads), `registerTool`, `registerCommand`
- `getSettings`, `getAgentDir`, `readStoredCredential`
- `collapseSystemMessages`, `normalizeContext`, `createAssistantMessageEventStream`
- `PI_AI_VERSION`, `VERSION` (pi-coding-agent)
- `isContextOverflow`, `isRetryableAssistantError` (test pins)

## Compat-key sweep

Run `rg -n "supports[A-Z]" node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js`
and read `dist/providers/compat-schema.js`. For each key, answer the question in
the third column:

| key family                                                 | where                  | question for NaN                                                          |
| :--------------------------------------------------------- | :--------------------- | :------------------------------------------------------------------------ |
| `supportsDeveloperRole`                                    | request build          | the catalog pins `false`; does the release change the default?            |
| `supportsUsageInStreaming`                                 | `stream_options`       | the catalog ships `true`; does the release change how usage is parsed?    |
| `supportsFinishReason`                                     | stream tail            | NaN closes SSE early (issue #2); does the retry wording move?             |
| `supportsStrictMode`                                       | sampling               | `detectCompat()` keeps it `false`; would a NaN schema now pass?           |
| `supportsMidConvoSystemMessages`                           | transcript + tool mode | probe trigger #1; only an upstream adoption or a clean probe flips an id  |
| `supportsMidConvoToolAdditions`                            | tool mode              | the second half of the same probe                                         |
| `supportsReasoningReplay`                                  | transcript             | only Bedrock reads it today; does it reach `openai-completions`?          |
| `supportsThinkingTokenBudget` / `thinkingTokenBudgetField` | request build          | the NaN docs say `qwen4-35b-a3b` honours `thinking_budget`; needs a probe |
| `chatTemplateKwargs` thinking vars                         | request build          | the same probe, under the `qwen` thinking format                          |

A key moves into `NAN_COMPAT` / `MANUAL_OVERRIDES` only with a recorded live
measurement and a provenance note; an unmeasured key stays absent.
