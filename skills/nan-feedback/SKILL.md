---
name: nan-feedback
description: Report a broken NaN API call or model answer (malformed tool call, truncated/empty output, unexpected 4xx/5xx, broken answer, docs gap or idea) to NaN through the nan_feedback tool. Use when a NaN call behaves unexpectedly or the user asks to report a problem to NaN; never build raw requests yourself.
---

# NaN feedback

Use the `nan_feedback` tool when a call to NaN (api.nan.builders) does something it should not:

- a tool call with malformed or cut arguments,
- output that stops mid-sentence or comes back empty without a reason,
- an unexpected `4xx` or `5xx` (not a `401` from a wrong key, not a `429` you caused),
- a model answer that is clearly broken (garbage, wrong language, endless repetition),
- a docs gap or a feature idea for NaN.

Do not report your own mistakes (a wrong model id, an invalid parameter the error explains), and do not report the same problem twice in a session. One report per problem, then continue with the task.

## How to report

Call the `nan_feedback` tool with a short `description` of what happened and which call to report (for example "tool arguments cut after 40 characters on the latest failed call"). The tool selects the matching local debug turn, drafts the anonymous message, and sends it through `POST /v1/feedback` for you.

- Never compose a `curl` command or a raw feedback payload yourself; the tool owns the request and the captured request id.
- Never put API keys, tokens, passwords, emails, prompts, completions or other personal data in the description.
- If the tool returns a report id, mention it to the user when they asked for the report.
- If the tool cannot send (for example no paid plan, rate limit, or no matching turn), tell the user briefly and move on; reporting never blocks the task.
