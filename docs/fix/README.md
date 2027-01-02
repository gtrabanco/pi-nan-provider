# Fix index — @gtrabanco/pi-nan-provider

Tracked `parity-monitor` and fix waves route through `runner unit-route --fix <n>`. The table is the router's own index (shape: `| [#N](url) | Topic | Status | Summary |`).

## Fixes

| [#148](https://github.com/gtrabanco/pi-nan-provider/issues/148) | pi-provider-core-1-12-3-parity | verified | pi-provider-core 1.12.3 parity — the measured wave: both consumed barrels grow 456 → 469 exports (13 live canonical names, zero removals), every legacy name this repo imports stays exported and identity-true, so no `src/` line moves; the pin stays 1.12.2 (D-148-2/D-148-6). Plus the #147 duplicate-wave close. |

## Passive records

| id                                                                                                   | tier    | paths                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| [2027-01-02-148-core-1-12-3-delta-measured](../passive/2027-01-02-148-core-1-12-3-delta-measured.md) | passive | `docs/fix/148-pi-provider-core-1-12-3/SPEC.md`, `docs/fix/148-pi-provider-core-1-12-3/decisions.md` |
