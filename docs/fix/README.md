# Fix index — @gtrabanco/pi-nan-provider

Tracked `parity-monitor` and fix waves route through `runner unit-route --fix <n>`. The table is the router's own index (shape: `| [#N](url) | Topic | Status | Summary |`).

## Fixes

| [#148](https://github.com/gtrabanco/pi-nan-provider/issues/148) | pi-provider-core-1-12-3-parity | verified | pi-provider-core 1.12.3 re-scope (owner 2027-01-02): the pin moves to 1.12.3 and every deprecated core alias this package imports is replaced by its canonical twin (`createOpenAICompatibleProvider`/`OpenAICompatibleProviderOptions`, `OPENAI_COMPAT_API`, `fetchOpenAICompatibleModels`, `resolveProviderImageSize`/`validateProviderImageSize`, `isGenericBadRequest`, `loadProfileConfig`/`PROFILE_CONFIG_FILE`) — src/ binds zero deprecated core exports, pinned by the new regression guard `test/issue-148-no-deprecated-core-aliases.test.ts`; supersedes the measured docs-only close D-148-2/D-148-6 (pin stays 1.12.2). Plus the #147 duplicate-wave close. |

## Passive records

| id                                                                                                   | tier    | paths                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| [2027-01-02-148-core-1-12-3-delta-measured](../passive/2027-01-02-148-core-1-12-3-delta-measured.md) | passive | `docs/fix/148-pi-provider-core-1-12-3/SPEC.md`, `docs/fix/148-pi-provider-core-1-12-3/decisions.md` |
