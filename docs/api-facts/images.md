# image models and reference-image decoding (issue #66)

- **Native image models** (verified 2026-10-01): pi 1.0 lets a provider register
  `ImageModel` entries (`type: "image"`) plus a `Provider.images` implementation map
  keyed by a custom `ImageApi` id (`"nan-images"`); codemode reaches them with
  `models.generateImages()` / `getModelOfType("image", provider, id)`, extensions with
  `ctx.modelRegistry.generateImages()`. pi-ai never applies `filterModels` to
  non-chat models, so image availability is not tier-filtered by the live `/models`
  list — the 403 at call time is the tier signal. NaN endpoints and quotas are
  documented in the package's image-model notes.

- **Reference-image base64 decoding is native, with a native validator** (issue #66, measured 2026-12-08 on Bun 1.4.6): `src/images.ts` decodes `/images/edits`
  reference images with `Buffer.from(data, "base64")` (`node:buffer`, already a
  hard dependency via `src/zip.ts`) instead of the per-character
  `Uint8Array.from(atob(...), charCodeAt)` loop — 2 MiB payload: ~190 ms → ~1 ms
  including validation (cold-run figures: a warmed loop re-measured at 28–64 ms
  depending on machine load; the direction and order of magnitude hold either
  way). `atob` stays as the **validator** because it accepts
  exactly what the old path accepted and throws the same `DOMException` on
  base64 outside the standard alphabet, characters `Buffer.from` silently skips
  (measured on Node 26.13.0 and Bun 1.4.6; this keeps the local error instead of
  spending a quota request on garbage). `sniffImageMimeType` keeps its own
  `atob` read of the first 16 base64 characters (≈12 bytes). A base-vs-change differential over the edit
  path is byte-identical for valid, truncated and invalid payloads alike.
  `Uint8Array.fromBase64` is deliberately **not** used: it is a TC39 stage-3
  proposal, so it would need a feature probe first.
