# 2027-01-01-145-core-1-12-2-already-consumed

````text
passive-record@1
id | `2027-01-01-145-core-1-12-2-already-consumed` | the passive unit's stable id
tier | passive | the verdict as the classifier emitted it
paths | `docs/fix/145-pi-provider-core-1-12-2/SPEC.md`, `docs/fix/145-pi-provider-core-1-12-2/decisions.md`, `docs/LOGS.md` | the readback's own scope
readback | Verified (gh + npm, 2027-01-01): the published 1.12.2 bullets are already landed on this repo's main (unit 138 PR #141 closed #140; #142 registered the classifier), so the adoption checklist finds nothing to do. The notice's three extra bullets (clean-install ./pi, CoreProfile.packageVersion, provider-agnostic canonical names) are core fixes #51/#49/#52 delivered after the 1.12.2 stamp — not in 1.12.2 or any dist-tag — so there is no pi-nan-provider code change to make this turn; they follow with the next core release. | the structural readback: every changed file read and classified
gate | `bun test exit 0 (1153 pass / 0 fail at 6be7e1c) + bun run typecheck exit 0 (131 files)` · exit 0 | the deterministic gate that ran beside it```
````
