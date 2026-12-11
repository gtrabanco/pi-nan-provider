# Issue #99 — decisions

Applied through the owner's local inline workflow (no lane machinery runs on this
repo's own surgery). Decision ids are cited by `SPEC.md`'s obligations ledger.

## D-99-01 — cost stays 0 (S9)

The 2026-11-17 zero-cost decision (`NAN_CATALOG_COST`) stands: NaN bills a credit
pool and `/v1/usage` reports credits consumed per model, not a unit price, so
pi's per-token USD estimate has nothing truthful to report. NaN's own per-token
credit rates — and the `cacheWrite` rate the catalog never carried — are recorded
in each entry's provenance note and in both READMEs instead. The documented
long-prompt multipliers (GPT over 272,000 tokens; `claude-haiku-5-5` over
100,000) are a *prompt-length tier* that pi's flat `ModelCost` cannot express,
which is a second, independent reason not to adopt the numbers as `cost`.

**Alternative considered and rejected:** adopting the rates as `cost` (bundle D).
It needs a credits→USD conversion that only a JS-only page publishes
(`cloud.nan.builders/tokens`; a plain fetch returns an empty shell, PE-012) and
it would still misprice every long prompt.

## D-99-02 — `glm5.4` declares exactly the three documented levels (S11)

The card says `reasoning_effort: low, high, max; none and minimal are applied as
low, medium as high, xhigh as max`. So `reasoningEffortValues` is
`["low","high","max"]` — the values with their own meaning — and
`thinkingLevelMap` is `{ off: "low", xhigh: "xhigh", max: "max" }`.

`off` → `low` because the gateway applies `none` as `low` anyway, so pi's
"off" reaches the model's shortest reasoning instead of being sent a value the
card says is translated. No `null` map entries: the repo invariant (PE-014, the
`larger-models-2026-11-17` suite loops over every catalog model) is that each
model exposes `off`…`max`, and a level the gateway maps costs a byte while a
missing one is unreachable in pi.

## D-99-03 — the three GPTs are catalogued, with the restriction as data (S10)

All three enter the catalog. Their tool restriction is recorded in
`toolCalling`, not prose:

- `gpt-6.1-terra` → `openai-tools-reasoning-only` — function tools on
  `/v1/chat/completions` only with `reasoning_effort: none`;
- `gpt-6.1-sol`, `gpt-6-astra` → `responses-only` — a request carrying function
  tools on `/v1/chat/completions` answers 400.

In a pi session that means: `terra` needs its reasoning off (or `--no-tools`) to
use tools, and `sol`/`astra` are plain-chat models (`pi --no-tools`). Both
READMEs say so next to the model table.

**Rejected:** bundle B (strip `tools` in the sanitizer for `sol`/`astra`). No
pi-ai compat key expresses a tool capability (PE-007), so that would mean a new
allowlist surface and a request pi's own system prompt still describes as
tool-capable; it is a mechanism the issue did not ask for. Also rejected:
leaving the three out (bundle C) — their limits already reach sessions through
the live overlay, so the only thing missing today is the capability data.

## D-99-04 — `supportsMidConvoSystemMessages: false` for all seven (S8)

The #58/#59 policy is explicit: never measured, never ON. Each entry's note says
"NOT probed … false here means 'unmeasured', not a gateway recommendation", and
issue #59 gains the seven ids as pending. The #58 suite's counts move from
14 to 21 (14 ON, 7 OFF).

## D-99-05 — version `1.9.4` (PATCH), amending S6's "MINOR"

The repo's policy reserves MINOR for tracking pi's minor releases, and new
catalog entries shipped as PATCH twice on the same line: 1.5.6 (the 2026-11-17
larger models) and 1.8.2 (`qwen4-35b-a3b`), PE-010. The verified line is pi
1.9.x, so S6's stated purpose — bump because new provider entries land — is
served by `1.9.4`. Recorded here rather than silently applied.

## D-99-06 — the Claude trio declares exactly the documented ladder

`none` off, then `low`/`medium`/`high`/`max`; `minimal` is applied as `low` and
`xhigh` as `max`. Map: `{ off: "none", xhigh: "max", max: "max" }`, so `xhigh`
sends the value the gateway actually applies.

## D-99-07 — a model that cannot stop reasoning maps `off` to the applied level

`gpt-6.1-sol` and `gpt-6-astra`: `{ off: "low", xhigh: "xhigh", max: "xhigh" }`
— the card applies `none` as `low` and `max` as `xhigh`. `gpt-6.1-terra` maps
`{ off: "none", xhigh: "xhigh", max: "xhigh" }` because it really can stop
reasoning. This follows the GLM precedent (`off: "minimal"`).

## D-99-08 — one new provenance source id, `docs-99`

The seven cards were checked 2026-12-11, two days after the newest existing id
(`docs` = checked 2026-12-04). Rather than restate a later date inside an older
citation, the facts layer gains `docs-99`; every cell it sources is dated and
URL-anchored, and the existing `docs`/`docs-reasoning`/`docs-cross-model` ids are
untouched so no past declaration's provenance silently changes meaning.

## Path-protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-99-seven-new-models.test.ts | P1 | 2026-12-11 | execute-phase | The corpus was written in this same unit (P1) and one assertion contradicted the frozen decision D-99-07: it expected `max` on gpt-6.1-terra to reach the wire as `max`, while the card says the gateway applies `max` as `xhigh` and D-99-07 maps it there. The expectation was corrected to the frozen behaviour and the test renamed to state it ("applies max as xhigh"). No assertion was relaxed, deleted or skipped; the rename makes the wire test say what it checks. Same commit as the implementation it exercises.
justification | test/issue-99-advisories-a1-a2.test.ts | P1 | 2026-12-11 | execute-phase | The advisory corpus is authored in this same unit (P7, the A1/A2 fold). Its first draft asserted the `minimal` projection for five PRE-EXISTING entries too (mimo-v2.6-flash, hy4, qwen3.6, gemma4, qwen4-35b-a3b). The frozen scope of A1 as recorded in the external-verify receipt is the seven models this unit catalogued; forcing those five to move would mean editing models outside the unit on contradictory or unrelated provenance (hy4's card states both that it always reasons and that aliases are mapped). The corpus is therefore narrowed to the seven plus the two identity cards, and the out-of-scope gap is named in the file header and left to a separate decision. No shipped assertion was relaxed: every assertion kept is stronger or equal, nothing was skipped, and the narrowed corpus was RED before the implementation (3 failing groups: wire, map data, note prose).
```
