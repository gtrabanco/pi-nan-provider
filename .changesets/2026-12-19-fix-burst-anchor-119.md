---
type: fix
issue: 119
---
Anchor the feedback burst wait to the most recent send: after five consecutive sends fewer than 10 s apart the next send waits until 10 s have passed since the latest one (EV-2026-12-19 A1), instead of a refill rate measured from the first send.
