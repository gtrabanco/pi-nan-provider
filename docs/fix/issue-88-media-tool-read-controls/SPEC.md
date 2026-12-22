# Issue #88 — `nan_stt` read controls (isFile, 25 MB cap, audio sniff, scope) + `NAN_BASE_URL` https-only

https://github.com/gtrabanco/pi-nan-provider/issues/88

Baseline: `main` @ `8992730` (tree clean), `package.json` **1.9.2** — published
(`npm view @gtrabanco/pi-nan-provider versions` ends at `1.9.2`), so the next
unpublished patch is **1.9.3** (S12). `devDependencies` pi-ai / pi-coding-agent
**1.9.0**, Bun 1.4.6 / Node 26.13.0. Baseline gates on that tree: `bun test` →
**797 pass / 0 fail / 4547 expect / 61 files** (3.03 s at host load 4.16);
`bun run typecheck` → exit 0 (PE-001). Branch `fix/88-media-tool-read-controls`
(the four run-1 units land as separate PRs in any order, S15).

Security unit: audit run-1 finding `media-nanstt-arbitrary-file-read-exfil`
(**HIGH**, issue #88 §Contexto). Every behaviour below is a control, so each one
is proven by a failing check written before the implementation (§2 of the
applying workflow: frozen-failure corpus first).

## Verbatim request (frozen)

- **S1** — owner instruction: `"Apply to this repository: issue #88"`; issue
  title: `nan_stt: controles de lectura (isFile, tope 25 MB, sniff de audio, alcance) + NAN_BASE_URL https-only [audit run-1 · HIGH]`
- **S2** — issue §Tareas, bullet 1 (verbatim): `**Tests primero** (regla del
repo; justificar en test/decisions.md): fichero con formato de clave rechazado
sin gastar red; >25 MiB rechazado; fichero no regular rechazado; ruta relativa
rechazada; http:// en NAN_BASE_URL rechazado con la validación activa.`
- **S3** — bullet 2: `nanStt: gate statSync(file).isFile(); tope de subida de
25 MiB (el texto de la propia tool lo declara) con error explícito ANTES de
leer; sniff de contenedor de audio por magic bytes (espejo de
sniffImageMimeType en src/images.ts); prohibir rutas relativas (el schema
promete absolutas).`
- **S4** — bullet 3: `Alcance de lectura: encajar file en una raíz documentada
(cwd de la sesión) con resolve + chequeo de prefijo, espejando
resolveOutputPath. Sin variable de entorno nueva (mantener el alcance PATCH;
un knob nuevo viajaría en el siguiente MINOR alineado con pi).`
- **S5** — bullet 4: `NAN_BASE_URL: validar en cada request — solo https:// (o
loopback explícito para tests locales); rechazar el downgrade silencioso a
http.`
- **S6** — bullet 5: `AbortSignal: propagar la señal de pi hasta nanRequest y
honrar options.timeoutMs (observado: un timeout explícito de 300 ms fue
ignorado y la espera fue de 180 s sin cancel del usuario).`
- **S7** — bullet 6: `Caps de texto remoto: cuerpos de error y textos de éxito
de las media tools limitados a 8 KiB (medido: un 429 con body de 500 KB entró
íntegro al transcript vía errorResult; nanRerank copia el texto del documento
sin tope — 400 KB observados).`
- **S8** — bullet 7: `Nombre de fichero TTS por defecto: derivarlo de un hash
corto del texto (hoy los primeros 60 caracteres hablados aterrizan como nombre
de fichero grupo/world-readable con substrings ASCII del prompt) y escribir
con mode 0640.`
- **S9** — bullet 8: `ToolAnnotations en las cinco tools (readOnlyHint para
stt/embed/rerank/voices; destructiveHint: false para tts) — la superficie ya
existe en pi 1.9.0 y hoy ninguna lo declara.`
- **S10** — bullet 9: `Actualizar la descripción de la tool nan_stt para que
declare el alcance real de lectura, no solo "audio".`
- **S11** — bullet 10: `READMEs EN/ES espejados: filas nuevas/actualizadas en la
tabla de Features y en la sección de media tools.`
- **S12** — bullet 11: `Bump de versión en el mismo PR (al fusionar, tomar el
siguiente patch no publicado — los 4 PR de run-1 pueden llegar en cualquier
orden).`
- **S13** — issue §Criterios de aceptación 1: `nan_stt ya no puede subir bytes
de un fichero que no pase isFile + tope + sniff, y el Bearer jamás viaja por
http plano.`
- **S14** — §Criterios de aceptación 2: `bun test ≤ 5 s, bun run typecheck
limpio; suites #85/compat intactas; cero red en los tests (fetch inyectado o
loopback local).`
- **S15** — §Blocked-by: `Blocked-by: ninguno — archivos disjuntos con el resto
de issues de run-1, totalmente paralelizable.`

The issue's own §Contexto supplies the frozen reproducers the corpus must
reproduce (S2, S13): a file whose content starts `BEGIN OPENSSH PRIVATE KEY` and
a 6 MiB file were read whole and uploaded (52 ms); a relative path resolved
against the cwd and was uploaded; the Bearer travelled over plain `http` with no
downgrade rejection; a 429 with a 500 KB body entered the transcript whole
through `errorResult`; `nanRerank` copied 400 KB of document text; an explicit
300 ms timeout was ignored and the wait was 180 s.

## Acceptance criteria

Frozen at cut. Each row names the check that proves it; a criterion with no
proving check is not frozen.

| id  | S#       | Criterion                                                                                                                                                                   | Check                                                                                                                                                                |
| :-- | :------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S2       | The corpus exists **before** the implementation and its failing cases are the issue's reproducers (key-shaped file, >25 MiB, non-regular, relative path, plain-`http` base) | `bun test test/issue-88-media-tool-read-controls.test.ts` on the pre-change tree fails on those five groups; the justification row is present in `test/decisions.md` |
| C2  | S3, S13  | `nanStt` uploads only a regular file whose leading bytes are a recognised audio container, ≤25 MiB, reached through an absolute path                                        | `bun test test/issue-88-media-tool-read-controls.test.ts` exits 0 (read-gate group: `isFile`, cap-before-read, sniff, absolute)                                      |
| C3  | S4, S13  | The read path is confined to the session working directory (`process.cwd()`), with `..` and symlink escapes rejected and **no new environment variable**                    | the scope group exits 0; `rg -c "NAN_READ" src/` prints nothing (exit 1)                                                                                             |
| C4  | S5, S13  | Every request validates its base URL: `https:` accepted, plain `http:` accepted only for a loopback host, anything else rejected before the transport is called             | the base-URL group exits 0; the injected transport records `0` calls on the rejected cases                                                                           |
| C5  | S6       | pi's abort signal reaches `nanRequest` and the request timeout still fires when a caller signal is present                                                                  | the abort group exits 0 (timeout with a live caller signal, caller abort surfaced as an abort, pre-aborted signal sends nothing)                                     |
| C6  | S7       | Error bodies and tool success texts cannot exceed 8 KiB in the transcript                                                                                                   | the text-cap group exits 0 (500 KB 429 body, 400 KB rerank document, oversized verbose transcript); the error body is read bounded                                   |
| C7  | S8       | The default TTS output name derives from a short hash of the text, never from the prompt, and the file is written `0640`                                                    | the TTS group exits 0 (no prompt words in the name, collision suffix, `statSync().mode & 0o777 === 0o640`)                                                           |
| C8  | S9       | All five tools declare `ToolAnnotations`: `readOnlyHint: true` on stt/embed/rerank/voices, `destructiveHint: false` on tts                                                  | the annotations group exits 0; `rg -c "annotations:" src/nan-tool-defs.ts` prints `5`                                                                                |
| C9  | S10      | The `nan_stt` description and its `file` parameter declare the real read scope (absolute, inside the session directory, regular audio file ≤25 MB)                          | the description group exits 0 (`rg -c "absolute" src/nan-tool-defs.ts` matches)                                                                                      |
| C10 | S14      | The #85 media-tool suite and `test/compat.test.ts` still pass; no test touches the network                                                                                  | `bun test test/issue-85-native-media-tools.test.ts test/compat.test.ts` exits 0; `bun test` exits 0 with 0 fail                                                      |
| C11 | S11, S12 | Both READMEs document the new read contract and the https-only base URL; `package.json` is `1.9.3` and `CHANGELOG.md` carries the entry                                     | `rg -c "1.9.3" package.json README.md README.es.md CHANGELOG.md` matches all four; README heading parity diff exits 0                                                |
| C12 | S14      | The declared gates are clean and inside the suite budget                                                                                                                    | `bun test` exits 0 in ≤5 s with 0 fail; `bun run typecheck` exits 0                                                                                                  |

## Scope notes

- **D-88-01 — the read root is `process.cwd()`, resolved on both sides of the
  comparison.** `resolve()` normalizes `..`, then `realpathSync` resolves
  symlinks on the root **and** on the target before the prefix test, so a symlink
  planted inside the session directory cannot re-point the read outside it. The
  lexical check stays first (it rejects `..` before touching the filesystem).
  No environment variable is added (S4): the extension never passes a root, so
  the tool always reads under the session directory.
- **D-88-02 — the size cap comes before the read, the sniff after it.** The cap
  is a `statSync` size comparison (S3: "error explícito ANTES de leer"), the
  sniff needs bytes, so it runs on the buffer that was already read and bounded.
  A file that passes the size gate and fails the sniff has been read but never
  uploaded — the network is what the control protects (S13), and the key-shaped
  reproducer is rejected exactly there.
- **D-88-03 — the 8 KiB cap is applied at the transcript boundary, not inside
  every runtime.** `nan-tool-defs.ts` is the only place whose output reaches the
  conversation (`wrapResult`, `errorResult`), so the cap lives there and the
  runtimes keep returning what the API sent. The error body is additionally read
  bounded in `nanRequest` (the gateway may send 500 KB and nothing needs it in
  memory).
- **D-88-04 — the truncation notice is inside the budget, not on top of it.**
  The cap returns at most `MAX_REMOTE_TEXT_BYTES` total, suffix included, so the
  ceiling is a real ceiling and not "8 KiB plus a marker".
- **D-88-05 — `http:` survives for loopback only** (`localhost`, `127.0.0.0/8`,
  `::1`). That is what S5 allows ("loopback explícito para tests locales"); every
  other plain-`http` host is a hard error, never a silent downgrade.
- **D-88-06 — the timeout and the caller signal are both wired.** Today
  `options.signal ?? controller.signal` hands the transport the caller's signal
  and silently drops the timer. The controller becomes the single signal the
  transport sees; the caller's abort forwards into it and is reported as an abort
  (not as a timeout), so a cancelled turn is never mislabelled as a slow gateway.
- **D-88-07 — the default TTS name is `tts-<12 hex of sha256(text)>`.** The
  60-character `safeName` of the prompt (S8's leak) is gone; an explicit
  `outputName` still wins and still goes through `safeName`. The write adds
  `mode: 0o640` and keeps the `wx` flag.
- **D-88-08 — audio containers recognised by magic bytes**: WAV (`RIFF`+`WAVE`),
  MP3/AAC-ADTS (frame sync or `ID3`), OGG (`OggS`), FLAC (`fLaC`), MP4/M4A
  (`ftyp` at offset 4), Matroska/WebM (`1A 45 DF A3`), AIFF (`FORM`+`AIFF`/`AIFC`),
  CAF (`caff`), AMR (`#!AMR`), AU (`.snd`). A file that matches none is rejected
  by name, which is how a private key, a config file or an image is refused.
- **D-88-09 — two `test/issue-85-native-media-tools.test.ts` fixtures change,
  and the reason is the new contract, not the test.** (a) The suite now `chdir`s
  into its temp output dir so its STT fixtures are inside the read root; (b) the
  STT fixture bytes become a real WAV header, because `"RIFFfake"` is not an
  audio container; (c) the TTS case passes `outputName`, which keeps its wire
  assertion intact while S8's hashed default is pinned by the #88 suite. Each is
  recorded in `test/decisions.md`.
- **D-88-11 — the read gate is path-based, not descriptor-based, and that
  residual race is stated rather than hidden.** `resolveReadFile` resolves,
  stats and re-checks the target, then `nanStt` opens the _real_ path with
  `readFileSync`; a local process able to swap that path for a symlink in the
  microseconds between the check and the open could still redirect the read.
  Closing it needs an `O_NOFOLLOW` descriptor plus `fstat`, which changes the
  read to a streaming one for no benefit against this unit's threat model (a
  model-chosen path, not a local attacker racing the agent). Recorded so a
  future reviewer does not read the control as stronger than it is.
- **D-88-10 — unrequested hardening is not added.** No new MIME type on the
  multipart part, no `openWorldHint`, no retry, no config knob, no second
  container-allowlist switch: S5–S9 name what the unit does and nothing else.

## Tasks

- **P1** — cut the corpus: `test/issue-88-media-tool-read-controls.test.ts` +
  the `test/decisions.md` row, RED on the pre-change tree (validator:
  `bun test test/issue-88-media-tool-read-controls.test.ts` exits non-zero with
  the five S2 groups failing)
- **P2** — `nan_stt` read gate: absolute path, cwd scope (lexical + realpath),
  `isFile`, 25 MiB cap before the read, audio magic-byte sniff (validator: the
  read-gate and scope groups exit 0)
- **P3** — request core: validated base URL, caller signal + timeout both wired,
  bounded error-body read (validator: base-URL and abort groups exit 0)
- **P4** — result surface: 8 KiB cap at the transcript boundary, hashed TTS
  default name, `0640` write (validator: text-cap and TTS groups exit 0)
- **P5** — declarations: `ToolAnnotations` on the five tools, `nan_stt`
  description and `file` parameter state the real scope (validator: annotations
  and description groups exit 0)
- **P6** — docs and version: README EN/ES mirrored rows, `CHANGELOG.md` `1.9.3`,
  `package.json` `1.9.3`, `AGENTS.md` bullet (validator: `rg -c "1.9.3"` matches
  the four files, parity diff exits 0)
- **P7** — whole-unit verification and the #85/compat regression pass
  (validator: `bun test` exits 0 in ≤5 s, `bun run typecheck` exits 0)

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                                                                                                                | source                                                                                                                                                      | freshness                      | affected-decision-or-obligation |
| :----- | :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------- | :------------------------------ |
| PE-001 | measurement    | Baseline gates on `8992730`: 797 pass / 0 fail / 4547 expect / 61 files in 3.03 s (host load 4.16), `bun run typecheck` exit 0, `package.json` 1.9.2, npm's newest published version is 1.9.2                                                                                                        | `bun test`, `bun run typecheck`, `bun -e 'console.log(require("./package.json").version)'`, `npm view @gtrabanco/pi-nan-provider versions`, `/proc/loadavg` | 2026-12-10 (this unit)         | O14, O15, C12                   |
| PE-002 | pinned-code    | The defect exists as reported: `nanStt` gates on `existsSync(file)` only, then `readFileSync(file)` with no size, type, magic-byte or scope check (`src/nan-tools.ts:255-262`)                                                                                                                       | `src/nan-tools.ts:243-283`                                                                                                                                  | 2026-12-10 (this tree)         | O3, O4, O5, C1                  |
| PE-003 | pinned-code    | `baseUrl()` returns `process.env.NAN_BASE_URL?.trim() \|\| DEFAULT_NAN_BASE_URL` unvalidated (`src/nan-tools.ts:38-40`), so any scheme reaches the transport                                                                                                                                         | `src/nan-tools.ts:38-40`                                                                                                                                    | 2026-12-10 (this tree)         | O6, C4                          |
| PE-004 | pinned-code    | The timeout is dropped whenever a caller signal exists: `signal: options.signal ?? controller.signal` (`src/nan-tools.ts:100`) — the caller's signal replaces the timer's controller instead of being combined with it                                                                               | `src/nan-tools.ts:88-100`                                                                                                                                   | 2026-12-10 (this tree)         | O7, C5                          |
| PE-005 | pinned-code    | pi 1.9.0 hands the tool its abort signal as `execute`'s third argument (`ToolDefinition.execute(toolCallId, params, signal, onUpdate, ctx)`) and accepts `annotations?: ToolAnnotations` on the definition; `ToolAnnotations` = `readOnlyHint \| destructiveHint \| idempotentHint \| openWorldHint` | `node_modules/@earendil-works/pi-coding-agent/dist/core/extensions/types.d.ts:426-435`, `:518`, `:540`; installed version `1.9.0`                           | 2026-12-10 (installed package) | O10, O11, C8                    |
| PE-006 | pinned-code    | The success and error texts reach the conversation through the two helpers in `src/nan-tool-defs.ts` (`wrapResult`, `errorResult`) and nothing else, so one cap covers all five tools; `nanRequest` builds the error string from `response.text()` unbounded (`src/nan-tools.ts:106-108`)            | `src/nan-tool-defs.ts:26-40`, `src/nan-tools.ts:105-109`                                                                                                    | 2026-12-10 (this tree)         | O8, C6                          |
| PE-007 | pinned-code    | The TTS default name is `writeUnique(outputName \|\| text, …)`, i.e. `safeName(text).slice(0,60)` — the prompt's own words (`src/nan-tools.ts:276`); `writeUnique` writes with `flag: "wx"` and no `mode` (`src/nan-tools.ts:195-205`)                                                               | `src/nan-tools.ts:195-205`, `:276`                                                                                                                          | 2026-12-10 (this tree)         | O9, C7                          |
| PE-008 | pinned-code    | `sniffImageMimeType` (`src/images.ts:534-575`) is the shape the audio sniff mirrors: a leading-bytes table returning a label, no dependency on the payload's declared type                                                                                                                           | `src/images.ts:521-575`                                                                                                                                     | 2026-12-10 (this tree)         | O5, D-88-08                     |
| PE-009 | pinned-code    | `resolveOutputPath` is the containment pattern S4 names: `resolve()` the root, `resolve()` the candidate, then compare `resolved !== root && !resolved.startsWith(root + sep)`; it is lexical only, which is why the read side adds `realpathSync` (D-88-01)                                         | `src/nan-tools.ts:169-181`                                                                                                                                  | 2026-12-10 (this tree)         | O5, D-88-01, D-88-09            |
| PE-010 | measurement    | The two existing STT cases in `test/issue-85-native-media-tools.test.ts` write `clip.wav` into a `tmpdir()` output dir with the bytes `"RIFFfake"` and no `outputName` on the TTS case — all three are invalid under the new contract (scope, sniff, hashed default)                                 | `test/issue-85-native-media-tools.test.ts` (STT cases; `nan_tts` case)                                                                                      | 2026-12-10 (this tree)         | O4, O9, O13, D-88-09            |
| PE-011 | measurement    | No environment variable named `NAN_READ_*` (or any read-root knob) exists in the tree or in either README, so S4's "sin variable de entorno nueva" holds after the change                                                                                                                            | `rg -n "NAN_READ" src/ README.md README.es.md` → no match (exit 1)                                                                                          | 2026-12-10 (this tree)         | O5, C3                          |
| PE-012 | unknown        | Whether the gateway would accept an upload whose multipart part carries no MIME type is unchanged by this unit (the port never set one); no measurement was taken and none is needed, because S7–S9 do not ask for a wire change. Owner: this unit                                                   | no local run; the 1.5.0 community server behaved this way and the #85 wire tests pin the form fields                                                        | 2026-12-10                     | D-88-10                         |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phases: `P1` corpus, `P2` read gate, `P3` request core, `P4` result surface,
`P5` declarations, `P6` docs+version, `P7` verification. Task order is
dependency-topological: the corpus (P1) precedes every control it pins, and the
regression pass (P7) closes after docs (P6) because the suite reads the README
claims in some cases.

| obligation-id | authority-source        | affected-use-case-or-invariant                                                                                                                                     | phase | task | implementation-owner                                                                                    | validator                                                                                                                                                                                                                         | required-evidence       | status   |
| :------------ | :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :--- | :------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- | :------- |
| O1            | S2, S13                 | The corpus reproduces the five reproducers the issue lists and is RED on the pre-change tree                                                                       | P1    | T1   | `test/issue-88-media-tool-read-controls.test.ts`                                                        | `bun test test/issue-88-media-tool-read-controls.test.ts` on `8992730` exits non-zero, failing the key-file / >25 MiB / non-regular / relative-path / plain-http cases                                                            | `## Evidence` row (O1)  | verified |
| O2            | S2                      | The corpus is justified where the repo requires it                                                                                                                 | P1    | T1   | `test/decisions.md`                                                                                     | `rg -c "issue-88-media-tool-read-controls" test/decisions.md` prints `1`                                                                                                                                                          | `## Evidence` row (O2)  | verified |
| O3            | S3, S13, PE-002         | A key-shaped file inside the read root is rejected by the audio sniff, with **zero** transport calls                                                               | P2    | T2   | `src/nan-tools.ts` (`nanStt`)                                                                           | `bun test test/issue-88-media-tool-read-controls.test.ts -t "key-shaped"` exits 0 and the case records `0` fetch calls                                                                                                            | `## Evidence` row (O3)  | verified |
| O4            | S3, S13, PE-002, PE-010 | A file above 25 MiB is rejected before its bytes are read, and a non-regular entry (directory) is rejected                                                         | P2    | T2   | `src/nan-tools.ts` (`nanStt`)                                                                           | scope/read-gate group exits 0: the >25 MiB case asserts the size message and `0` fetch calls; the directory case asserts the `isFile` message                                                                                     | `## Evidence` row (O4)  | verified |
| O5            | S4, S13, PE-009, PE-011 | The read path is confined to `process.cwd()`: relative paths rejected, `..` escapes rejected, symlink escapes rejected via `realpath`, no new environment variable | P2    | T2   | `src/nan-tools.ts` (`resolveReadFile`)                                                                  | scope group exits 0 (relative, outside-root, symlink-escape, in-root-accepted cases); `rg -c "NAN_READ" src/` prints nothing (exit 1)                                                                                             | `## Evidence` row (O5)  | verified |
| O6            | S5, S13, PE-003         | Every request validates its base URL: `https:` accepted, plain `http:` only for loopback, anything else rejected before the transport is called                    | P3    | T3   | `src/nan-tools.ts` (`nanBaseUrl`)                                                                       | base-URL group exits 0 (default https, https override, `http://localhost` and `http://127.0.0.1` allowed, `http://example.com` / `ftp://` / malformed rejected with `0` transport calls)                                          | `## Evidence` row (O6)  | verified |
| O7            | S6, PE-004              | `options.timeoutMs` fires even when a caller signal is present, and a caller abort is reported as an abort, never as a timeout                                     | P3    | T3   | `src/nan-tools.ts` (`nanRequest`)                                                                       | abort group exits 0: timeout-with-caller-signal rejects with the timeout message in <2 s; caller abort rejects with the abort message; a pre-aborted signal sends `0` requests                                                    | `## Evidence` row (O7)  | verified |
| O8            | S7, PE-006              | Error bodies and success texts cannot exceed 8 KiB in the transcript, and the error body is read bounded                                                           | P4    | T4   | `src/nan-tools.ts` (`capText`, `readBoundedText`), `src/nan-tool-defs.ts` (`wrapResult`, `errorResult`) | text-cap group exits 0: 500 KB 429 → `Buffer.byteLength ≤ 8192` with the truncation marker; 400 KB rerank document and oversized verbose transcript → ≤ 8192                                                                      | `## Evidence` row (O8)  | verified |
| O9            | S8, PE-007, PE-010      | A default TTS write is named `tts-<12 hex>`, carries no prompt text, keeps collision suffixing, and lands `0640`                                                   | P4    | T4   | `src/nan-tools.ts` (`nanTts`, `writeUnique`)                                                            | TTS group exits 0: name matches `/^tts-[0-9a-f]{12}\.mp3$/`, second call gets `-2`, `statSync().mode & 0o777` is `0o640`                                                                                                          | `## Evidence` row (O9)  | verified |
| O10           | S9, PE-005              | All five tools declare `ToolAnnotations`: `readOnlyHint: true` on stt/embed/rerank/voices, `destructiveHint: false` on tts                                         | P5    | T5   | `src/nan-tool-defs.ts`                                                                                  | annotations group exits 0; `rg -c "annotations:" src/nan-tool-defs.ts` prints `5`                                                                                                                                                 | `## Evidence` row (O10) | verified |
| O11           | S10, PE-005             | The `nan_stt` description and its `file` parameter describe the real read scope: absolute, inside the session directory, regular file, audio container, ≤25 MiB    | P5    | T5   | `src/nan-tool-defs.ts`                                                                                  | description group exits 0 (description and parameter text assert absolute + session + 25 + container)                                                                                                                             | `## Evidence` row (O11) | verified |
| O12           | S11                     | Both READMEs are mirrored: the media-tool rows carry the read contract and the https-only base URL, and the heading levels stay identical                          | P6    | T6   | `README.md`, `README.es.md`                                                                             | `rg -c "25 MB\|25 MiB" README.md README.es.md` matches both; `rg -c "https-only\|solo https\|solo \`https://\`" README.md README.es.md`matches both;`diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 | `## Evidence` row (O12) | verified |
| O13           | S14, PE-010             | The #85 media-tool suite and `test/compat.test.ts` still pass, and the two forced fixture updates are recorded                                                     | P7    | T7   | `test/issue-85-native-media-tools.test.ts`, `test/compat.test.ts`                                       | `bun test test/issue-85-native-media-tools.test.ts test/compat.test.ts` exits 0 with 0 fail; `rg -c "issue #88" test/decisions.md` prints `1`                                                                                     | `## Evidence` row (O13) | verified |
| O14           | S12, PE-001             | The version moves to the next unpublished patch, `1.9.3`, with its `CHANGELOG.md` entry and the README badges                                                      | P6    | T6   | `package.json`, `CHANGELOG.md`, `README.md`, `README.es.md`                                             | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3`; `rg -c "1.9.3" CHANGELOG.md README.md README.es.md` matches all three                                                                                   | `## Evidence` row (O14) | verified |
| O15           | S14, PE-001             | Both deterministic gates are clean and the suite stays inside the 5 s budget; no test reaches the network                                                          | P7    | T7   | none (constraint)                                                                                       | `bun test` exits 0 with 0 fail in ≤5 s (reported wall time); `bun run typecheck` exits 0                                                                                                                                          | `## Evidence` row (O15) | verified |
| O16           | S15, S1                 | Files stay disjoint from the other run-1 units, and the `AGENTS.md` internals record gains the durable fact                                                        | P6    | T6   | `AGENTS.md`                                                                                             | `git diff --name-only main...HEAD` lists none of `src/nan-tool-defs.ts`-external run-1 surfaces (`/nan-usage`, debug report, images); `rg -c "issue #88" AGENTS.md` prints `1`                                                    | `## Evidence` row (O16) | verified |

## Evidence

| date       | work                               | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | checks |
| :--------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-10 | baseline (pre-change)              | `8992730`, tree clean: `bun test` → **797 pass / 0 fail / 4547 expect / 61 files** (3.03 s at host load 4.16); `bun run typecheck` → exit 0; `package.json` 1.9.2; npm newest 1.9.2                                                                                                                                                                                                                                                                                                                               | ok     |
| 2026-12-10 | O1 — RED corpus                    | `bun test test/issue-88-media-tool-read-controls.test.ts` on the unmodified tree → **9 pass / 26 fail / 35 tests**; the 26 failures are the S2 reproducers (key-shaped file, >25 MiB, non-regular, relative path, plain `http`, abort/timeout, caps, TTS name/mode, annotations, description) and the 9 passes are the previous-behaviour pins                                                                                                                                                                    | ok     |
| 2026-12-10 | §3 fixtures before the real tree   | The magic-byte table, the `realpath` containment and the byte-budget cap were built and run in `mktemp -d` scratch first (`wav/mp3/aac-adts/ogg/flac/m4a/webm/aiff/caf/amr/au` recognised, key/PDF/PNG/`RIFFfake` refused, `..` and symlink escapes refused, `capText` ≤ 8192 with no replacement char at every size from 1 to 512 000 bytes). The live tree changed only after the fixture pass; scratch removed                                                                                                 | ok     |
| 2026-12-10 | O3/O4/O5 — read gate + scope       | read-gate and scope groups green: key-shaped → audio-container refusal with `0` fetch calls; 25 MiB + 1 → the cap named with `0` calls; exactly 25 MiB → `1` call (the cap is inclusive); directory → the `isFile` message; relative / outside-root / `..` / symlink-escape → refused with `0` calls; in-root wav → `1` call with filename `clip.wav`; `rg -c "NAN_READ" src/` → no match (exit 1)                                                                                                                | ok     |
| 2026-12-10 | O6 — base URL                      | base-URL group green (7 cases): default `https://api.nan.builders/v1/models`; https override with a trailing slash normalised to `/v2/models`; `http://localhost:9999` and `http://127.0.0.1:9999` accepted; `http://api.nan.builders/v1`, `ftp://…` and a scheme-less value rejected with `0` transport calls                                                                                                                                                                                                    | ok     |
| 2026-12-10 | O7 — abort + timeout               | abort group green (4 cases): a 60 ms `timeoutMs` fires in <1500 ms while a caller signal stays live (RED before: no outcome within 1500 ms); a caller abort reports `was aborted`, never "timed out"; a pre-aborted caller signal sends `0` requests; the tool wrapper forwards pi's signal (RED before: no outcome within 1500 ms)                                                                                                                                                                               | ok     |
| 2026-12-10 | O8 — remote text caps              | text-cap group green: a 512 000-byte `429` body arrives as a message ≤ 8192 bytes with the `truncated` marker; a 400 KB reranker document and a 400 KB+ verbose transcript are capped at the tool boundary; a small transcript comes back untouched                                                                                                                                                                                                                                                               | ok     |
| 2026-12-10 | O9 — TTS name + mode               | TTS group green: default name matches `/^tts-[0-9a-f]{12}\.mp3$/` with no prompt word in it; the same text twice yields `-2`; an explicit `outputName` still wins; the written file's `mode & 0o777` is `0o640`                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-10 | O10/O11 — declarations             | annotations group green (`{readOnlyHint:true}` on stt/embed/rerank/voices, `{destructiveHint:false}` on tts); description group green (absolute + session + 25 + container names in the description, absolute + 25 in the `file` parameter); `rg -c "annotations:" src/nan-tool-defs.ts` → `5`                                                                                                                                                                                                                    | ok     |
| 2026-12-10 | §6 differential vs the base commit | A probe importing both trees (`git archive 8992730` + a `node_modules` symlink vs the working tree) prints **identical** receipts for every untouched behaviour: the `safeName` matrix, `writeUnique` collision sequence, the TTS wire body + headers + explicit-name text, the STT multipart field set/ordering, embed summary, rerank line format, voices text, JSON request, a small 401 body, the no-key error and the timeout-only error                                                                     | ok     |
| 2026-12-10 | O12/O14/O16 — docs + version       | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c "1.9.3" package.json README.md README.es.md CHANGELOG.md` → 1/1/1/2; `bun -e 'console.log(require("./package.json").version)'` → `1.9.3`; `rg -c "issue #88" AGENTS.md test/decisions.md` → 1/1; `git diff --name-only main...HEAD` lists only the two `src/` files, the two suites, `test/decisions.md`, the two READMEs, `CHANGELOG.md`, `package.json` and `AGENTS.md` — no `/nan-usage`, debug-report or image surface | ok     |
| 2026-12-10 | O13/O15 — gates                    | `bun test` → **832 pass / 0 fail / 4620 expect / 62 files** (3.36 s at host load 6.46); `bun run typecheck` → exit 0; `bun test test/issue-85-native-media-tools.test.ts test/compat.test.ts` → 38 pass / 0 fail / 164 expect; the 35-case #88 suite runs in 0.72 s of it, most of that the 25 MiB boundary case                                                                                                                                                                                                  | ok     |
| 2026-12-10 | Repository indexes — empty         | No roadmap and no fix index exist in this clone: `rg -l "ROADMAP\|FIX_INDEX\|fix-index" --iglob '!node_modules' -g '!bun.lock' .` matches only `docs/LOGS.md`, `docs/fix/issue-64-.../external-verify.md` and `docs/fix/issue-72-.../SPEC.md`, i.e. prose, no index file and no emitter to run. Recorded as `empty`: nothing was hand-written                                                                                                                                                                     | ok     |

## Log

- 2026-12-10 — Intent resolved from state before acting: issue #88 `OPEN`, no
  unit dir, no branch, and the reported defect present at
  `src/nan-tools.ts:243-283` (PE-002/003/004) → `proceed`. Branch
  `fix/88-media-tool-read-controls` cut from `main` @ `8992730` (S15: the four
  run-1 units land as separate PRs).
- 2026-12-10 — P0: ledgers cut (`S1..S15`, `C1..C12`, `PE-001..PE-012`,
  `O1..O16`) before the first line of code.
- 2026-12-10 — P1: corpus written first and run RED on `8992730` (9 pass /
  26 fail). The nine passes were the deliberate "previous behaviour holds"
  pins, so the corpus never only reported what it wanted to see.
- 2026-12-10 — Fixtures (applying workflow §3): the magic-byte table, the
  `realpath` containment and the byte budget were validated in `mktemp -d`
  scratch before `src/` was touched; scratch removed afterwards. No code from
  this change was executed against the live repository in a mutating way: the
  only in-tree writes during the session were the files this unit ships.
- 2026-12-10 — P2–P5: implementation in `src/nan-tools.ts` (read gate, base
  URL, abort/timeout, caps, hashed name, `0640`) and `src/nan-tool-defs.ts`
  (transcript-boundary cap, signal forwarding, annotations, description). Every
  group went green without weakening an assertion; the only test-side edits are
  the three #85 fixtures D-88-09 explains.
- 2026-12-10 — §6 differential: a probe against a `git archive` copy of
  `8992730` printed byte-identical receipts for every behaviour this unit does
  not change, so no unrequested stdout/wire difference shipped.
- 2026-12-10 — P6/P7: READMEs mirrored (parity diff exit 0), CHANGELOG
  1.9.3 Security section, `package.json` 1.9.2 → 1.9.3, `AGENTS.md` bullet.
  Gates: 832 pass / 0 fail (3.36 s), typecheck exit 0. Handed to the owner as
  the external verifier — no self-approval, no PR opened.
- 2026-12-10 — Owner instructed **"Crea la PR"**: branch pushed through the
  pre-push gate (catalog regen no drift, 832 pass / 0 fail, typecheck exit 0)
  and PR **#92** opened against `main` (`OPEN`, `MERGEABLE`, `CLEAN`, 12 files,
  +1208/−54). No CI check runs on this branch (the repo's workflows trigger on
  `main`), so the local gate above is the whole receipt.
