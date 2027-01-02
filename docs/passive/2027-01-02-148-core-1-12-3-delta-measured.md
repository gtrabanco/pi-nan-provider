# 2027-01-02-148-core-1-12-3-delta-measured

```text
passive-record@1
id | `2027-01-02-148-core-1-12-3-delta-measured` | the passive unit's stable id
tier | passive | the verdict as the classifier emitted it
paths | `docs/fix/148-pi-provider-core-1-12-3/SPEC.md`, `docs/fix/148-pi-provider-core-1-12-3/decisions.md` | the readback's own scope
readback | Verified (npm pack 1.12.2 vs 1.12.3, runtime canary, alias identity, 2027-01-02): the 1.12.3 wave grows both consumed barrels 456 -> 469 export names (13 live additions, zero removals) - superseding the pre-spec's barrel-unchanged reading - and every legacy name this repo imports stays exported and identity-true (===) to its canonical twin, so the adoption checklist names no required code change: the pin stays 1.12.2 (D-148-2, re-grounded by D-148-6) and the canonical names are adoption surface for the next core-touching unit. | the structural readback: every changed file read and classified
gate | `bun test exit 0 (1153 pass / 0 fail at 1ae19d0) + bun run typecheck exit 0 (131 files) + bun run fmt --check exit 0` · exit 0 | the deterministic gate that ran beside it
```
