# native media tools (issues #85/#88/#107)

- **Native media tools replace the MCP bridge (issue #85, applied on the
  `feat/85-native-media-tools` branch pending the 1.9.0 release line).** The
  community `nan-mcp-server` stdio bridge (spawned via `npx -y
nan-mcp-server@1.5.0`) is gone — upstream stopped releasing (last v1.5.0,
  nov 2026) — and with it `scripts/check-nan-mcp-server.ts` (~434 lines), its
  test, the weekly `check-nan-mcp-server-update.yml` workflow and the npm
  script. The five tools that had no native coverage are now registered
  through `pi.registerTool()` (TypeBox schemas, from `src/nan-tool-defs.ts`,
  runtime in `src/nan-tools.ts`):
  `nan_tts` (`POST /v1/audio/speech`, kokoro, collision-safe writes under
  `NAN_OUTPUT_DIR`, default `~/nan-mcp-output`, `wx` flag + `-2/-3/…`),
  `nan_stt` (`POST /v1/audio/transcriptions`, whisper, multipart),
  `nan_embed` (`POST /v1/embeddings`, qwen3-embedding, string or array),
  `nan_rerank` (`POST /v1/rerank`, Qwen3-Reranker-8B) and `nan_voices`
  (static kokoro catalog copied from the server 1.5.0 source; the upstream
  `list_voices` registration bug — the `generate_image` schema/handler
  registered twice under `list_voices` — is NOT forked). Exposure:
  `nan_tts`/`nan_voices` `direct`, `nan_stt`/`nan_embed`/`nan_rerank`
  `deferred` (tool_search-discoverable, no system-prompt cost).
  **`get_quota` is NOT ported** (legacy frozen counters; `/nan-usage` and
  `GET /v1/usage` are the real surface). Images stay on `src/images.ts`,
  models on `src/fetch-models.ts`. Wiring: `src/index.ts` registers the five
  tools when `mediaToolsEnabled()` (NAN_MEDIA_MCP env → persisted toggle
  `mediaMcp` in `nan-provider.json` → default on; read live); `/nan-mcp`
  (`src/commands.ts`) toggles/persists the same key. No API key is required
  at load time (unlike the bridge): `nan_voices` needs none and a request
  without a key fails with the explicit ported message. On hosts without
  `registerTool` the registration loud-skips (console.warn), providers still
  register. `src/mcp/` dissolved: `api-key.ts` → `src/api-key.ts`,
  `state.ts` → `src/nan-state.ts`, gate halves in `src/media-gate.ts`,
  `media-server.ts` (npx/command/timeout) and `host-support.ts`
  (connector-missing guard, only meaningful for registered servers) deleted
  with their suites (`mcp-media`, `nan-mcp-command`, `mcp-host-connector`,
  `check-nan-mcp-server`); `test/compat.test.ts` retargeted from the server
  surface to the tools surface. Acceptance corpus:
  `test/issue-85-native-media-tools.test.ts` (RED before implementation).
  The removed `nan-search` bridge history is preserved in release notes only
  (package 1.2.1); its removal narrative no longer applies to any live code.

- **Media-tool read and transport controls (issue #88, package 1.9.3).** The
  audit's HIGH finding was real: `nanStt` kept `existsSync` as its only gate and
  `readFileSync`'d the whole file, so a private key or a 25 MB binary went out
  with the Bearer key. Four controls now sit in `src/nan-tools.ts`, each with a
  frozen reproducer in `test/issue-88-media-tool-read-controls.test.ts`:
  **(1) read gate** — `resolveReadFile` requires an absolute path, confines it to
  `realpathSync(process.cwd())` (lexical `resolve` + prefix first, then
  `realpath` on root _and_ target, because `resolveOutputPath`'s lexical check
  alone lets a symlink planted in the session dir re-point the read), requires
  `statSync().isFile()`, checks `MAX_STT_UPLOAD_BYTES` (25 MiB) **before** the
  read, and sniffs the leading bytes against an audio-container table
  (`sniffAudioContainer`, the same shape as `sniffImageMimeType` in
  `src/images.ts`) — a file that passes the size gate but not the sniff is read
  and never uploaded, which is what the control protects. No env var was added
  for the root (S4: the tool always reads under the session cwd).
  **(2) transport** — `nanBaseUrl()` validates `NAN_BASE_URL` on every request:
  `https:` only, plain `http:` solely for `localhost`/`127.0.0.0/8`/`::1`
  (loopback tests), everything else a hard error naming the value; trailing
  slashes are normalized. `nanRequest` now always hands the transport the
  internal controller and forwards the caller's signal into it, so
  `options.timeoutMs` fires even with a live caller signal (`options.signal ??
controller.signal` used to drop the timer) and a cancel reports
  `was aborted`, never `timed out`.
  **(3) remote text** — `capText` truncates to `MAX_REMOTE_TEXT_BYTES` (8 KiB)
  with the marker inside the budget, applied at the two transcript boundaries in
  `src/nan-tool-defs.ts` (`wrapResult`, `errorResult`, where the measured 500 KB
  `429` body used to land) and to the composed gateway error; the error body is
  read bounded (`readBoundedText`), never fully buffered. Runtimes still return
  what the API sent — the cap belongs to the conversation, not the runtime.
  **(4) output** — the default TTS name is `tts-<12 hex of sha256(text)>` (the
  prompt's first 60 characters used to become a world-readable filename) and
  `writeUnique` writes `mode: 0o640`, keeping `wx` collision suffixing.
  All five tools declare `ToolAnnotations` (`readOnlyHint: true` on
  stt/embed/rerank/voices, `destructiveHint: false` on tts) and `nan_stt`'s
  description states the real scope. Two `test/issue-85-native-media-tools.test.ts`
  fixtures moved with the contract (the suite `chdir`s into its temp output dir
  so its STT fixtures are inside the read root, `"RIFFfake"` became a real WAV
  header, and the TTS case passes `outputName`), each recorded in
  `test/decisions.md`.

- **The media primitives are exported for consumers (issue #107, package
  1.10.1).** `nanEmbedRaw`/`nanRerankRaw` live in `src/nan-tools.ts` and are
  re-exported from `src/index.ts`, because `package.json` `main` is
  `./src/index.ts` and the bare-root import is the documented consumer surface
  (the `NAN_MODEL_FACTS` precedent). No `exports` map is added: it would change
  how pi's loader resolves the entrypoint. `nanEmbed`/`nanRerank` delegate to
  the raw pair, so the POST, the `nanRequest` transport (auth, validated base
  URL, timeout, abort, capped error text) and the `encoding_format` → vector
  type mapping exist once. `NanEncodingFormat` is the closed union
  `"float" | "base64"` and `NanEmbeddingVector<F>` maps it to
  `number[]`/`string`; the published `/embeddings` **response** schema types
  `embedding` as an array only, so the base64 payload shape is the request
  schema's claim plus OpenAI-compatible convention, not a measured fact — no
  live probe was run, because a pass-through does not justify quota. The raw
  pair sits outside `mediaToolsEnabled()` on purpose (S8): the gate governs the
  tools a model can call, and an importer has already chosen to use the module.
  Tool output is unchanged for the float path: the summary literal and the
  rerank line format are pinned in `test/issue-107-raw-media-api.test.ts` and
  the differential against 1.10.0 is byte-identical. The base64 embed summary
  reported a string length as "dimensions" there (known-1); the follow-up unit
  `docs/fix/base64-embed-summary-label` (package 1.10.2) relabels it as
  `base64 payload (N chars)` — the payload shape stays unmeasured (PE-012), so
  the summary names the payload instead of decoding or guessing dimensions.
