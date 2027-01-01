# Pre-spec — adopt pi-provider-core as the provider core

Date: 2026-12-28 · Source: owner request in session (issue #136)

## Checklist

- [x] The request names a concrete technical direction: adopt `pi-provider-core` (npm v1.12.1) as the provider engine; this package keeps only the NaN catalog + vendor surface.
- [x] The request names a second deliverable: the pi version-check CI (`scripts/check-pi-sdk-versions.mjs` + `.github/workflows/check-pi-sdk-versions.yml`) becomes deprecated because pi novelties are absorbed by the core.
- [x] The request carries catalog data: updated credit rates from the Credit packs dashboard (2026-12-28). Diffed against `scripts/models.generated.ts`: 9 model families change cacheRead (Claude trio ×2.5, glm trio, GPT trio ×2.5), cacheWrite changes only for the Claude trio; no roster changes; gemma4/qwen3.6/qwen4-35b-a3b stay membership-included (absent from the dashboard, rates 0).
- [x] Prior owner decisions on record: #132's adopt-later line named pi-provider-core as the defensive-chain direction; the core scoping decision (2026-12-24) fixed what is vendor data (media tools, quotas, image models, feedback drafting) vs core engine.
- [x] The delivery route is fixed by the owner: implement via unit-lane (agentic-workflow), not a hand-rolled PR series.

## Questions

questions: none — the request is explicit ("la idea es no escribir el núcleo del provider sino solamente manter el catálogo de nan"); open integration decisions (test-suite scope, peer-dependency shape, monitor replacement) are plan-stage decisions routed through the lane's decisions.md, not owner questions; the catalog rates are data, not a decision.

## Triage pointer

`--from-issue 136` — unit folder `docs/features/136-pi-provider-core-adoption/` per the unit-route contract; the issue body carries the migration map, the rate table and the acceptance criteria proposal.
