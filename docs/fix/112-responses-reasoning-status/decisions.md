# Decisions — fix/112-responses-reasoning-status

The unit doc (`SPEC.md`) carries the frozen intent and the verbatim request; this file
carries the path-protection records the checkpoint gate reads when a protected path
changes, plus the decisions taken while implementing. Post-freeze corrections are
recorded here, never by silently rewriting `SPEC.md`.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-112-01 | Strip `status` only from `input` items whose `type` is `"reasoning"`; leave `message`, `function_call` and every other item type byte-identical. | Strip `status` from every `input` item (issue S6 parenthetical calls it innocuous); strip from any item with `type` absent too. | S3/S5 measure that only `reasoning` rejects `status` and `message`/`function_call` accept it (HTTP 200). The narrow scope fixes the reported 400 and keeps every accepted item byte-identical, so it cannot change an existing accepted request or another provider's payload. The issue's parenthetical is permission for the broader strip, not a requirement; the minimal change wins. |
| D-112-02 | Handle the responses branch in `sanitizeOpenAICompatPayload` before the `messages` requirement: non-`messages` payloads with an `input` array get the reasoning-item strip; payloads with neither shape return unchanged. | A separate responses sanitizer wired only into the responses api map in `src/provider-factory.ts`. | The shared wrapper already runs the sanitizer on both api entries (PE-003), so one entry point covers the twins and any future responses provider with no second wiring path. The chat path (`messages` array) is checked first and untouched. |
| D-112-03 | Copy only the payload/items that change; a payload with no reasoning `status` on any `input` item is returned as-is (same object). | Always clone `{ ...payload, input: payload.input.map(...) }`. | Preserves the existing no-op contract that `test/issue-110-gpt-tools-responses.test.ts` pins (PE-005) and avoids allocating on every turn with no finding. The sanitizer's existing chat path already builds a new object only after the `messages` branch; this matches copy-on-change. |
| D-112-04 | No live probe; provenance is issue #112's own curl isolation table (2026-12-15) plus pi-ai's code-read replay path. | Spend a tiny probe (~0.1 credits) against `gpt-6.1-sol-responses` to re-confirm. | S1 allows a probe but prefers 0.1 over 100; the issue already measured the exact field matrix (200/400 table) and pi-ai's replay is code-visible. Spending 0 credits is better than 0.1 and the offline corpus reproduces the failure. |
| D-112-05 | PATCH release 1.10.3 → 1.10.4, pi stays 1.10.x. | Bump MINOR to 1.11.0. | AGENTS.md version policy: MAJOR/MINOR follow pi's release line; internal fixes are PATCH. |
| D-112-06 | Do not edit the pre-existing `test/issue-110-gpt-tools-responses.test.ts` test title/comments that call the responses sanitizer a structural no-op. | Rewrite its description and comment to say "no status in fixture". | The assertion (deep-equal on a payload with no reasoning item) remains true and green, and repo rule forbids touching tests that need no change; the code comment in `src/provider-factory.ts` that is actually wrong gets corrected. |

## Path protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-112-responses-reasoning-status.test.ts | P1 | 2026-12-15 | execute-phase | New RED corpus for issue #112, written before any src/ change: the issue's isolation table becomes the sanitizer reproducer (reasoning item with status + encrypted_content loses only status; reasoning item without status unchanged; payload not mutated), non-target items (message/function_call statuses) and top-level fields stay byte-identical, the responses wrapper strips before user onPayload, and a chat payload still sanitizes as before. No pre-existing assertion is touched, relaxed, deleted or skipped.
justification | src/openai-compat-sanitizer.ts | P2 | 2026-12-15 | execute-phase | The file the issue scopes: responses-shaped payloads (`input` array, no `messages`) gain the `type: "reasoning"` status strip; the chat-completions path (#52/#89/#101/#110) is untouched and its existing suites stay byte-identical.
justification | src/provider-factory.ts | P2 | 2026-12-15 | execute-phase | Comment-only sync: the shared wrapper comment that called the sanitizer a structural no-op on responses payloads is now false; behavior of both api entries and their chain is unchanged.
justification | test/decisions.md | P1 | 2026-12-15 | execute-phase | New-corpus justification row for `test/issue-112-responses-reasoning-status.test.ts` (repo test-decisions contract).
justification | README.md, README.es.md | P3 | 2026-12-15 | execute-phase | Mirrored docs: the strict sanitizer row and Responses note record the reasoning-item `status` strip (#112); badges move to 1.10.4. Heading parity enforced by the checklist diff.
justification | CHANGELOG.md, package.json | P3 | 2026-12-15 | execute-phase | PATCH release 1.10.4 (D-112-05), Keep-a-Changelog entry for the #112 fix.
justification | AGENTS.md | P3 | 2026-12-15 | execute-phase | The verified-facts block records issue #112's reasoning-item status replay rule and the sanitizer's responses branch.
justification | docs/LOGS.md | P4 | 2026-12-15 | execute-phase | Session entry written directly because `.agentic-workflow/journal/` does not exist in this clone (the journal writer refuses to create it; established repo precedent, see `docs/fix/issue-101-live-capability-rows/`).
```
