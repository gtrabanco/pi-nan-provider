---
type: feature
issue: 120
---
Add the /nan-gpu command, twelve deferred nan_gpu_* tools over the nan GPU CLI with deterministic policy and human approval, /nan-mcp GPU gate, /nan-settings nanGpuShell shell block, and the /nan-usage dedicated GPU section.
The GPU plane is keyed by NAN_GPU_KEY only (D-120-17, owner decision): no NAN_API_KEY fallback, gate refusal reason, and the /nan-usage dedicated read + CLI enrichment key on it.
CORRECTION (2026-12-21, NaN support): the GPU plane rides the personal key — NAN_GPU_KEY is reverted; GPU reads (status, usage dedicated section, model-refresh list) authenticate with the same NAN_API_KEY/stored credential as chat, and the GPU gate is the #120 toggle alone.
