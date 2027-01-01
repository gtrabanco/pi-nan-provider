---
# No fix unit: `runner ceremony tier classify --paths docs/fix/145-...` returned
# `passive` (see docs/passive/2027-01-01-145-core-1-12-2-already-consumed.md for
# the verdict and the readback). This directory exists so a reader following the
# issue's number finds the pointer to the passive record and the decision chain.
---

# fix/145-pi-provider-core-1-12-2 — passive pointer

This unit was triaged as **passive** (`risk-tier-verdict@1`, runner
`ceremony tier classify`, 2027-01-01): the change is documentation-only. Per
the same verdict the unit doc is **not created at all** (owner:
`execute-phase/references/risk-tiers.md`, block `risk-tier-verdict@1`); what
carries the work is the passive record:

- `docs/passive/2027-01-01-145-core-1-12-2-already-consumed.md` — verdict, readback, gate.
- `docs/pre-spec/2027-01-01-145-core-1-12-2-parity-notice.md` — the `pre-spec@1` and the next-steps ladder.
- `decisions.md` beside this file — the three decision rows (closed/no-op, evidence sources, round-trip contract not opened).

No code, no test, no gate change, no PR. The tracked issue #145 is closed
directly by comment, citing the evidence above (measured 2027-01-01):
