# @gtrabanco/𝜋-nan-provider

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Built with NaN](https://nan.builders/badge/built-with-nan-compact.svg)](https://cloud.nan.builders/r/7GK06FX8)

[NaN Builders](https://cloud.nan.builders/r/7GK06FX8) proveedor de modelos + herramientas de media nativas para [pi](https://github.com/earendil-works/pi).

Registra el proveedor `nan` vía `pi.registerProvider()` usando la API OpenAI-compatible de NaN (`https://api.nan.builders/v1`), las cinco herramientas de media nativas (`nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`, `nan_voices`) con `pi.registerTool()` ([#85](https://github.com/gtrabanco/pi-nan-provider/issues/85)), la herramienta diferida `nan_feedback` con su skill fina publicada `nan-feedback` ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)), y las doce herramientas diferidas `nan_gpu_*` / comando `/nan-gpu` para NaN Dedicated GPU ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)).

> [!NOTE]
> **Requisitos:** pi **≥ 1.4.0** (rango peer `^1.4.0`). El paquete está verificado contra **pi 1.12.0 / pi-ai 1.12.0**; el floor del rango peer solo sube con los re-aligns de menor de pi.

## 🚀 Inicio Rápido

1. **Consigue tu API Key**: [Reclama tu API key de NaN aquí](https://cloud.nan.builders/r/7GK06FX8) (enlace de referidos).
2. **Instala**:
   ```bash
   pi install npm:@gtrabanco/pi-nan-provider
   ```
3. **Autentica**:
   ```bash
   export NAN_API_KEY="sk-tu-clave-aqui"
   ```
4. **Verifica**:
   ```bash
   pi --list-models nan
   ```

---

**Documentación en español** (este archivo) · [Docs in English](README.md)

## 🔑 Autenticación

`resolve()` comprueba primero la credencial almacenada y después recurre a la variable de entorno correspondiente.

| Método             | Comando / Acción               | Notas                                              |
| :----------------- | :----------------------------- | :------------------------------------------------- |
| **Var de Entorno** | `export NAN_API_KEY="..."`     | Lo más rápido para desarrollo local.               |
| **`/login`**       | `pi > /login nan`              | Persistente; se guarda en `~/.pi/agent/auth.json`. |
| **Config Manual**  | Editar `~/.pi/agent/auth.json` | Manipulación directa de JSON.                      |

Consigue una clave en la [plataforma NaN](https://cloud.nan.builders/r/7GK06FX8) (ajustes de usuario → API Keys; enlace de referidos).

## ⚙️ Configuración

### Variables de entorno

| Variable                          | Por defecto                   | Descripción                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :-------------------------------- | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NAN_API_KEY`                     | —                             | Tu clave `sk-` de NaN. Se comprueba tras la credencial almacenada (ver [Autenticación](#-autenticación)).                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `NAN_NO_ATTRIBUTION`              | —                             | `1` / `true` / `yes` / `on` elimina la cabecera de atribución `X-Pi-Provider`. Se evalúa en vivo: aplica en la siguiente petición sin reiniciar.                                                                                                                                                                                                                                                                                                                                                                                 |
| `NAN_MIDCONVO_SYSTEM`             | activo                        | `0` / `false` / `no` quita el flag de system messages intermedios; `1` / `true` / `on` lo fuerza. Se relee en cada lectura de modelos (ver [Mensajes de sistema a mitad de conversación](#-mensajes-de-sistema-a-mitad-de-conversación)).                                                                                                                                                                                                                                                                                        |
| `NAN_REASONING_BREAKER_THRESHOLD` | `2`                           | Cortes consecutivos de razonamiento-solo de un modelo antes de que el circuit breaker haga el turno no reintentable. Un entero ≥ 1 fija el punto de disparo; un valor inválido vuelve a 2; `0` / `off` desactiva el breaker y todos los cortes siguen siendo reintentables. La variable explícita gana sobre `reasoningBreakerThreshold` persistido en `<agentDir>/nan-provider.json`. El guard se aplica a los modelos registrados por este provider únicamente; el marcador `nan_truncation` es específico de la pasarela NaN. |
| `NAN_ADMISSION_MODE`              | `shadow`                      | Modo de la capa de admisión (`off` / `shadow` / `enforce`, issue #123). La variable explícita gana sobre el `admissionMode` persistido que fija `/nan-settings admission`. Shadow cuenta cada POST en una ventana de 60 s por huella de API key y registra `would_wait_ms` sin esperar; enforce espera en una cola FIFO acotada; `off` no registra ni espera nada. Un valor inválido falla de forma ruidosa antes de una petición.                                                                                               |
| `NAN_ADMISSION_RPM`               | `60`                          | Umbral de la ventana deslizante exacta por huella de API key. Entero positivo; un valor inválido falla de forma ruidosa. El sidecar de shadow registra la ventana medida para calibrar el umbral real.                                                                                                                                                                                                                                                                                                                           |
| `NAN_ADMISSION_MAX_WAIT_MS`       | `30000`                       | Tope solo-enforce de la espera FIFO. Una espera que no cabe falla antes de la petición como `admission_wait_exceeded` (nunca como un 429 falso del gateway). Entero no negativo; un valor inválido falla de forma ruidosa.                                                                                                                                                                                                                                                                                                       |
| `NAN_ADMISSION_MAX_QUEUED`        | `32`                          | Tope solo-enforce de encolados simultáneos. Un waiter de más falla antes de la petición como `admission_queue_full`. Entero positivo; un valor inválido falla de forma ruidosa.                                                                                                                                                                                                                                                                                                                                                  |
| `NAN_MEDIA_MCP`                   | —                             | Override por sesión (`0` o `false` desactiva las herramientas de media).                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `NAN_GPU_TOOLS`                   | —                             | Override por sesión (`0` o `false` desactiva las doce herramientas GPU; alias legacy `NAN_GPU_MCP`). `/nan-mcp gpu disable` persiste `gpuTools`; aplica en la siguiente carga o `/reload`.                                                                                                                                                                                                                                                                                                                                       |
| `NAN_BASE_URL`                    | `https://api.nan.builders/v1` | Base de inferencia para **todas las superficies NaN** — chat, modelos, imágenes, usage y las herramientas de media. Se valida a través de un único resolver compartido: solo `https://`, y `http://` se acepta únicamente para un host loopback (`localhost`, `127.0.0.1`, `::1`) — la clave Bearer nunca viaja por http plano. Un valor inválido falla de forma ruidosa al cargar el provider.                                                                                                                                  |

Todas las variables `NAN_*` de arriba tienen el alias genérico del motor: el nombre `NAN` se lee primero y `PI_CORE_<mismo sufijo>` solo responde cuando el `NAN` no está definido, así que un entorno existente se comporta exactamente igual (`PI_CORE_BASE_URL`, `PI_CORE_API_KEY`, `PI_CORE_MIDCONVO_SYSTEM`, `PI_CORE_NO_ATTRIBUTION`, `PI_CORE_ADMISSION_*`, `PI_CORE_MEDIA_MCP`, …) — ver [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core).

### Overrides por modelo (`models.json`)

Sobrescribe el `compat` de cualquier modelo en `~/.pi/agent/models.json` (docs de pi → Per-model Overrides); los overrides se componen por encima del proveedor registrado, y pi mezcla compat campo a campo, así que el valor por modelo gana al final sin cargarse las demás claves de compat del catálogo:

```json
{
	"providers": {
		"nan": {
			"modelOverrides": {
				"glm5.3-flash": { "compat": { "supportsFinishReason": true } },
				"some-model": { "compat": { "supportsUsageInStreaming": false } },
				"hy4": { "compat": { "supportsMidConvoSystemMessages": true } }
			}
		}
	}
}
```

Los flags que gestiona el catálogo (detalles en las secciones de abajo):

- `supportsFinishReason` — [streams truncados](#️-streams-truncados-intermitentes-auto-retry-sin-stall-silencioso). `false` restaura el antiguo stall silencioso — no recomendado.
- `supportsUsageInStreaming` — `false` hace que el sanitizer elimine `stream_options` (para un modelo que no reporta usage en streaming). Es `true` por defecto ([#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)).
- `supportsMidConvoSystemMessages` — [mensajes de sistema a mitad de conversación](#-mensajes-de-sistema-a-mitad-de-conversación).
- **Escape hatches de pi-ai 1.5.1+** (sin cambios en 1.6.0): `compat.requiresToolsWithToolHistory: true` restaura el envío de `tools: []` en conversaciones con historial de tools; `compat.requiresNonNullAssistantContent: true` envía `""` en vez de `null` en mensajes de asistente que solo llevan tool calls; `compat.promptCacheKeyMode: "disabled"` garantiza que nunca se envíe `prompt_cache_key` (el default `auto` nunca lo activa para NaN).

### Decisor de decisiones (`pi-nan-config.json`)

`qwen4-35b-a3b-decide` se registra en el provider `nan` como clasificador de pi-ai (`type: "classifier"`), nunca como modelo de chat ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)). El provider consume el contrato de catálogo de clasificadores de [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core): la fila generada se convierte a `api: "typesafe-system-one"` con `compat.imageInput: "images"` e `inputLimits.images.maxPerRequest: 8`, y la factory compartida lo registra en el mapa `classifiers` del provider. Las decisiones hacen POST a `/v1/systemone` con `{ model, state, questions }` (texto y hasta 8 imágenes inline base64); el catálogo lleva además la fila explícita de `NON_CHAT_MODEL_IDS` citando `https://nan.builders/docs/api` (comprobado 2026-12-29), y la fila viva con `mode: "decision"` mantiene el id fuera de toda superficie de chat (`getModels`, `filterModels`, overlay, served set). El `registerDeciderHooks(pi)` del core lo resuelve desde el registro del host para el prefilter de tool-calls y la decisión de compactación — sin colisión con otros providers: el clasificador de otro provider configurado sigue ganando salvo que el pin nombre `nan`.

La preferencia y el kill-switch viven en el fichero de configuración del core `pi-nan-config.json` (se busca desde el workspace hacia la raíz del sistema, luego en el directorio de agente de pi; el nombre deriva del perfil NaN):

```json
{
	"defaultModel": "auto",
	"router": {
		"policy": "default",
		"decider": { "provider": "nan", "model": "qwen4-35b-a3b-decide" }
	}
}
```

- **Activar (por defecto):** omitir el fichero (o `defaultModel: "auto"` con `router.policy: "default"`) deja que el core resuelva los candidatos de clasificador configurados y luego cualquier clasificador disponible; el de NaN se elige automáticamente cuando ningún otro provider aporta uno, o cuando se clava como arriba.
- **Apagarlo sin tocar código:** `router.policy: "never"` desactiva la clasificación (sin gasto del decisor) o `defaultModel: "off"` deja de recomendar el modelo del router.
- **Clavar otro decisor:** `router.decider: { "provider": "<otro-provider>", "model": "<classifier-id>" }` (por ejemplo un clasificador qdiv0/`clef-2` en ese host).
- **Visible en `/nan-settings`:** la salida de estado imprime el provider/modelo efectivo del decisor, la política del router, `defaultModel` y la ruta del fichero de configuración resuelto. Facturación: `/v1/systemone` factura la entrada a 12 créditos/M y la salida a 0 (`/v1/decisions` reporta además 1,2 créditos/M de entrada cacheada); `NAN_MODEL_FACTS["qwen4-35b-a3b-decide"]` registra los hechos. Los overrides de entorno siguen el patrón del core (`NAN_*` primero, `PI_CORE_*` como respaldo) para toda familia de entorno del provider.

## ✨ Funciones

| Área                                            | Qué obtienes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Catálogo de modelos en dos capas**            | Fallback generado en build-time (pi arranca aunque no haya red) fusionado con la lista en vivo `GET /v1/models`; después `filterModels` oculta lo que tu clave no pueda usar. La fila en vivo es ahora una fila de capacidades completa — `display_name`, `reasoning_effort_levels` y todos los flags `supports_*` —, así que un modelo que NaN lance mañana llega con su razonamiento, visión, escalera de esfuerzo y un `thinkingLevelMap` derivado reales, sin sacar una release del paquete ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). Un flag que el endpoint omite o envía como `null` queda _sin medir_, nunca `false`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Overlay de catálogo en tiempo de lectura**    | Los datos de capacidad se reaplican desde el catálogo generado en cada lectura de `getModels()` / `getAllModels()`, así que un `models-store.json` escrito por una versión anterior del paquete no puede eclipsarlos ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) ni volver a registrar ids no-chat como modelos de chat ([#32](https://github.com/gtrabanco/pi-nan-provider/issues/32)). La store decide _qué_ ids existen; el catálogo generado decide _qué pueden hacer_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Guardia de endpoints no-chat**                | `NON_CHAT_MODEL_IDS` mantiene los ids de embedding / rerank / TTS / STT / imagen / vídeo fuera del selector de chat de pi, y el `mode` del propio endpoint clasifica los ids que la constante aún no conoce — `image_generation` y `video_generation` incluidos, así que un modelo de imagen o vídeo nuevo nunca puede aparecer como chat ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Superficie de herramientas por endpoint**     | El `function_calling_endpoints` de la fila en vivo decide si un modelo de chat puede llevar herramientas del cliente: un modelo que solo lista `/v1/responses` (`gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.1-terra`) se sirve sin `tools` en vez de responder `400 param=tools`, y `NAN_MODEL_FACTS[id].toolCalling` registra la distinción — con una condición documentada: `gpt-6.1-terra` acepta function tools de chat **exactamente con `reasoning_effort: none`** (sus sondas en vivo del 2026-12-15), así que sus `tools` viajan con ese effort y se quitan en cualquier otro ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). Una fila que omite el endpoint de chat mantiene el borrado incondicional (`gpt-6.1-sol`, `gpt-6-astra`, ids responses-only sin catálogo). Cuando la wire no publica lista de endpoints (catálogo cacheado o fila silenciosa), los pins del catálogo responden para los ids medidos — `gpt-6.1-terra` (`drop-unless-effort-none`), `gpt-6.1-sol`/`gpt-6-astra` (`drop`) — mientras que los ids sin medir conservan sus herramientas ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)). La misma precedencia hace que un `reasoning`, `input`, flag de mid-conversación o escalera de esfuerzo presente en la wire gane sobre el snapshot, mientras que una celda `null`/ausente nunca pisa el catálogo ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101), addendum 2026-12-14).                                                                                                            |
| **Gemelos de transporte Responses**             | Cuatro entradas del catálogo — `gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`, `gpt-6-astra-responses` y `glm5.4-responses` — duplican su modelo base con `api: "openai-responses"` para que una sesión de pi pueda elegir el transporte nativo `/v1/responses` de pi-ai y usar function tools con razonamiento activo ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). Cada gemelo aparece exactamente mientras su id base sea un id vivo de `/models`, comparte sus límites, escalera y modalidades y hereda las capacidades en vivo de la fila base (su propia fila gana si NaN llega a publicar una); las entradas base de chat conservan su comportamiento (la de glm5.4 ya lleva herramientas en `/v1/chat/completions`). El `model` del payload saliente de cada gemelo se reescribe a su id base antes de salir (NaN aguas arriba solo conoce el id base; el alias con sufijo responde HTTP 403), así que la sesión elige el alias local ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Sanitizador de payloads estricto**            | Cuerpo de `/chat/completions` reescrito para cumplir [el esquema publicado de NaN](https://nan.builders/openapi.json) antes de salir de pi, sea cual sea la versión de pi-ai incluida — incluidos los ids de tool call y de resultado, de modo que una tool call fantasma emitida con `id: ""` no puede bloquear la sesión ([#52](https://github.com/gtrabanco/pi-nan-provider/issues/52)), y un id minteado nunca puede colisionar con uno que el gateway plantó en otro punto del historial ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89)). Los payloads de `/v1/responses` también se sanitizan: `status` se elimina de los ítems `type: "reasoning"` reenviados en `input` (NaN rechaza ese campo al reenviarlos con `400 Unknown parameter: 'input[N].status'`) mientras `encrypted_content` y el resto de cada ítem se conservan ([#112](https://github.com/gtrabanco/pi-nan-provider/issues/112)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Rescate de desbordamiento de contexto**       | El `400 Invalid request` genérico de NaN se reclasifica como desbordamiento cuando la petición se estima por encima de la ventana del modelo ([#3](https://github.com/gtrabanco/pi-nan-provider/issues/3)), y un `524` de caché fría por encima de `NAN_COLD_CACHE_CEILING_TOKENS` también ([#18](https://github.com/gtrabanco/pi-nan-provider/issues/18)) — pi compacta y reintenta en vez de quedarse colgado.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Reintento de streams truncados**              | `supportsFinishReason: true` convierte un stream SSE cerrado antes de `finish_reason` en un error reintentable en vez de un stall silencioso ([#2](https://github.com/gtrabanco/pi-nan-provider/issues/2)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Uso de tokens en streaming**                  | `stream_options.include_usage` activo por defecto, así que pi reporta recuentos reales de entrada/salida/razonamiento/caché ([#4](https://github.com/gtrabanco/pi-nan-provider/issues/4), [#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Controles de razonamiento**                   | `reasoningEffortValues` + `thinkingLevelMap` por modelo ([#16](https://github.com/gtrabanco/pi-nan-provider/issues/16)), el guard de stream solo-razonamiento con su circuit breaker — reintentable por defecto en los dos primeros cortes razonamiento-solo consecutivos de un modelo y no reintentable a partir del tercero, con el umbral configurable mediante `NAN_REASONING_BREAKER_THRESHOLD` o `reasoningBreakerThreshold` en `nan-provider.json` (`0` / `off` lo desactiva) y acotado a los modelos registrados por este provider ([#21](https://github.com/gtrabanco/pi-nan-provider/issues/21), [#63](https://github.com/gtrabanco/pi-nan-provider/issues/63), [#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)) — el mismo breaker cubre ahora el cierre silencioso de `/v1/responses` de NaN (SSE con HTTP 200 cerrado sin evento terminal): reintentable hasta el conteo configurado y después no reintentable con un mensaje que atribuye el fallo a la pasarela de NaN, conserva el texto original de pi-ai y lleva `cf-ray`, `attempt_n`, `duration_ms` y el `request_id`/id de llamada capturado ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)) — y el campo de tokens máximo por modelo (`qwen3.8-max` retiró su override `max_completion_tokens` con la respuesta de NaN del 2026-12-14 de que es `total`; `qwen3.8-flash` volvió a `max_tokens` tras el arreglo del gateway de NaN, [#34](https://github.com/gtrabanco/pi-nan-provider/issues/34) → [#36](https://github.com/gtrabanco/pi-nan-provider/issues/36)). |
| **Mensajes de sistema a mitad de conversación** | El `system` que pi añade a mitad del transcript se envía en su sitio en vez de doblado en el prompt inicial, lo que mantiene viva la caché de prompt de NaN ([#58](https://github.com/gtrabanco/pi-nan-provider/issues/58)); `NAN_MIDCONVO_SYSTEM` y un override por modelo en `models.json` lo apagan, y un 400 genérico causado por la forma en su sitio se dobla y se reintenta una vez.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Export de model facts**                       | `NAN_MODEL_FACTS` — una entrada congelada y tipada por modelo de chat facturado: límites, tarifas, contrato de razonamiento, protocolo de herramientas, semántica de `max_tokens`, presupuesto de pensamiento, modo de caché y clase de facturación, con un id de procedencia en cada celda ([#47](https://github.com/gtrabanco/pi-nan-provider/issues/47)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Cabecera de atribución**                      | `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>` en cada petición, eliminada con `NAN_NO_ATTRIBUTION` (y con el opt-out de telemetría de instalación de pi ≤ 1.6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Modelos de imagen nativos**                   | `flux-2-klein` y `qwen-image-2.1` registrados como modelos de pi `type: "image"`, accesibles desde codemode y extensiones, con las opciones canónicas `{ size, aspectRatio }` de pi 1.7.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Herramientas de media nativas**               | `nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`, `nan_voices` registradas con `pi.registerTool()` y schemas TypeBox ([#85](https://github.com/gtrabanco/pi-nan-provider/issues/85)), gestionadas con `/nan-mcp`. Funcionan en cualquier host donde el paquete cargue, PI WEB incluido, donde los servidores MCP no pueden conectarse. `nan_stt` solo sube un fichero de audio regular que esté dentro del directorio de sesión, de ≤25 MB, y toda petición exige una base `https://` ([#88](https://github.com/gtrabanco/pi-nan-provider/issues/88)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Herramientas GPU dedicadas**                  | Doce herramientas diferidas `nan_gpu_*` (namespace `nan_gpu`, una por paso, `outputSchema` y anotaciones) más el comando humano `/nan-gpu` sobre la CLI `nan` (≥0.2.14) con política determinista: `--max-eur` en micros enteros (≤6 decimales, sin redondeo), matriz de consentimiento de la quote, registros de aprobación humana en el directorio del agente, gate de capabilities, verificación de outcomes inciertos, precondiciones de resume/publicación e inspección segura de artefactos. `/nan-mcp gpu` controla las herramientas, `/nan-settings nanGpuShell` bloquea llamadas directas `nan gpu` por shell, y `/nan-usage` lista endpoints dedicados desde `GET /dedicated/v1/models` con un enriquecimiento opcional y silencioso de saldo/jobs por CLI ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)). Los endpoints dedicados activos también aparecen automáticamente como modelos de chat (clave personal, `base_model` como nombre, sanitizer en modo dedicado, chat por la URL habitual) — ver “Endpoints dedicados como modelos de chat” abajo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **API de media programática**                   | `nanEmbedRaw` / `nanRerankRaw` exportadas desde la raíz del paquete devuelven el payload tipado — vectores, scores y usage — a un consumidor que no es una tool call del modelo, sobre el mismo transporte `nanRequest` y fuera del gate de media, con una petición por llamada ([#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Informe de créditos**                         | `/nan-usage` muestra saldo de créditos con barra de progreso, desglose por modelo (input / cached / output en M, créditos consumidos) y periodo de facturación — todo desde `GET /v1/usage` ([#37](https://github.com/gtrabanco/pi-nan-provider/issues/37)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Motor del proveedor**                         | El motor del proveedor — el sanitizador, las guardas de stream, el clasificador de overflow, la capa de admisión, los taps de evidencia y los adaptadores de comandos de pi — es [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core) (`1.12.x`, dependencia de ejecución desde [#136](https://github.com/gtrabanco/pi-nan-provider/issues/136)). El issue [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138) cerró la retirada que #136 dejó a medias: las copias locales del motor ya no existen y lo que queda es solo la capa vendor de NaN — el catálogo generado y sus pines medidos, la tabla de imágenes, la tabla de cuotas, los envoltorios que conservan la versión de atribución de este paquete y la política propia de NaN (feedback, GPU, herramientas de media). El perfil NaN conserva los nombres históricos — sidecars `nan-*.jsonl`, ajustes `nan-provider.json` — y `NAN_*` sigue siendo la primera familia de entorno, con el alias genérico `PI_CORE_*` del core como respaldo ([#136](https://github.com/gtrabanco/pi-nan-provider/issues/136)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Evidencia de anomalías de caché**             | Captura de `cf-ray` sobre la firma repetida `id` + `created` del gateway ([#17](https://github.com/gtrabanco/pi-nan-provider/issues/17)) más el recolector determinista `/nan-debug` ([#35](https://github.com/gtrabanco/pi-nan-provider/issues/35)) con evidencia de errores por turno, el `cf-ray` de cada respuesta unido a `turns.jsonl` (S11), ventanas flexibles `--interval` ([#44](https://github.com/gtrabanco/pi-nan-provider/issues/44)) y el tap de intentos HTTP ([#49](https://github.com/gtrabanco/pi-nan-provider/issues/49)): status, cabeceras de la whitelist, reintentos invisibles (`attempt_n`), concurrencia/RPM del proceso y `payload_bytes` — el zip no lleva prompt ni tool content salvo que lo pidas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Reporte de feedback**                         | `/nan-debug --report <turn-id\|last>` compone un reporte anónimo para `POST /v1/feedback` a partir de un turno — modelo, error clasificado, status HTTP, intentos, duración y el id de llamada del gateway, nunca prompt, completion, cuerpo ni path —, imprime el JSON exacto y solo lo envía tras tu confirmación; un `403 entitlement_required` se reporta como requisito de suscripción de pago (los token packs sin suscripción no dan derecho) y nunca se reintenta; `503 busy` se reintenta una vez tras `Retry-After`; solo hay una petición en vuelo y tras cinco envíos seguidos el siguiente espera 10 s; un contador local se niega a pasar de los límites documentados de agente/humano ([#103](https://github.com/gtrabanco/pi-nan-provider/issues/103), [#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Clasificador de decisiones (System One)**     | `qwen4-35b-a3b-decide` se registra como modelo pi-ai `type: "classifier"` mediante el contrato de catálogo de clasificadores de `pi-provider-core` (`api: "typesafe-system-one"`, `compat.imageInput: "images"`, tope de 8 imágenes, `contextWindow: 262144`, coste 12/0/1,2/0 créditos/M), nunca como modelo de chat — `NON_CHAT_MODEL_IDS` y la fila viva `mode: "decision"` lo mantienen fuera de todo selector y served set de chat. El `registerDeciderHooks(pi)` del core lo resuelve para las decisiones de tool-calls/compactación por presencia en catálogo o por el pin de `pi-nan-config.json` (`router.decider`, kill-switch `router.policy: "never"` / `defaultModel: "off"`), y `/nan-settings` muestra la configuración efectiva ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Flujo de feedback determinista**              | `/nan-feedback [--yes\|--no] [qué reportar]` lee un índice compacto de turnos locales, hace una única llamada LLM acotada para elegir el turno y redactar `type` + `message`, y envía por el cliente compartido de `POST /v1/feedback`: `--yes` envía directo, `--no` solo imprime el borrador y sin flag pregunta antes; `request_id`, `model`, `client` y `reporter` salen siempre de la evidencia capturada, jamás del LLM, y se rechaza texto con aspecto de secreto. La herramienta diferida `nan_feedback` expone el mismo núcleo a los agentes (skill fina publicada `nan-feedback`: nunca compone `curl` ni payloads en bruto), y `/nan-settings feedbackModel <catalog-id\|inherit>` elige el modelo de redacción (por defecto el ilimitado `qwen4-35b-a3b`, o `inherit` para el modelo de la sesión) ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Capa de admisión in-process**                 | La capa de admisión del motor (entregada aquí desde [#123](https://github.com/gtrabanco/pi-nan-provider/issues/123), movida a `pi-provider-core` por la retirada [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138)) se sitúa entre la captura de anomalías #35 y el clasificador de desbordamiento #3/#18 y suaviza la ráfaga de 429 por minuto de NaN con una ventana deslizante exacta de 60 s por huella de API key (hash) más una cola FIFO acotada ([#123](https://github.com/gtrabanco/pi-nan-provider/issues/123)). `shadow` (por defecto) nunca espera: registra `would_wait_ms`, la clasificación throttle-vs-cuota de cada 429 real (cabeceras y texto) y si saltarse la espera fue correcto en el sidecar acotado `nan-admission-shadow.jsonl`. `enforce` espera hasta `NAN_ADMISSION_MAX_WAIT_MS` y falla con `admission_wait_exceeded` / `admission_queue_full` antes de gastar una petición; toda espera queda como `admission_wait_ms` en la fila de intento #49. Un 429 que el gateway aún devuelve llega al caller y a todos los sidecars intacto — posponer, nunca ocultar; sin reintentos ocultos, sin rotación de credenciales, alcance solo-NaN, env vars fail-loud y un off-switch explícito.                                                                                                                                                                                                                                                                                                                                        |
| **Sidecars de evidencia acotados**              | Los cinco sidecars locales (`nan-http-attempts.jsonl`, `nan-response-rays.jsonl`, `nan-mid-convo-system.jsonl`, `nan-feedback-sends.jsonl`, `nan-admission-shadow.jsonl`) compactan con una marca de agua del 10 % en vez de reescribir el fichero entero en cada registro al llegar a su tope, y la suite de tests usa su propio directorio de agente para no escribir filas falsas en `~/.pi/agent` ([#77](https://github.com/gtrabanco/pi-nan-provider/issues/77)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Integración con pi**                          | Refresco de modelos dirigido por el runtime Models de pi, overrides por modelo en `models.json` y el changelog de la extensión (`pi.changelogPath`) que pi muestra tras una actualización. La API de streaming queda ligada a la instancia de pi-ai que cargó el propio host: cuando hay un entrypoint de host, ése manda, así que una resolución anclada al host que falla detiene la carga con un error tipado que lo nombra en vez de enlazar una copia stale del árbol de la extensión ([#90](https://github.com/gtrabanco/pi-nan-provider/issues/90)); sin entrypoint, la extensión emite un aviso informativo (stdout, nunca stderr) y lee su propio árbol.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Comandos:

| Comando                                                                                                                                                                                                                                           | Propósito                                                                                                                                                                                                                                                                 |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/nan-mcp`                                                                                                                                                                                                                                        | Gestionar las herramientas de media nativas (`status` / `enable` / `disable`) y las herramientas GPU (`gpu status` / `gpu enable` / `gpu disable`)                                                                                                                        |
| `/nan-usage [1-90]`                                                                                                                                                                                                                               | Saldo de créditos con barra de uso, desglose por modelo (in / cached / out en M · créditos cr) y totales históricos                                                                                                                                                       |
| `/nan-debug [tema] [--window N] [--interval FLEX] [--out ruta] [--emit] [--include-prompts] [--include-tools] [--all]`                                                                                                                            | Paquete de evidencia reproducible y redactado para NaN; el contenido es opcional                                                                                                                                                                                          |
| `/nan-debug --report <turn-id\|last> [--type T] [--reporter human\|agent]`                                                                                                                                                                        | Compone el reporte anónimo de feedback de una llamada y lo envía a `POST /v1/feedback` tras tu confirmación                                                                                                                                                               |
| `/nan-feedback [--yes\|--no] [qué reportar]`                                                                                                                                                                                                      | Una llamada LLM acotada elige el turno local y redacta un reporte anónimo de feedback; `--yes` envía, `--no` solo imprime, sin flag confirma                                                                                                                              |
| `/nan-gpu [status] · capabilities · quote <model\|kind> [--minutes 5-120] [--spot] … · approve <quote-id> --max-eur EUR [--accept-unverified] [--accept-restricted] · show <job-id> · stop <job-id> [--inference] · download <job-id> --out PATH` | Pasos deterministas humanos sobre la CLI GPU `nan`; `approve` escribe el único registro de aprobación de gasto (quote id + tope en micros enteros + expiración + consentimientos) que `nan_gpu_launch` acepta                                                             |
| `/nan-settings [status] · /nan-settings feedbackModel <catalog-id\|inherit> · /nan-settings admission <off\|shadow\|enforce> · /nan-settings nanGpuShell <block\|allow\|status>`                                                                  | Persiste el modelo de redacción de feedback, el modo de admisión y el bloqueo de `nan gpu` por shell en `nan-provider.json` (feedback por defecto `qwen4-35b-a3b`, o `inherit` para el modelo de la sesión; admisión por defecto `shadow`; nanGpuShell por defecto allow) |

---

## ⚙️ Cómo funciona

El proveedor utiliza un **catálogo de modelos en dos capas más un overlay en tiempo de lectura** para garantizar la fiabilidad:

| Capa                                | Fuente                                                | Propósito                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| :---------------------------------- | :---------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Snapshot incluido**            | `scripts/models.generated.ts`                         | Generado offline desde `scripts/manual-overrides.ts` — la única fuente de límites, modalidades, razonamiento y compat, con la nota de procedencia de cada valor. Asegura que pi siempre pueda arrancar, incluso si la red falla. models.dev no se consulta.                                                                                                                                                                                                                                                                                           |
| **2. Fetch en vivo de `/models`**   | NaN Runtime API                                       | Obtiene los modelos que tu clave realmente puede llamar **y su fila completa de capacidades**: `mode`, `max_input_tokens`, `max_output_tokens`, `display_name`, `reasoning_effort_levels` y los flags `supports_*`. Los límites mandan sobre el snapshot; las capacidades rellenan los placeholders, así que un modelo que NaN lance hoy se usa con su ventana real y su razonamiento/visión/escalera reales sin actualizar el paquete (ver la feature de fila de capacidades más arriba). `filterModels` oculta lo que la lista en vivo no devuelve. |
| **3. Overlay en tiempo de lectura** | `withStaleCatalogOverlay` (`src/provider-factory.ts`) | Reaplica los datos de capacidad del catálogo generado en cada lectura de `getModels()` / `getAllModels()`, así que un `models-store.json` escrito por una versión anterior del paquete no puede eclipsarlos ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) ni volver a registrar ids no-chat como modelos de chat ([#32](https://github.com/gtrabanco/pi-nan-provider/issues/32)).                                                                                                                                                   |

> [!IMPORTANT]
> **Lista en vivo**: La lista en vivo es la autoridad. Desde el 2026-11-10 NaN ya no tiene modelos exclusivos por tier, así que todos los modelos del catálogo deben estar disponibles para cualquier clave; un modelo que `/models` en vivo no lista para tu clave sigue filtrándose.

Los ids no-chat que devuelve `/models` en vivo (embedding, rerank, TTS, STT, imagen, vídeo) **no se registran** como modelos de chat — el campo `mode` del propio endpoint clasifica los que lo publican, y `NON_CHAT_MODEL_IDS` de `src/fetch-models.ts` cubre el resto (los endpoints de imagen y vídeo no publican `mode`). La fusión salta sus marcadores y los coloca en un bucket observable `nonChat`; `baselineModels` también los filtra como capa defensiva, y el overlay en tiempo de lectura elimina las entradas de tipo chat cuyo id está en esa lista — un store antiguo escrito antes de #15 (issue #32) no puede resucitarlos. Esto evita que el selector de chat de pi ofrezca endpoints que no pueden servir chat (las peticiones devolverían 404).

El registro es síncrono a propósito: el catálogo de fallback está disponible al instante, y el runtime de Models de pi dirige el refresco en vivo (refresco de red en el arranque interactivo y periódico, solo caché en el registro), persistiendo el overlay entre ejecuciones.

### 🧾 Sanitizador estricto de peticiones

NaN responde HTTP 400 `Invalid request. Check your request parameters.` con cualquier cuerpo que no cumpla el esquema que publica en [nan.builders/openapi.json](https://nan.builders/openapi.json) — un esquema más estricto que lo que pi-ai emite en varios sitios. `pi-provider-core` (movido allí por la retirada [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138)) reescribe cada cuerpo saliente de `/chat/completions`, así que ninguna versión de pi-ai ni ninguna forma de conversación pueden producir una petición inválida:

- un array `content` de asistente que lleva una tool call se mueve al campo superior `tool_calls` (el `ContentPart` de NaN solo acepta `text` y `image_url`);
- tool call anunciada de tipo `function` lleva un `id` no vacío y un `function.name` no vacío — una llamada cuyo `type` no es `function` (una grammar tool) se deja intacta — y el `tool_call_id` de cada mensaje `tool` nombra la llamada que responde: una tool call fantasma emitida con `id: ""` se repara posicionalmente en lugar de bloquear la sesión con el 400 opaco de NaN ([#52](https://github.com/gtrabanco/pi-nan-provider/issues/52)). Los ids de relleno salen de la posición del mensaje, así que un historial reenviado mantiene caliente la caché de prefijo del gateway, y un id real nunca se reescribe;
- un id minteado nunca colisiona con un id que el transcript ya lleva. El algoritmo de relleno es público, así que un gateway puede plantar un id real igual al que recibiría después una llamada con id vacío; todos los ids del transcript — reales, plantados o minteados antes — se recolectan antes de la pasada de reparación, y un mint que colisionaría cede con el sufijo numérico libre más pequeño (`…-2`, `…-3`), que adopta el resultado que responde a esa llamada. El sufijo se deriva solo del id, nunca de un contador ni de aleatoriedad, así que un historial reenviado sale byte-idéntico y la caché de prefijo se mantiene caliente; un transcript sin colisión plantada se sanitiza exactamente igual que antes ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89));
- una llamada con id vacío cuyo resultado de respuesta ecoa un id real ya anunciado por otra llamada se pliega por el lado de la llamada con la misma escalera de sufijos numéricos (el `tool_call_id` real nunca se reescribe — el contrato del [#52](https://github.com/gtrabanco/pi-nan-provider/issues/52)), un id anunciado por primera vez después de la llamada no bloquea la adopción, y el resultado conserva el id ecoado, que ahora nombra la llamada anunciada que le pertenece ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89));
- se elimina `reasoning_details`, y las partes de contenido desconocidas (p. ej. `thinking`) se pliegan en una parte `text` para que el razonamiento no se pierda en silencio;
- se eliminan los campos que el esquema de NaN no lista: `store` siempre, un array `tools` vacío siempre, y `stream_options` salvo que `compat.supportsUsageInStreaming` del modelo diga que el gateway lo reporta;
- `max_completion_tokens` se renombra a `max_tokens` (el campo documentado) salvo que `compat.maxTokensField` del modelo lo desactive ([#34](https://github.com/gtrabanco/pi-nan-provider/issues/34); hoy ningún modelo del catálogo lo desactiva — `qwen3.8-max` lo usó hasta que la respuesta de NaN del 2026-12-14 lo declaró `total`, addendum de [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)).

Un hook `onPayload` suministrado por el llamante se conserva y se encadena después de la sanitización.

### 🏷️ Cabecera de atribución

Cada modelo que este paquete registra lleva una cabecera HTTP `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>`, añadida sobre las cabeceras de identidad que ya envíe pi-ai (el `User-Agent` de pi nunca se modifica). Identifica las peticiones que vienen de esta extensión de proveedor — incluida la consulta de cuota de `/nan-usage` — y se omite silenciosamente si no se puede resolver la versión del paquete. Los overrides de usuario en `models.json` que reemplacen un modelo reemplazan también sus cabeceras.

La cabecera **se puede desactivar**: `NAN_NO_ATTRIBUTION=1` (`true`, `yes` u `on` también valen) la elimina de todas las peticiones, y en pi ≤ 1.6 `enableInstallTelemetry: false` sigue haciendo lo mismo. pi 1.7 eliminó la telemetría por completo — la opción, `PI_TELEMETRY` y el informe de instalación ya no existen, y pi envía su propia atribución siempre — así que ahí el interruptor es la variable de entorno. La puerta se evalúa en vivo, así que cambiarla aplica en la siguiente petición sin reiniciar.

### 🧠 Seguridad al cambiar de modelo

Al cambiar de modelo, versiones antiguas de pi-ai reenviaban el razonamiento del modelo anterior como texto plano de asistente **sin límite de tamaño**, lo que podía desbordar la ventana de un modelo de 262K; NaN respondía con un `400 Invalid request. Check your request parameters.` genérico que parecía un bug del proveedor (seguimiento upstream: [pi-nan-provider#3](https://github.com/gtrabanco/pi-nan-provider/issues/3)). pi-ai 1.3.0 arregló esto upstream (`transformMessages` ahora descarta los bloques de thinking de otro modelo) y este paquete requiere **pi ≥ 1.4.0** (rango peer `^1.4.0`), así que el guard extension-side que lo mitigaba fue **eliminado en la versión 1.4.0 del paquete** — no hay que hacer nada, upstream lo gestiona.

Una petición puede seguir desbordando por méritos propios — tool outputs enormes, imágenes o una ventana de destino simplemente más pequeña que el contenido — y NaN responde con el mismo 400 genérico en lugar de nombrar el desbordamiento, mientras que la auto-compactación de pi no lo reconoce, así que la sesión se quedaría atascada en el techo. Por eso el proveedor **vuelve a comprobar el tamaño de la petición a la salida**: cuando llega ese 400 genérico para una petición estimada por encima de la ventana del modelo, el error se reescribe como un mensaje de context overflow que pi reconoce, de modo que compacta y reintenta en vez de bloquearse. Un 400 genérico en una petición dentro de la ventana no se toca, así que nunca se etiquetan mal errores no relacionados. Las dos rutas de rescate se mantienen separadas: un defecto de payload que provocaría el 400 — como los ids de tool call vacíos de [#52](https://github.com/gtrabanco/pi-nan-provider/issues/52) — se repara antes de que la petición salga de pi (ver el sanitizador arriba), mientras que la revisión de tamaño solo juzga cuán grande es la petición.

### ⏱️ Streams truncados intermitentes (auto-retry, sin stall silencioso)

El gateway LiteLLM de NaN cierra ocasionalmente un stream SSE **antes** de emitir el chunk final `finish_reason` (observado en `glm5.3-flash`; [issue #2](https://github.com/gtrabanco/pi-nan-provider/issues/2)). El catálogo declara `supportsFinishReason: true`, así que pi-ai lo convierte en el error `Stream ended without finish_reason` — que coincide con el patrón de errores reintentables de pi y se **reintenta automáticamente**, en vez de aceptar en silencio una respuesta a medias. Si una versión del gateway nunca manda `finish_reason`, el turno ahora falla de forma visible al agotar los reintentos.

El override que lo controla (`compat.supportsFinishReason`) está en [Overrides por modelo](#overrides-por-modelo-modelsjson).

**Uso de tokens en streaming:** `supportsUsageInStreaming` es `true` por defecto. El esquema publicado de NaN no documenta `stream_options`, pero el gateway real lo acepta y lo aplica — medido el 2026-09-16 ([#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)): dos llamadas de streaming idénticas por modelo, 0 chunks de usage sin el flag y exactamente 1 con él, en `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `gemma4` y `mimo-v2.5` (ya eliminado). Por eso pi muestra tokens reales de entrada/salida/reasoning/caché en lugar de ceros. Si un modelo resulta no devolver el usage en streaming, sobrescríbelo por modelo con `supportsUsageInStreaming: false` (ver [Overrides por modelo](#overrides-por-modelo-modelsjson)) — el sanitizer entonces elimina `stream_options` y el payload vuelve a ser estricto.

### 💬 Mensajes de sistema a mitad de conversación

pi añade un mensaje `system` al transcript cuando el prompt se amplía o cambia la definición de una tool. Que llegue a la pasarela **en su sitio** o doblado dentro del mensaje de sistema inicial lo decide un flag de compat de pi-ai (`compat.supportsMidConvoSystemMessages`); el catálogo lo declara **activo** en todos los modelos de chat que el maintainer aprobó en la issue #58 §1.

Doblar reescribe la cabecera de la petición —exactamente el prefijo sobre el que indexa la caché de prompt—, así que toda la conversación se vuelve a prellenar:

| Evidencia                                                                | Resultado                                                                                                                                                                      |
| :----------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sonda live, 2026-12-03 (`deepseek-v4-flash`, tokens de prompt cacheados) | **0/408** doblado vs **256/408** en su sitio                                                                                                                                   |
| Corpus offline, 79.948 turnos (2026-11-10 → 12-03)                       | **94,3 %** de los pares de turnos con un system message intermedio perdieron más de 5 puntos de cache hit, vs **6,3 %** del control                                            |
| Los datos de providers del propio pi-ai 1.8.0                            | activo en **13 familias** (121 entradas): anthropic, openai, openrouter, azure, github-copilot, moonshotai(-cn), kimi-coding, fireworks, opencode(-go), deepseek, openai-codex |

La misma sonda midió `mimo-v2.6-flash` como neutro (la misma caché en ambas formas) y `qwen3.6` como block-aligned (en su sitio ni mejora ni empeora a 6,4k tokens), así que ambos siguen el default de upstream. Tablas completas de la sonda: [issue #58](https://github.com/gtrabanco/pi-nan-provider/issues/58).

| Modelos                                                                                                                                                              |    Flag    | Por qué                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deepseek-v4-flash`, `glm5.3`, `glm5.3-flash`, `qwen3.6`, `qwen3.8-flash`, `qwen3.8-max`, `qwen4-35b-a3b`, `qwen4-max`, `kimi-k3.1-pro`, `mimo-v2.6-flash`, `gemma4` | ✅ activo  | Aprobados en la issue #58 §1: sondeados en vivo el 2026-12-03 para `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `mimo-v2.6-flash` y `gemma4` (en su sitio aceptado, HTTP 200, nunca peor — ganancia de caché del 62,7 % en `deepseek-v4-flash`); `qwen4-35b-a3b` sondeado en vivo el 2026-12-04 (HTTP 200, 512/624 tokens de prompt cacheados en su sitio frente a 256/624 doblado con una cabecera de ~3k caracteres, 17.152/17.318 con una de ~90k); `kimi-k3.1-pro` sigue a upstream, `glm5.3`, `qwen3.8-flash`, `qwen3.8-max` y `qwen4-max` siguen la sonda de su familia y la propiedad de superset de prefijo                                                                                                                                                                               |
| `deepseek-v4-pro`                                                                                                                                                    | ❌ apagado | pi-ai lo deja apagado a propósito mientras su hermano `deepseek-flash` lo lleva activo ([#12658](https://github.com/earendil-works/pi/issues/12658): "gets one merged leading prompt")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `hy4`, `hy4-flash`                                                                                                                                                   | ✅ activo  | **Sondeados en vivo el 2026-12-11** (advisory 3 del verify de #101, batería de la issue #58 §2): warm1/warm2 respondieron 200, y la forma IN-PLACE respondió 200 con el mismo o mejor acierto de caché de prefijo que la forma colapsada (`hy4` 1.408/1.507 cacheados en ambas; `hy4-flash` 1.024/1.507 en su sitio frente a 0 colapsado), así que el mapa `off` de `hy4` también queda medido — `reasoning_effort: none` devolvió 0 tokens de razonamiento frente a 45 con `minimal` y 48 omitiendo el parámetro. El endpoint no publicaba `supports_mid_conversation_system` para ninguno cuando se sondeó; la wire del 2026-12-14 publica `true` para ambos, así que catálogo y endpoint ya coinciden                                                                                             |
| `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`                                                  | ✅ activo  | **Sondeados en vivo el 2026-12-11** (cierre de la issue [#59](https://github.com/gtrabanco/pi-nan-provider/issues/59)): los siete aceptaron la forma IN-PLACE en tamaño reducido y, donde el backend no reportó caché a ~470 tokens, otra vez a la escala de ~5,6–7,3k que exige el reglamento de la sonda. Ganancias: `glm5.4` 448 cacheados en su sitio frente a 0 colapsado; `gpt-6.1-terra`/`gpt-6.1-sol` 5.619 frente a 0; `claude-haiku-5-5` 6.932 frente a 0. Neutros (nunca peor): `claude-sonnet-5-5`/`claude-opus-5-5` reportan 0 en ambas formas mientras el warm-up demuestra que la métrica funciona, y `gpt-6-astra` no reporta caché en ninguna forma, así que su delta queda sin medir, no neutro. El trío Claude necesita un bloque `cache_control` explícito, que la sonda incluyó |

Tres formas de cambiarlo, en el orden en que se aplican:

1. **Catálogo** (este paquete): `MANUAL_OVERRIDES` en `scripts/manual-overrides.ts` decide el valor generado — un id sin `midConvoSystemMessages` hereda el default activo, y `midConvoSystemMessages: false` lo apaga. Regenera con `bun run generate-models`.
2. **Entorno** (cualquier sesión): `NAN_MIDCONVO_SYSTEM` — `0`/`false`/`no` quita el flag, `1`/`true`/`on` lo fuerza. Se relee en cada llamada a `getModels()`/`getAllModels()`, así que aplica a la siguiente petición sin reiniciar ni republicar.
3. **`models.json`** (tu máquina): `compat: { "supportsMidConvoSystemMessages": false }`. pi mezcla compat campo a campo (`mergeCompat`), así que esto gana al final sin cargarse el resto de claves de compat.

**Si la pasarela llegara a rechazar la forma en su sitio**, el proveedor lo repara en lugar de tirar el turno: un `400 Invalid request. Check your request parameters.` de NaN sobre una petición que sí lleva system messages intermedios se dobla y se reintenta **una vez**, y el evento queda registrado en `<agentDir>/nan-mid-convo-system.jsonl` (`model`, `observed_at`, `collapsed`). Un 400 que sea plausiblemente un desbordamiento de contexto se queda con el clasificador de overflow (issue #3) —un reintento no encoge la petición— y ningún otro error se reintenta.

### 🚦 Capa de admisión

La pasarela de NaN limita por minuto; el sidecar del propio owner mostró que los 429 se agrupan en ráfagas (p90 = 63 POSTs en los 60 s previos) mientras la concurrencia era casi cero. La issue [#123](https://github.com/gtrabanco/pi-nan-provider/issues/123) añade una capa de admisión in-process en la frontera del provider — entre la captura de anomalías #35 y el clasificador de desbordamiento #3/#18 — con el contrato **posponer, nunca ocultar**:

- **Ventana deslizante exacta de 60 s por huella de API key** (prefijo SHA-256; la clave cruda nunca se guarda ni se registra). Cada POST suma a la ventana, incluidos los reintentos de pi-ai.
- **`shadow` (por defecto)**: nunca espera ni cambia una respuesta. `nan-admission-shadow.jsonl` registra el `would_wait_ms` de cada POST y, para cada 429 real, la clasificación throttle-vs-cuota a partir de cabeceras (`Retry-After`, `rate-limit-*`) y texto del mensaje, además de `x-should-retry` y si saltarse la espera fue la decisión correcta. Los 429 desconocidos caen en `throttle` con `uncertain: true` para que shadow mida el umbral real.
- **`enforce` (opt-in)**: espera FIFO acotada por `NAN_ADMISSION_MAX_WAIT_MS` y `NAN_ADMISSION_MAX_QUEUED`. Una espera que supera el presupuesto falla **antes** de la petición como `admission_wait_exceeded` (o `admission_queue_full`), visible en el sidecar y en `/nan-debug`, nunca convertida en un 429 falso. El `Retry-After` de un 429 de throttle real alimenta la ventana como feedback medido; un 429 de cuota/agotamiento pasa al momento y no alimenta la espera.
- **Evidencia**: `admission_wait_ms` se escribe en cada fila de intento #49 (0 en shadow, la espera real en enforce) y aparece en `http_attempts.jsonl` de `/nan-debug`; `admission_wait_exceeded` / `admission_queue_full` son valores aditivos de `error_subtype`.
- **Alcance e interruptores**: solo se tocan los modelos registrados por este provider; un 429 que el gateway aún devuelve llega al caller y a todos los sidecars exactamente igual (sin reintentos ocultos, sin rotación multi-key). Los valores inválidos de entorno fallan de forma ruidosa nombrando la variable y el valor; `off` es un no-op explícito.

## 🛠️ Herramientas de media nativas

Desde el [issue #85](https://github.com/gtrabanco/pi-nan-provider/issues/85), este paquete registra cinco herramientas de media nativas con `pi.registerTool()`: sin MCP, sin subproceso y sin el ciclo de releases de un tercero (el `nan-mcp-server` de la comunidad que el antiguo puente lanzaba ya no se mantiene).

Las herramientas de media están **activadas por defecto**. Usa `/nan-mcp` (o `NAN_MEDIA_MCP=0`) para desactivarlas.

| Herramienta  | Endpoint                                  | Propósito                                                                                                                                                                                                                                                                                                                                                                                 |
| :----------- | :---------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nan_tts`    | `POST /v1/audio/speech` (kokoro)          | Síntesis de audio desde texto; el fichero se guarda en `~/nan-mcp-output/` (`NAN_OUTPUT_DIR`) con modo `0640`, con un nombre derivado de un hash corto del texto salvo que se pase `outputName`, y nunca sobrescribiendo un nombre existente (`-2`, `-3`, …).                                                                                                                             |
| `nan_stt`    | `POST /v1/audio/transcriptions` (whisper) | Transcribir un fichero de audio local (≤ 25 MB / ~2 min); texto plano o JSON verboso con tiempos por segmento. La ruta debe ser **absoluta, dentro del directorio de trabajo de la sesión**, un fichero regular y un contenedor de audio reconocido (`wav`, `mp3`, `m4a`, `ogg`, `flac`, `webm`, `aiff`, `caf`, `amr`, `au`) — cualquier otra cosa se rechaza antes de hacer la petición. |
| `nan_embed`  | `POST /v1/embeddings` (qwen3-embedding)   | Vectores de 4096 dimensiones para RAG/búsqueda semántica; entrada batched soportada. Devuelve un resumen (items, dims o tamaño del payload base64, tokens de entrada).                                                                                                                                                                                                                    |
| `nan_rerank` | `POST /v1/rerank` (Qwen3-Reranker)        | Ordenar documentos por relevancia a una query; devuelve score + índice original por documento.                                                                                                                                                                                                                                                                                            |
| `nan_voices` | — (catálogo estático)                     | Los ids de voz kokoro que acepta `nan_tts`, agrupados por idioma. Sin llamada a la API, sin argumentos.                                                                                                                                                                                                                                                                                   |

Exposición: `nan_tts` y `nan_voices` se declaran al modelo (`direct`); las herramientas de uso puntual `nan_stt`, `nan_embed` y `nan_rerank` son `deferred` — descubribles por tool_search sin gastar tokens del system prompt.

Las cinco herramientas declaran además sus `ToolAnnotations`: `nan_stt`, `nan_embed`, `nan_rerank` y `nan_voices` son `readOnlyHint: true`; `nan_tts` es `destructiveHint: false`, porque solo añade un fichero y nunca sobrescribe uno existente.

**Controles de lectura y transporte ([#88](https://github.com/gtrabanco/pi-nan-provider/issues/88)).** `nan_stt` ya no lee lo que el modelo le nombre: la ruta debe ser absoluta y quedarse dentro del directorio de trabajo de la sesión una vez resueltos `..` y los symlinks, la entrada debe ser un fichero regular, el tope de tamaño (25 MB) se aplica antes de leer un solo byte y los primeros bytes deben corresponder a un contenedor de audio. Aparte, cada petición valida `NAN_BASE_URL` (solo https, con http loopback como única excepción — el mismo resolver compartido que ahora alimenta también chat, modelos, imágenes y usage), propaga la señal de aborto de pi junto al timeout de la petición y recorta cualquier texto remoto —cuerpos de error y resultados de herramienta por igual— a 8 KiB antes de que llegue a la conversación.

### 🧩 API de media programática: `nanEmbedRaw` / `nanRerankRaw`

Esos mismos dos endpoints son también código exportado normal, para un **consumidor del paquete** en vez de una tool call del modelo ([#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)). Los wrappers de las herramientas tienen que devolver un resumen — seis vectores de 4096 dimensiones inundarían una ventana de contexto —, así que el payload crudo sale de su propia primitiva:

```ts
import { nanEmbedRaw, nanRerankRaw } from "@gtrabanco/pi-nan-provider";

const { data, usage } = await nanEmbedRaw({ input: ["primer texto", "segundo texto"] });
const vectors: number[][] = data.map((row) => row.embedding); // float es el formato por defecto
usage?.prompt_tokens;

const { results } = await nanRerankRaw({ query: "…", documents: texts, top_n: 10 });
results.map((row) => [row.index, row.relevance_score]); // en el orden del gateway
```

- **Una petición, nada más.** Un POST por llamada: sin batching, sin pacing, sin retry, así que el consumidor es dueño de sus límites — envuelve `fetchImpl` si necesitas pacing.
- **Un solo transporte.** `NAN_API_KEY`, la `NAN_BASE_URL` validada, el timeout y la señal de aborto vienen todos de `nanRequest`, el mismo camino que usan las herramientas.
- **Sin gate.** `NAN_MEDIA_MCP` / `/nan-mcp` gobiernan las _herramientas_ que el modelo puede llamar; un consumidor que importa el módulo ya ha elegido usarlo.
- **Tipado por formato.** `encoding_format: "base64"` devuelve vectores `string`; el `float` por defecto devuelve `number[]`.

### 🛠️ Comando de Gestión: `/nan-mcp`

| Comando            | Efecto                                                                         |
| :----------------- | :----------------------------------------------------------------------------- |
| `/nan-mcp status`  | Muestra el estado del gate de las herramientas de media y su origen.           |
| `/nan-mcp enable`  | Activa las herramientas de media (persiste en `<agentDir>/nan-provider.json`). |
| `/nan-mcp disable` | Las desactiva de forma persistente.                                            |

Precedencia: una variable `NAN_MEDIA_MCP` explícita anula el toggle persistido durante la sesión; la clave (`NAN_API_KEY`) solo hace falta cuando una herramienta llama realmente a la API — `nan_voices` no necesita ninguna, y las herramientas se registran incluso antes de `/login nan`.

> [!NOTE]
> El toggle aplica cuando se carga la extensión. Si ejecutas `/nan-mcp disable` **a mitad de sesión**, ejecuta `/reload` (o reinicia pi) para verlo aplicado al conjunto activo de herramientas.

### Por qué herramientas nativas en vez del puente MCP

- **Funciona en PI WEB.** pi conecta los servidores de `registerMcpServer` a través de la extensión que maneja `mcp_servers_change` — la extensión integrada `mcp`, que los hosts tipo PI WEB no cargan. Ahí el antiguo puente simplemente nunca se conectaba. `pi.registerTool()` funciona en cualquier host donde este paquete cargue.
- **Sin spawn de `npx`.** Sin proceso hijo, sin caché npm, sin depender del ciclo de releases de un tercero — y sin el workflow semanal de chequeo del pin (eliminado junto con el puente).
- **Schemas reales.** Schemas de parámetros TypeBox, `label` y `promptGuidelines` en vez de formas JSON-Schema traducidas de MCP.
- **La autenticación es solo por env.** Las herramientas leen `NAN_API_KEY` — la credencial almacenada de `/login nan` no se consulta aquí, por decisión del owner (S3, 2026-12-10).

Las imágenes siguen en la superficie nativa `ProviderImages` ([Modelos de imagen nativos de NaN](#funciones-de-pi-y-modelos-nan)); el uso sigue en [`/nan-usage`](#-créditos-nan-usage) (`GET /v1/usage`); la lista de modelos sigue en el catálogo vivo. El `get_quota` legacy **no** se portó: sus contadores se congelaron cuando NaN pasó a la bolsa de créditos (el antiguo servidor los marcaba él mismo y recomendaba `get_usage`).

### Funciones de pi y modelos NaN

- **Modelos virtuales** — registra un router bajo `nan` (`pi.registerVirtualModel({ provider: "nan", ... })`);
  enruta a los modelos físicos de NaN sin configuración por parte del proveedor.
- **Codemode** — funciona con cualquier modelo NaN que soporte tool calling. Las herramientas `nan_tts`/`nan_voices` usan
  `exposure: "direct"`, y las `deferred` siguen siendo llamables. Requiere la extensión integrada `codemode` de pi.
- **Modelos clasificadores** — no aplica: NaN no expone ninguna API de clasificación (solo chat y
  endpoints de embedding/rerank/audio/imagen), así que este proveedor no registra modelos
  `type: "classifier"`.

- **Modelos de imagen nativos de NaN** — flux-2-klein (text-to-image + image-to-image) y
  qwen-image-2.1 (text-to-image) se registran como modelos de imagen de pi (`type: "image"`,
  api `"nan-images"`). No aparecen en `/model`; se acceden desde codemode
  con `models.generateImages(model, { input })` o desde extensiones con
  `ctx.modelRegistry.generateImages()`:

  ```
  const painter = await models.getModelOfType("image", "nan", "flux-2-klein")
  const result = await models.generateImages(painter, { input: [{ type: "text", text: "A red fox in the snow, watercolor" }] })
  if (result.stopReason !== "stop") return result.errorMessage
  for (const block of result.output) if (block.type === "image") image(block)
  ```

  En pi 1.7+ el tercer argumento acepta las opciones neutrales del proveedor: `{ size: "1536x1024" }`
  para un lienzo concreto o `{ aspectRatio: "16:9" }` para uno de `1:1`, `16:9`, `9:16`, `4:3`,
  `3:4`, `3:2`, `2:3`. NaN solo acepta `WIDTHxHEIGHT` con cada lado en la rejilla de 16
  píxeles (múltiplo de 16, así que `1024x1008` vale — 1008 = 63 × 16) y entre 256 y 1536
  (ratio 1:3–3:1, `auto` permitido), así que `size` se valida y `aspectRatio` se resuelve
  al mayor lienzo exacto; cualquier valor inutilizable falla localmente indicando la regla
  incumplida en vez de gastar una de las peticiones mensuales de imagen en un `400` garantizado.
  `size` gana a `aspectRatio`, y `metadata.size` (además de `n`, `seed` y `guidance`, que codemode
  no expone) sigue funcionando desde código de extensión.

  Ambos modelos necesitan el tier de membresía "inference" (403 de lo contrario); los endpoints
  de imagen tienen su propio límite de tasa separado del chat (20 peticiones/min, 100
  peticiones/mes compartido entre los dos modelos) y no consumen el presupuesto de tokens del
  chat. [docs de NaN](https://nan.builders/docs/models) y [OpenAPI](https://nan.builders/openapi.json)
  (comprobado 2026-10-01).

---

Las actualizaciones del SDK de pi (`@earendil-works/pi-ai` / `@earendil-works/pi-coding-agent`)
no están vigiladas por un CI programado: el motor y la absorción del SDK del host viven en
[`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core) y el workflow y script
`check-pi-sdk-versions` fueron retirados (issue #136). Los bumps de pin son trabajo humano
deliberado — ejecuta el procedimiento de re-verificación en
`.pi/skills/pi-sdk-reverify/SKILL.md` (gate `bun test` + `bun run typecheck`).

---

## 🎮 GPU dedicada: `/nan-gpu` y `nan_gpu_*`

La mitad determinista de la CLI Dedicated GPU de NaN se expone como doce herramientas **diferidas** en el namespace `nan_gpu` (una herramienta por paso, descubrible por tool_search / codemode, schemas TypeBox, `outputSchema` para structuredContent y anotaciones que separan la inspección de solo lectura de las acciones de gasto/destructivas) más un comando humano ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)); la autenticación usa la MISMA clave personal que el chat (`NAN_API_KEY` / `/login nan` — soporte de NaN confirmó que la clave personal autoriza recursos GPU, 2026-12-21) y el aviso de indisponibilidad de `/nan-gpu` solo aparece cuando las tools se desactivaron por `/nan-mcp gpu`.

- **Solo lectura:** `nan_gpu_status` (lista endpoints dedicados con `GET /dedicated/v1/models` usando la clave personal incluso sin la CLI, más saldo/jobs por CLI cuando está disponible), `nan_gpu_check` (modelo de inferencia o kind de job gestionado), `nan_gpu_check_image`, `nan_gpu_check_tensor`, `nan_gpu_quote`, `nan_gpu_jobs`, `nan_gpu_show`.
- **Local/offline:** `nan_gpu_prepare_python` (empaqueta `job.json` en local; nunca lo ejecuta ni lo sube).
- **Gasto/destructivas:** `nan_gpu_launch`, `nan_gpu_stop`, `nan_gpu_publish` (todas con `destructiveHint: true`).
- **Archivo sin gasto:** `nan_gpu_download` (lista las entradas del tar y lee solo un `report.json` raíz acotado directamente de los bytes del archivo — nunca extrae, nunca sigue links ni traversal).

**Aprobación determinista.** Las quotes se cachean en `<agentDir>/nan-gpu-quotes.json`. Solo el comando humano escribe una aprobación en `<agentDir>/nan-gpu-approvals.json`:

```
/nan-gpu quote Qwen/Qwen2.5-0.5B-Instruct --minutes 15
/nan-gpu approve <quote-id> --max-eur 2.375
```

`nan_gpu_launch` se niega sin una aprobación no expirada para esa quote, se niega si el tope aumenta o no coincide, y envía solo los flags de consentimiento derivados de la matriz `compatibility × requires_consent × restricted` de la quote (`--accept-unverified` / `--accept-restricted`); un modelo o prompt injection no puede fabricar una aprobación porque ninguna herramienta la crea. Los topes son micros enteros (1 EUR = 1.000.000 micros) y `--max-eur` parsea/formatea como máximo seis decimales sin redondeo. `max_cost_micros` es el techo de la aprobación en ambas direcciones: `approve` rechaza un `--max-eur` por debajo O por encima del `max_cost_micros` de la quote (la CLI nunca factura más que él, así que la igualdad es el único valor vinculante y un tope más alto se rechaza), y el launch envía exactamente el tope aprobado. Los outcomes inciertos (`launch_outcome_unknown`, salida de launch malformada, `price_changed`, `allocation_failed`, `job_storage_unavailable`, `key_outcome_unknown`) nunca reintentan a ciegas: verifica antes status/jobs y el estado de facturación; la liberación exige estado terminal del rental más `billing_ended_at`.

**Gates y seguridad.** `/nan-mcp gpu disable` (persiste `gpuTools`; la env `NAN_GPU_TOOLS` — alias legacy `NAN_GPU_MCP` — gana sobre lo persistido sobre el defecto activado, y aplica en la siguiente carga/`/reload`) desconecta las herramientas GPU mientras las de media y `nan_feedback` siguen activas. `/nan-settings nanGpuShell block` persiste `nanGpuShellBlocked` y un hook `tool_call` rechaza invocaciones por shell de `nan gpu` — comandos compuestos, asignaciones de env, wrappers (`sudo`, `env`, `timeout`, `watch`, `xargs`, …), rutas, `"gpu"` entrecomillado, grupos `{ …; }`, negación `!`, sustitución por backticks y payloads `bash -c` anidados (un parser determinista nunca cubre toda la gramática shell; `nan --version` y comandos no relacionados siguen permitidos, y la aprobación de launch sigue gateando cualquier gasto). El wrapper de la CLI exige `nan` ≥0.2.14 y `capabilities --json` (version 1, `managed.available`, kind exacto, modo spot/on-demand seleccionado) antes de cotizar/lanzar jobs gestionados; binario/versión/capabilities ausentes fallan ruidosamente antes de subir/cotizar, y Python/Docker/custom arbitrarios siempre STOPS. El resume solo se permite para `train`/`finetune`/`simulation` con `has_checkpoint`, rental en estado terminal y >3 h restantes; la publicación privada exige job done con artifact_bytes positivo, repo privado `OWNER/NAME`, `confirm` explícito, `HF_TOKEN` exportado (nunca se lee ni imprime) y `--wait` solo si `nan gpu jobs publish --help` lo demuestra. El clasificador de errores de chat dedicado mapea 503+`Retry-After` a un único reintento, 409 `endpoint_paused` a instrucción de reanudar (sin reintento automático) y 410 a terminal.

### Endpoints dedicados como modelos de chat

Cada endpoint dedicado activo también **aparece automáticamente como modelo de chat de pi** (seguimiento S10.3 de la [#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)). En cada refresco de modelos el proveedor lee además `GET /dedicated/v1/models` con la MISMA clave personal (`NAN_API_KEY` / `/login nan` — soporte de NaN confirmó que la clave personal autoriza recursos GPU): cada `dedicated/<endpoint_uuid>` devuelto se convierte en un modelo seleccionable cuyo nombre es su repositorio de Hugging Face (`base_model`), facturado a tu saldo de GPU — sin entrada en `models.json`, sin CLI, sin clave extra. Cuando la cuenta no tiene endpoints, la clave no tiene suscripción activa, o la lectura responde 401/403, lista vacía o error de transporte, no aparece nada y el arranque nunca depende de esta lectura.

El chat va por la URL habitual `/v1/chat/completions` con `model: "dedicated/<endpoint_uuid>"` — la misma URL y clave que el catálogo compartido (la ruta dedicada mantiene su propio `POST /dedicated/v1/chat/completions` para claves de cuenta dedicadas, que este paquete no gestiona). Como la ruta dedicada rechaza function tools, controles de reasoning, URLs remotas de imagen y tipos de `response_format` distintos de `text`/`json_object` (OpenAPI `DedicatedChatRequest`/`DedicatedMessage`, verificado 2026-12-21), el sanitizer del proveedor activa el **modo dedicado de payload** por prefijo de id: `tools`/`tool_choice` se eliminan, `reasoning_effort`/`reasoning` se quitan, el thinking se pliega a texto (el pase estricto ya lo hace; el esquema acepta y descarta el `reasoning_content` del asistente), las partes de imagen deben ser data URLs base64 `data:image/(jpeg|png);base64,` (máx. 4 MiB decodificados) y las remotas se descartan, y un `response_format` incompatible se elimina. Los payloads del catálogo compartido quedan intactos: el modo se activa por el prefijo `dedicated/` y ninguna entrada del catálogo lo lleva. La tabla de errores de chat dedicado (400 `ambiguous_model` → enviar el id completo, 404 `model_not_found`, 409 paused/stopping, 410 stopped/failed, 413, 429, 502, 503 + `Retry-After`) es la que `src/gpu/policy.ts` ya incluye para las tools.

## 📊 Créditos: `/nan-usage`

Muestra tu saldo de créditos NaN con una barra de progreso, desglose por modelo (input / cached / output en millones, créditos consumidos), periodo de facturación y totales históricos.

### Cómo funciona

`/nan-usage` llama al endpoint [`GET /v1/usage`](https://nan.builders/docs/api#tag/usage) de NaN con **la misma API key que ya usas para chat** — la credencial guardada en pi (`/login nan`) o `NAN_API_KEY`. Sin login de la CLI, sin cookie de sesión, sin configuración extra.

El endpoint devuelve tu consumo (filas por fecha y modelo) más los totales que cubren la ventana solicitada — máx. 90 días inclusivos. El comando lee esos totales y los muestra en un layout centrado en créditos: la barra principal refleja créditos consumidos vs. el allowance de tu plan, y cada fila de modelo muestra tokens (in / cached / out) y los créditos que costó.

Límite de velocidad: 30 peticiones por minuto para `/usage`, separado de los endpoints de modelos.

**Sección GPU dedicada ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)).** `fetchUsageReport` lee además `GET /dedicated/v1/models` con la MISMA clave personal y el mismo timeout; cuando responde 200 con una lista no vacía, `/nan-usage` imprime los endpoints dedicados activos (id, base_model, fecha); 401/403, una lista vacía o un error de transporte no añade nada. Si el usuario configura `nan` 0.2.14+, el comando muestra además `available_micros` y jobs activos desde `nan gpu status --json` con un timeout corto, degradando en silencio ante cualquier fallo — la CLI nunca es necesaria para `/nan-usage`.

### Uso

```
/nan-usage        # mes actual en UTC (coincide con el periodo de facturación)
/nan-usage 7      # ventana móvil de 7 días (1-90)
/nan-usage 30     # ventana móvil de 30 días
/nan-usage help   # muestra la línea de uso
```

### Configuración

1. **Autentica el proveedor `nan` en pi** con tu clave `sk-...`:
   ```
   /login nan
   ```
   o exportala en su lugar:
   ```bash
   export NAN_API_KEY=sk-...
   ```
2. **Úsalo en pi**:
   ```
   /nan-usage
   ```

> [!TIP]
> ¿No se resuelve clave API? El comando vuelve a la tabla de cuotas estática de los docs y te indica cómo autenticarte.

### Qué ves

**Con clave API** (uso real):

```
💳 Créditos
  [████████░░░░░░░░░░░░] 13.4% usado · 936.7 / 7000 (6063.3 restantes)
  Periodo: 2026-11-02 → 2026-12-02 UTC

⏱️  Próximo reset: 2026-12-02 UTC (20d 16h 0m 0s)

⚡ Uso
  deepseek-v4-flash · 2701.1M in / 450.9M cached / 8.8M out · 189.7 (cr)
  glm5.3-flash · 1619.6M in / 20.9M cached / 7.2M out · 621.4 (cr)
  qwen3.6 · 1123.9M in / 37.1M cached / 3.3M out · 0 (cr)
  mimo-v2.6-flash · 368.4M in / 67.4M cached / 3.3M out · 104.3 (cr)
  qwen3.8-flash · 286.4M in / 0.0M cached / 1.3M out · 21.3 (cr)
  qwen3-embedding · 4.6M in / 0.0M cached / 0.0M out · 0 (cr)
  gemma4 · 1.0M in / 0.0M cached / 0.0M out · 0 (cr)

Créditos totales consumidos: 936.7 (cr)

Histórico: 30.9B tokens · 125,915 requests (actualizado 2026-11-12)
💡 Fuente: GET /v1/usage
```

- **💳 Créditos**: barra de progreso con `% usado · used / allowance (remaining)`, fechas del periodo de facturación, créditos de pack con expiración si aplica, advertencia si la cuenta está congelada.
- **⚡ Uso**: modelos ordenados por créditos consumidos (métrica primaria de facturación), cada fila: `model · X.XM in / YM cached / Z.ZM out · W (cr)`.
- **Histórico**: totales de vida útil con la última marca de caché.

**Sin API key** (solo límites estáticos):

```
📊 NaN Quota Status (static limits)

⏱️  Next billing reset: 2026-09-30 UTC (2d 14h 30m 0s)

Model                        Monthly Cap
─────────────────────────────────────────────────
DeepSeek V4 Flash            3.0B
MiMo V2.5                    1.0B
MiMo V2.6 Flash              1.0B
Qwen 3.6                     uncapped
Gemma 4                      uncapped
Qwen 3.8 Flash               500.0M
GLM 5.3 Flash                2.0B
GLM 5.3                      3.0B (rolling 400.0M/4h)

💡 Set NAN_API_KEY or run `/login nan` to see real usage (GET /v1/usage).
```

Los errores siguen siendo accionables: `401` → ejecuta `/login nan` o corrige `NAN_API_KEY`, `404` → la cuenta no tiene identidad de uso que reportar, `429` → reintenta tras los segundos de `Retry-After`.

---

## 🧾 Evidencia de anomalías de caché: `/nan-debug`

NaN desactivó la caché de respuestas del proxy el 2026-11-17 (confirmado por
soporte): dos peticiones idénticas devuelven ahora dos respuestas reales, cada
una con su propio usage. La caché antigua podía repetir el mismo `id` y `created`
en peticiones seguidas (la firma del issue #17). La captura se queda como
tripwire de recaída; NaN pidió el `model` y el `cf-ray` de un par de llamadas si
vuelve a pasar, y los transcripts de pi no
guardan cabeceras de respuesta, así que el proveedor las captura.

Cuando dos streams del mismo modelo devuelven el mismo `id` + `created`, se
añade una línea JSON a `<agentDir>/nan-cache-anomalies.jsonl` — `model`, el par
`id`/`created`, los dos `cf-ray`, timestamps ISO y un SHA-256 del payload de la
petición. Es **solo local**: ni contenido de prompt/respuesta, ni credenciales,
ni rutas, ni subida remota. Un fallo de escritura nunca rompe un stream.

Independientemente de cualquier anomalía, el `cf-ray` de cada respuesta se
guarda en `<agentDir>/nan-response-rays.jsonl` — `response_id`, `cf_ray`,
`model`, `observed_at`, las 50.000 líneas más recientes, solo local (issue
#35 S11) — y el informe lo une en `turns.jsonl` como `cf_ray`, así que
soporte tiene los rays de cualquier par de llamadas sin esperar a una
recurrencia.

Cada **intento HTTP** — incluidos los reintentos que pi-ai oculta y los 429 que
nunca producen un id de gateway — se guarda en
`<agentDir>/nan-http-attempts.jsonl`
(issue [#49](https://github.com/gtrabanco/pi-nan-provider/issues/49)): status,
las cabeceras de respuesta de la whitelist (`cf-ray`, `x-request-id`,
`Retry-After`, `x-should-retry`, `rate-limit-*`), inicio/fin en milisegundos más
`latency_ms`, `attempt_n`, `payload_bytes`, los parámetros de la petición
(`reasoning_effort`, `max_tokens`, el campo realmente enviado, `stream`), el
`error_type`/`error_code` del cuerpo no-2xx y los contadores de concurrencia e
inicios en 60 s, que son del proceso. `time_to_header_ms` es inicio → cabeceras
(la señal de rechazo temprano, p. ej. la mediana de 237 ms); la duración total,
el `usage` de tokens y el `finish_reason` en bruto van en la fila `response` de
cada petición. El informe embebe las filas filtradas por la ventana como
`http_attempts.jsonl`, así que un solo zip responde _qué intento falló, con qué
status y cabeceras y tras cuántos reintentos_.

`/nan-debug` convierte esos ficheros y tus transcripts en un paquete de evidencia
redactado y reproducible para NaN:

```text
/nan-debug                          # últimos 7 días; escribe <agentDir>/nan-debug-report-<fecha-hora de emisión>/
/nan-debug cache --window 2         # etiqueta de tema + ventana de 2 días
/nan-debug --window 2 --emit        # además escribe <agentDir>/nan-debug-report-<fecha-hora de emisión>.zip
/nan-debug cache --include-prompts --emit   # embebe los transcripts en bruto (sin tool calls)
/nan-debug --all --emit             # transcripts + tool calls + usage_window.json (el volcado previo a #49)
/nan-debug cache --out ~/evidence --emit
/nan-debug --interval 5min          # intervalos relativos: 5min, 2h, 3d, 1mes
/nan-debug --interval "2026-11-10 - 2026-11-11 17:30"  # rangos, extremos abiertos y puntos únicos también
/nan-debug --report last            # turno fallido más reciente: imprime el borrador y hace POST /v1/feedback si dices que sí
/nan-debug --report <turn-id> --type model_quality   # reporta un turno que elijas en turns.jsonl
```

- El directorio y el zip por defecto llevan la fecha-hora de **emisión** en UTC
  (`nan-debug-report-YYYY-MM-DDTHH:mm:ss`; el zip usa `-` en vez de `:` para que
  el nombre sea portable), así que ejecuciones consecutivas no se machacan. La
  ventana reportada vive en `metadata.window`. Un `--out` explícito se respeta
  tal cual.
- `--window N` (1–90 días) consulta además `GET /v1/usage` para el mismo periodo
  con tu clave guardada y escribe `usage_window.json`; sin el flag no se hace
  ninguna petición. Esa llamada en vivo consume el límite de peticiones. La
  ventana de usage queda fuera del zip salvo con `--all`: identifica tu
  cuenta/tier.
- `--interval <desc>` sustituye a `--window` (usar ambos es un error) y acepta
  intervalos relativos (`5min`, `2h`, `3d`, `1mes`), rangos fecha/hora
  (`2026-11-10 - 2026-11-11 17:30`, `10:30 - 11:00`, cruce de medianoche
  `23:00 - 01:00`), extremos abiertos (`2026-11-10 -`, `- 2026-11-10`),
  año-mes (`2026-11 - 2026-12`) y puntos únicos (`2026-11-10`,
  `2026-11-10T10:00:00Z`). El span máximo es de 90 días y el parseo es
  determinista — sin llamadas a LLM. El tema, si usas uno, va antes del flag.
- El contenido es opcional y está **desactivado por defecto**:
  `--include-prompts` embebe los transcripts filtrados por la ventana bajo
  `sessions/` sin tool calls ni resultados (solo su cabecera `cwd` queda
  hasheada en MD5); `--include-tools` los conserva
  (implica prompts); `--all` equivale a ambos más `usage_window.json`. El
  resumen previo indica qué se va a compartir antes de que `--emit` escriba nada.
- El artefacto por defecto contiene `README.md`, `anonymized_usage.jsonl`
  (totales por fecha/sesión/modelo, conteo de `stopReason`, tasa de acierto de
  caché), `turns.jsonl` (uso por turno, `stopReason`, clase de error y `error_subtype` aditivo,
  `responseId`, `turn_id` y `call_id` para `--report`, `cf_ray`, `created` del
  gateway, `status` terminal, `attempt_n` y los parámetros de la petición), `errors.jsonl` (clase, `error_subtype` aditivo, `status`, `cf_ray`,
  `attempt_n`, los campos parseados `error_type`/`error_code`/`error_param`
  (tanto el envoltorio HTTP en bruto como la forma `status: {objeto interno}`
  que escribe pi-ai), el
  mensaje del propio gateway limitado a 200 caracteres y un hash MD5; una
  petición fallida no tiene response id, así que su `status`/`cf_ray`/`attempt_n`
  se correlacionan por modelo y por el span del turno — con peticiones
  concurrentes al mismo modelo, `http_attempts.jsonl` es el registro autoritativo
  por intento), `http_attempts.jsonl` (una fila por intento más una fila `response` por
  petición completada), `anomalies.jsonl` (el par de `cf-ray`) y `metadata.json`
  (versiones de paquete, pi-ai y pi; procedencia del catálogo; `error_summary`;
  `error_subtypes`; `topic_hash`; y `attempt_summary` con conteos por status, ratios de 429 por
  modelo/hora y la racha de 429 más larga). El nuevo `error_subtype` es
  `responses_stream_without_terminal_event` cuando `/v1/responses` respondió
  HTTP 200 y cerró el SSE sin `response.completed`, `response.incomplete` ni
  `response.failed` — un cierre silencioso del lado servidor de NaN que queda
  separado del timeout de proxy y de los cortes solo-razonamiento, ambos con el
  subtipo `null` ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)). **No** lleva contenido de prompt,
  respuesta ni tool.
- `--report <turn-id|last>` es un modo aparte: lee la misma ventana, localiza un
  turno (el `turn_id` impreso en `turns.jsonl`, un `response_id`, o `last` para
  la llamada fallida más reciente), imprime el JSON anónimo exacto y solo lo
  envía a `POST /v1/feedback` tras tu confirmación — no escribe ningún
  artefacto. El cuerpo lleva solo el modelo, el error clasificado (más su
  subtipo cuando existe), el status HTTP, el número de intentos, la duración, el
  nombre/versión del paquete y el id de llamada del gateway
  (`x-litellm-call-id`, o el id de la respuesta);
  nunca prompt, completion, cuerpo de respuesta ni path. Un `403
entitlement_required` reporta el requisito de suscripción de pago (los token
  packs sin suscripción no dan derecho) y no se reintenta; `429`/`503` muestran
  `Retry-After`, y el cliente compartido reintenta `503 busy` una vez tras
  `Retry-After`; solo hay una petición en vuelo y, tras cinco envíos seguidos
  con menos de 10 s entre ellos, el siguiente espera hasta que pasen 10 s desde
  el último envío. Un contador local en `nan-feedback-sends.jsonl` se niega
  a pasar de agente 20/h · 100/día (humano 10/h · 50/día) antes de gastar una
  petición, y `--report` no se puede combinar con `--emit`, `--out` ni los flags
  de contenido.
- `/nan-feedback [--yes|--no] [qué reportar]` es la envoltura determinista sobre
  el mismo transporte: entrega al LLM solo un índice compacto de turnos locales
  (id, modelo, timestamp, error, status, finish_reason — nunca prompt/completion)
  y hace una única llamada `ctx.modelRegistry.complete` para elegir el turno y
  redactar `type` + `message`; `request_id`, `model`, `client` y `reporter` salen
  de la evidencia/código, y se rechaza texto con aspecto de secreto (`sk-`,
  tokens Bearer) antes de enviar. `--yes` envía directo, `--no` solo imprime el
  borrador, sin flag pregunta con `ctx.ui.confirm` y un argumento ausente se pide
  con `ctx.ui.input`. Los agentes llaman a la herramienta diferida `nan_feedback`
  en vez de componer `curl` o un payload (la skill fina publicada `nan-feedback`
  solo enruta a la herramienta), y `/nan-settings feedbackModel <catalog-id|inherit>`
  persiste el modelo de redacción en `nan-provider.json` (por defecto
  `qwen4-35b-a3b`; `inherit` usa `ctx.model`; un modelo no disponible o sin auth
  falla de forma ruidosa) ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).
- El zip se escribe **solo** con `--emit`; la ejecución por defecto escribe el
  informe local e imprime un resumen.
- `--out <ruta>` escribe el informe donde lo indiques (y, con `--emit`,
  `<ruta>.zip`); un `~/` inicial se expande a tu directorio home, así que los
  ejemplos de arriba escriben donde dicen. Un token de flag nunca se acepta
  como ruta.
- El `topic` va hasheado en el artefacto (`topic_hash`, MD5[:16]); el resumen de
  consola es solo local. Las etiquetas de sesión y worktree son MD5 truncado a
  16 caracteres (sin salt por informe, para enlazar la misma sesión entre
  informes). `errors.jsonl` nunca guarda texto de transporte ni excepciones del
  lado pi, un mensaje del servidor que sobreviva tiene tu home sustituido por
  `~`, y las credenciales y toda cabecera fuera de la whitelist nunca se
  recogen.
- `inflight_process_at_start` y `starts_last_60s_process*` son del proceso de pi:
  **no** son la concurrencia/RPM de tu clave si otros clientes la comparten.
  Une el log de todos los clientes para cifras por clave.
- **No público.** El artefacto es para soporte de NaN: `cf-ray`, `response_id` y
  los timestamps al milisegundo no se anonimizan a propósito, y
  `anomalies.jsonl` huella el payload de la petición con SHA-256. Entradas
  idénticas siguen produciendo bytes de zip idénticos.

## 🧭 Model facts: `NAN_MODEL_FACTS`

Casi todo lo que este paquete sabe de la flota vivía en este README y en
comentarios del código. El issue [#47](https://github.com/gtrabanco/pi-nan-provider/issues/47)
lo convierte en datos: un registro congelado y tipado, exportado desde el punto
de entrada, para que tus scripts planifiquen contexto, caché y gasto sin leer
prosa ni entrar en `scripts/`.

```ts
import { NAN_MODEL_FACTS, NAN_ENDPOINT_FACTS, NAN_MODEL_FACTS_META } from "@gtrabanco/pi-nan-provider";

const facts = NAN_MODEL_FACTS["deepseek-v4-flash"];
facts.contextWindow; // 1048576
facts.maxTokens; // 393216
facts.cost; // { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
facts.input; // ["text", "image"]
facts.toolCalling; // "openai-tools" | "xml"
facts.maxTokensSemantics; // "bounds-total" | "bounds-visible-answer"
facts.thinkingBudget; // "honoured" | "ignored" | "unmeasured"
facts.cacheMode; // "automatic" | "opt-in" | "unsupported" | "unmeasured"
facts.billingClass; // "quota-only" | "credit-standard" | "credit-larger" | "decision"
facts.parallelToolCalls; // true | false | "unmeasured"
facts.structuredOutput; // boolean | "unmeasured"

facts.provenance.toolCalling; // "docs"
NAN_MODEL_FACTS_META.sources["docs"]; // URL + fecha de comprobación
```

- **Hechos, no política.** El registro dice qué _es_ un modelo. Cómo lo uses —
  fases por contexto, una escalera de enrutado, una estrategia de caché — sigue
  siendo tuyo.
- **Una entrada por modelo de chat facturado más el clasificador de decisiones** (26 hoy:
  los 21 modelos de chat, los cuatro gemelos `-responses` de la issue
  [#110](https://github.com/gtrabanco/pi-nan-provider/issues/110) y la fila no-chat
  del clasificador `qwen4-35b-a3b-decide` de
  [#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)), con el id
  de modelo como clave. Los demás endpoints que no son de chat (embedding,
  rerank, TTS, STT, imagen, vídeo) no son modelos de chat y no se exportan.
- **Procedencia por celda.** Cada celda nombra un id de fuente;
  `NAN_MODEL_FACTS_META.sources` lo resuelve a una URL con su fecha de
  comprobación o a una medición fechada registrada en este repo. Los ids
  `override`, `compat` y `catalog-cost` apuntan a las `notes` de la propia
  entrada, que ya llevan esas citas; `live-models` cita la fila de capacidades del propio endpoint
  (`GET /v1/models`, comprobada 2026-12-14), `function_calling_endpoints` incluido.
- **`"unmeasured"` significa que no se afirma nada**, nunca "falso". Desde
  [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) el endpoint
  publica `supports_parallel_function_calling` y
  `supports_response_schema` / `supports_json_object` por modelo, así que las
  celdas siguen a la wire: `true`/`false` donde la fila lo afirma, `"unmeasured"`
  donde la fila calla — un `false` en un flag nunca se convierte en `false` en
  otro, y un campo `null`/ausente nunca se convierte en `false`. Desde el
  addendum del 2026-12-14 eso también significa que un `false` medido gana a un
  valor manual: `gpt-6.1-terra` es `openai-tools-reasoning-only` (sus herramientas de chat
  funcionan exactamente con `reasoning_effort: none`, issue [#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)), los cuatro
  gemelos `-responses` son `openai-responses`, y el trío Claude registra
  `structuredOutput: false` (la wire no publica response schema).
- **Fila del clasificador de decisiones.** `NAN_MODEL_FACTS["qwen4-35b-a3b-decide"]`
  (issue [#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)) es la
  única fila no-chat: `billingClass: "decision"`, coste 12/0/1,2/0, contexto
  262.144, entrada texto+imagen, y su nota de procedencia nombra `/v1/decisions`
  - `/v1/systemone` y la comprobación del 2026-12-29. Las otras 25 entradas son
    los modelos de chat facturados de arriba.
- **Techo de prompt frío.** `coldCeilingTokens` es `"unmeasured"` en todas las
  entradas: la única medición es de extremo a extremo, así que viaja aparte como
  `NAN_ENDPOINT_FACTS.coldCacheCeilingTokens` (200.000 tokens, medido el
  2026-10-01) con un `coldCeilingScope` que aclara que es el límite de lectura
  del proxy de Cloudflare (120 s), no una capacidad del modelo. Dimensiona la
  primera petición en frío por debajo de ese valor.
- **Offline y congelado.** El registro se deriva del catálogo generado que se
  publica más la capa de hechos de build, así que leerlo no hace ninguna llamada
  de red, y está congelado en profundidad: un consumidor no puede cambiar lo que
  lee el siguiente. Nunca alimenta el registro del proveedor — el overlay de
  lectura ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) sigue
  decidiendo los modelos que ve una sesión.

## 📊 Modelos

Catálogo base (verificado contra [docs de NaN](https://nan.builders/docs/models) y [OpenAPI](https://nan.builders/openapi.json)).

Modelos de chat:

| Modelo                    | Contexto  | Máx. Salida | Entrada       | Razonamiento |
| :------------------------ | :-------- | :---------- | :------------ | :----------: |
| `qwen4-35b-a3b`           | 262,144   | 65,536      | texto, imagen |      ✅      |
| `qwen3.6`                 | 262,144   | 65,536      | texto, imagen |      ✅      |
| `gemma4`                  | 262,144   | 32,768      | texto, imagen |      ✅      |
| `glm5.4`                  | 1,048,576 | 131,072     | texto, imagen |      ✅      |
| `glm5.4-responses`        | 1,048,576 | 131,072     | texto, imagen |      ✅      |
| `gpt-6.1-terra`           | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `gpt-6.1-terra-responses` | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `gpt-6.1-sol`             | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `gpt-6.1-sol-responses`   | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `gpt-6-astra`             | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `gpt-6-astra-responses`   | 1,050,000 | 128,000     | texto, imagen |      ✅      |
| `claude-haiku-5-5`        | 1,000,000 | 128,000     | texto, imagen |      ✅      |
| `claude-sonnet-5-5`       | 1,000,000 | 128,000     | texto, imagen |      ✅      |
| `claude-opus-5-5`         | 1,000,000 | 128,000     | texto, imagen |      ✅      |
| `deepseek-v4-flash`       | 1,048,576 | 393,216*    | texto, imagen |      ✅      |
| `mimo-v2.6-flash`         | 1,048,576 | 131,072     | texto, imagen |      ✅      |
| `glm5.3-flash`            | 1,048,576 | 131,072     | texto, imagen |      ✅      |
| `qwen3.8-flash`           | 1,000,000 | 131,072     | texto, imagen |      ✅      |
| `glm5.3`                  | 1,048,576 | 131,072     | texto         |      ✅      |
| `hy4-flash`               | 1,000,000 | 64,000      | texto, imagen |      ✅      |
| `hy4`                     | 1,000,000 | 64,000      | texto, imagen |      ✅      |
| `kimi-k3.1-pro`           | 1,048,576 | 1,048,576   | texto, imagen |      ✅      |
| `qwen3.8-max`             | 1,000,000 | 131,072     | texto, imagen |      ✅      |
| `qwen4-max`               | 1,000,000 | 131,000     | texto, imagen |      ✅      |
| `deepseek-v4-pro`         | 1,048,576 | 393,216     | texto         |      ✅      |

> Las **ventanas de contexto y la salida máxima de la tabla son los valores efectivos**, y son los de NaN: `GET /v1/models` publica `max_input_tokens` / `max_output_tokens`, esos números mandan sobre todo en tiempo de ejecución, y el snapshot incluido registra los mismos valores para que un arranque offline no contradiga al gateway (`hy4`, `hy4-flash` y `qwen3.8-flash` a 1.000.000 de contexto; `hy4`/`hy4-flash` a 64.000 y `qwen4-max` a 131.000 de salida máxima — los docs redondean esos valores a 1M/64K/131K = 1.048.576/65.536/131.072). NaN los cambia sin avisar — `glm5.3` pasó de 512K a 1M — y por eso nada del paquete puede contradecir al endpoint. `scripts/manual-overrides.ts` conserva el valor documentado con su cita para los modelos que el endpoint no describe en absoluto (`qwen3.6`, `gemma4`, `mimo-v2.6-flash`).
>
> **Una excepción medida:** `mimo-v2.6-flash` anuncia `context_window: 1,050,000` pero aplica 2^20 = 1.048.576 — cuatro sondas de frontera (2026-12-11) respondieron todas `200` con `prompt_tokens: 1,048,570` y la cola truncada, así que el valor que se publica es el recorte medido (`MEASURED_PINS` en `src/fetch-models.ts`). Una medición gana al endpoint; con la cifra anunciada pi construiría una petición que la pasarela corta en silencio ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)).
>
> `glm5.3` fue solo-premium y solo-en-vivo hasta que NaN eliminó los modelos exclusivos por tier el 2026-11-10; ahora está en el catálogo estático, **solo texto** (una imagen, audio, vídeo o fichero — o un turno anterior que lleve uno — responde `400`, así que empieza sesión nueva o cambia de modelo).
>
> `qwen4-35b-a3b` es el MoE **pequeño** de Qwen 4 (35B totales, 3B activos) que NaN añadió en diciembre de 2026. **No** es un modelo grande: la ficha lo factura como `gemma4` (incluido en la membresía, sin contador; solo las cuentas de packs de créditos consumen créditos). Sus límites vienen del endpoint en vivo, así que incluso sin entrada en el catálogo no caería en el placeholder de 128K/4K.
>
> **Añadidos de diciembre de 2026** ([#99](https://github.com/gtrabanco/pi-nan-provider/issues/99)): `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`, `claude-sonnet-5-5` y `claude-opus-5-5`, todos servidos por un proveedor externo con ZDR. Sus límites son los de las fichas y los del propio endpoint (`1.048.576`/`131.072` para `glm5.4`, `1.050.000`/`128.000` para los tres GPT, `1.000.000`/`128.000` para los tres Claude). `claude-haiku-5-5` se factura a **créditos de modelo flash**, así que es un modelo estándar; los otros seis son `credits · larger model`.
>
> **El trío GPT cerrado y `glm5.4` obtienen sus herramientas mediante los gemelos `/v1/responses`.** pi usa `/v1/chat/completions` con herramientas del cliente. En esa vía `gpt-6.1-sol` y `gpt-6-astra` responden **400** a cualquier petición con function tools, y `gpt-6.1-terra` las acepta **solo con `reasoning_effort: none`** (sus sondas en vivo del 2026-12-15 — la condición de la ficha del 2026-12-11, que la lectura solo-wire del 2026-12-14 había sustituido). Así que el proveedor mantiene el borrado incondicional para sol/astra y para ids responses-only sin catálogo, conserva las `tools` de terra cuando el effort del payload saliente es `none` y las quita en cualquier otro nivel, y publica cuatro entradas gemelas `-responses` (`gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`, `gpt-6-astra-responses`, `glm5.4-responses`) sobre la api nativa `openai-responses` de pi-ai — la vía que un workaround de sesión real demostró contra la misma base URL y clave ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). Una sesión de pi elige el transporte por id de modelo: `nan/gpt-6.1-terra` es chat plano con razonamiento activo (herramientas con `thinking: off`), mientras que el gemelo lleva herramientas con razonamiento activo. `NAN_MODEL_FACTS[id].toolCalling` declara cada caso: `openai-tools-reasoning-only` en terra, `responses-only` en sol/astra, `openai-responses` en los cuatro gemelos, `openai-tools` en glm5.4. Una regla de reenvío está medida y sanitizada: NaN emite `status: "completed"` en los ítems `reasoning` y rechaza ese campo cuando el ítem se reenvía, así que el sanitizador elimina `status` de los ítems `type: "reasoning"` de `input` conservando `encrypted_content` ([#112](https://github.com/gtrabanco/pi-nan-provider/issues/112)). La ruta `/v1/responses` se midió en vivo el 2026-12-15: los mensajes de sistema a mitad de conversación se aceptan en su sitio conservando la caché de prefijo, se reporta `usage`/`cached_tokens`, se aceptan `prompt_cache_key`/`prompt_cache_retention`/`prompt_cache_options`, los errores usan el sobre JSON de NaN, y el corte reasoning-only llega como `response.incomplete` con `response.nan_truncation.reason: "reasoning_only_stream"` — la guarda ya lee también ese marcador anidado. Las sesiones reales del reportero siguen siendo la evidencia extremo a extremo de herramientas + razonamiento en los cuatro gemelos ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).
>
> **Tarifas de créditos refrescadas el 2026-12-28.** El panel Credit packs de NaN (HTML facilitado el 2026-12-28) movió las tarifas de caché de nueve familias — `claude-haiku-5-5` 1,25 · 15,63, `claude-sonnet-5-5` 12,5 · 312,5, `claude-opus-5-5` 25 · 625, `glm5.3` 10,47, `glm5.3-flash` 1,31, `glm5.4` 14,95, `gpt-6.1-terra` 6,25 · 125, `gpt-6.1-sol` 12,5 · 125, `gpt-6-astra` 125 · 625 (entrada cacheada · escritura de caché, créditos por 1M de tokens) — y el catálogo fija esas cifras en el `cost.cacheRead`/`cost.cacheWrite` y la nota de procedencia de cada entrada: la economía de calentamiento de caché de pi-ai puede volver a comparar un refresco con un prompt frío. Sin cambios: `deepseek-v4-flash` 0,21, `deepseek-v4-pro` 2,87, `mimo-v2.6-flash` 0,14, `qwen3.8-flash` 1,08 · 10, `qwen3.8-max` 15, `qwen4-max` 3,55, `kimi-k3.1-pro` 10 · 100, `hy4` 2,1, `hy4-flash` 0,21. El trío incluido en la membresía (`gemma4`, `qwen3.6`, `qwen4-35b-a3b`) no aparece en el panel, así que sus tarifas siguen en 0. El roster de 25 ids no cambió.
>
> **NaN ya publica tarifas explícitas por token**, y el catálogo las guarda en la nota de procedencia de cada entrada y aquí abajo en vez de en `cost` (que sigue en `0`, ver la nota de coste): `glm5.4` 70 · 13 · 220; `gpt-6.1-terra` 50 · 2,5 · 250; `gpt-6.1-sol` 100 · 5 · 500; `gpt-6-astra` 500 · 50 · 2.500; `claude-haiku-5-5` 5 · 0,5 · 25 (+6,25 por 1M de escritura de caché); `claude-sonnet-5-5` 100 · 5 · 500 (+125); `claude-opus-5-5` 200 · 10 · 1.000 (+250) — créditos por 1M de **entrada · entrada cacheada · salida** (· escritura de caché). Un prompt de más de 272.000 tokens factura la petición entera a tarifa de prompt largo en los tres GPT (2×, y 2× entrada / 1,5× salida en `sol`/`astra`); `claude-haiku-5-5` factura 5× por encima de 100.000. Sonnet y Opus no tienen tarifa de prompt largo. Los GPT cachean prefijos solos, mientras que los Claude cachean explícitamente con bloques `cache_control` — y esa **escritura** de caché se factura a su propia tarifa.
>
> Los **modelos grandes** — `kimi-k3.1-pro`, `qwen3.8-max`, `qwen4-max`, `deepseek-v4-pro`, `hy4`, `hy4-flash`, más `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-sonnet-5-5` y `claude-opus-5-5` — son los que NaN factura como "larger model" (gastan créditos más rápido). Cada uno declara su propio "Max answer" documentado y su comportamiento de razonamiento. La salida máxima es un techo, no una petición: pi-ai recorta el presupuesto saliente al hueco que queda en la ventana de contexto (`clampMaxTokensToContext`), así que un techo de 1M tokens en `kimi-k3.1-pro` nunca se convierte en un `max_tokens` fuera de contexto.
>
> `qwen3.8-max` envía el `max_tokens` clásico: llevaba `max_completion_tokens` desde el 2026-11-17 porque sus docs decían que `max_tokens` solo limita la respuesta visible, pero una sonda de 32/32 (2026-12-11) mostró que el razonamiento se cortaba en el techo y NaN respondió el 2026-12-14 que el valor `visible_answer` de este modelo no lo midieron ellos y que debe tratarse como `total` hasta que lo re-midan — así que el override se retiró (addendum de [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101), S16). `qwen3.8-flash` usó el mismo campo provisional después de que NaN confirmara el comportamiento el 2026-11-11 ([#34](https://github.com/gtrabanco/pi-nan-provider/issues/34)); el soporte de NaN confirmó el 2026-11-17 que el arreglo del gateway está desplegado y validado, así que [#36](https://github.com/gtrabanco/pi-nan-provider/issues/36) retiró ese override y vuelve a enviar el `max_tokens` clásico (la página de docs aún arrastra la frase antigua; manda el comportamiento del gateway confirmado por soporte).
>
> Todos los modelos del catálogo reportan **coste 0**: NaN factura un pool de créditos (1 crédito ≈ 0,026 €), no USD por token, y `GET /v1/usage` informa créditos consumidos por modelo, no un precio unitario, así que la estimación de coste de pi no tiene nada que reportar. Usa `/nan-usage` para el consumo real. Las tarifas en **créditos** por token que NaN publica se recogen por modelo en la nota de diciembre de 2026 de arriba y en la nota de procedencia de cada entrada — un tramo por longitud de prompt (los 272.000 tokens de los GPT, los 100.000 de `claude-haiku-5-5`) no tiene campo en el tipo de coste de pi, que es una segunda razón para no meterlas en `cost`.
>
> `*` La salida máxima de `deepseek-v4-flash` es **393.216, el número del propio endpoint**. Historia: el 2026-10-02 la pasarela respondía `403 permission_error` para `max_tokens` por encima de ~256k (256.000 → 200; 262.143 → 403), así que el catálogo fijó 32.768 ([#20](https://github.com/gtrabanco/pi-nan-provider/issues/20)). Vuelto a medir el 2026-12-04, `max_tokens: 393216` responde HTTP 200 (`finish_reason: "stop"`), así que el pin se retiró — estaba capando el modelo a una fracción de lo que ahora acepta. Esto es exactamente por qué los valores del `/v1/models` en vivo mandan sobre el snapshot: NaN los cambia sin avisar (lo mismo pasó con `glm5.3`, de 512K a 1M). `gemma4` se queda con 32.768 porque el endpoint no publica límite de salida para él, y los 65.536 de los bloques de pi/OpenCode están descritos ahí como "a client-side budget rather than a server cap".

> [!NOTE]
> **Techo práctico con caché de prompt fría (issue #18).** Las ventanas de contexto de la tabla son las ventanas reales de los modelos, pero el borde de api.nan.builders (Cloudflare) aborta las respuestas que superan su Proxy Read Timeout de 120 s. Medido con peticiones frías directas (relleno único, sin caché de prompt; 2026-10-01): 208.036 tokens (~960 KB de cuerpo) respondió en 12,9 s mientras que ~220k y ~286k tokens devolvieron **HTTP 524 `origin_response_timeout`** a los ~126 s; los mismos tamaños con caché cálida responden en ~10 s. El techo práctico para peticiones frías queda por tanto muy por debajo de las ventanas declaradas. Desde 1.0.0 el provider reclasifica un 524 en una petición estimada por encima de 200.000 tokens (`NAN_COLD_CACHE_CEILING_TOKENS`) como desbordamiento de contexto para que pi compacte y reintente en vez de quedarse colgado; un 524 en una petición menor se deja intacto (timeout transitorio genuino).

Modelos de imagen no-chat (disponibles vía `models.generateImages()` /
`getModelOfType("image", …)`, no a través de `/model`):

| Modelo           | Entrada       | Propósito                      |
| :--------------- | :------------ | :----------------------------- |
| `flux-2-klein`   | texto, imagen | Text-to-image + image-to-image |
| `qwen-image-2.1` | texto         | Text-to-image                  |

`minimax-h3` (generación de vídeo, listado por `/models` en vivo desde el 2026-11-10) también se clasifica como no-chat: nunca se registra como modelo de chat.

> [!NOTE]  
> `mimo-v2.6-flash` está servido por NaN; sus límites y modalidades vienen de los docs de NaN (comprobado 2026-09-25, cuotas recomprobadas 2026-09-29) y su nota sigue unida a la entrada generada.
>
> `mimo-v2.5` fue eliminado por NaN: ya no aparece ni en [los docs de NaN](https://nan.builders/docs/models) ni en la [lista de modelos del OpenAPI](https://nan.builders/openapi.json) (comprobado 2026-09-29), así que sale del catálogo — lo sustituye `mimo-v2.6-flash` (mismos límites 1,048,576 / 131,072 y cuota mensual de 1.0B). El consumo histórico de `mimo-v2.5` en `/nan-usage` sigue apareciendo en la sección de modelos no documentados.

---

**Clasificador de decisiones (no es un modelo de chat):** `qwen4-35b-a3b-decide` se sirve por la superficie de clasificadores de pi-ai (`getAllModels()` / `findOfType("classifier", "nan", "qwen4-35b-a3b-decide")`), nunca por la lista de modelos de chat. Responde preguntas estructuradas por `POST /v1/systemone` (`{ model, state, questions }`, texto más hasta 8 imágenes inline base64, `contextWindow: 262144`, `output_tokens: 0`) y `POST /v1/decisions` (`{ model, input, questions }` solo texto); su facturación es 12 créditos/M de entrada, 1,2 créditos/M de entrada cacheada en la ruta de decisions y 0 de salida. No está en la tabla de chat de arriba y nunca aparece en `/model` ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)).

## 🧠 Controles de razonamiento

**Umbral del circuit breaker de stream solo-razonamiento y cierre silencioso de respuestas.** El breaker del issue #63 deja de reintentar cortes deterministas de razonamiento-solo tras un conteo consecutivo, y la extensión del issue #116 aplica el mismo umbral a streams de `/v1/responses` que devuelven HTTP 200 y cierran sin evento terminal (ver la nota bajo la tabla de esfuerzo). Ajusta ambos con la variable `NAN_REASONING_BREAKER_THRESHOLD` o su contrapartida persistida en `nan-provider.json`:

| Ajuste                                                                                                                   | Valor                                        | Efecto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NAN_REASONING_BREAKER_THRESHOLD` (entorno) · `reasoningBreakerThreshold` (persistido en `<agentDir>/nan-provider.json`) | `2` (por defecto) · entero ≥ 1 · `0` / `off` | Cortes consecutivos de un modelo antes de que el turno pase a no reintentable (contador separado por clase de fallo: marcador razonamiento-solo vs cierre silencioso de `/v1/responses`). `0` / `off` desactiva ambos breakers por completo, así que todos los cortes siguen siendo reintentables. Un valor inválido vuelve a 2. Precedencia: entorno explícito → persistido → defecto. El guard se aplica a los modelos registrados por este provider; el marcador `nan_truncation` es específico de la pasarela NaN y el error de cierre silencioso de `/v1/responses` es del transporte responses de pi-ai, así que los mensajes terminales de otro provider nunca se reescriben. |

El parámetro `reasoning_effort` de NaN controla cuánto piensa el modelo antes de responder — pero el grado de control varía por modelo:

| Modelo                                                     | Effort de razonamiento                                                         | Cómo funciona                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| :--------------------------------------------------------- | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `glm5.3`, `glm5.3-flash`                                   | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | GLM no puede parar de razonar: los docs aplican `none` como `minimal`, su razonamiento más corto (unos pocos tokens), así que `thinking: "off"` envía `minimal` vía el `thinkingLevelMap` del catálogo. Valores más altos razonan más antes de responder. `glm5.3-flash` se midió en ~38 tokens de razonamiento con `minimal` (issue #16, 2026-09-27); `none` no lo suprime — se acepta y se aplica como `minimal` (sondeado 2026-12-11). `glm5.3-flash` declara la escalera de aceptación completa porque el endpoint la publica con `supports_none_reasoning_effort: false` ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)); `glm5.3` se queda en `minimal`..`max`                                           |
| `qwen3.6`, `gemma4`                                        | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | `none`/`minimal` omiten el razonamiento por completo; el resto limita la fase de razonamiento a 2K / 8K / 16K / 32K tokens. `thinking: "off"` envía `reasoning_effort: "none"` automáticamente vía el `thinkingLevelMap` del catálogo — y `minimal` también apaga el razonamiento, así que el mapa envía `none` para ambos (`minimal: "none"`, plegado del 2026-12-11). Los docs de NaN dicen que sin parámetro estos modelos razonan por defecto (presupuesto de 16,384 tokens), así que `off` debe ser explícito                                                                                                                                                                                                               |
| `deepseek-v4-flash`                                        | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | `none` deshabilita el razonamiento (0 tokens de razonamiento, respuesta completa); cualquier otro valor solo lo dirige — medido: 57 tokens de razonamiento con `low`, 63 omitiendo el parámetro y 109 con `minimal` (issue #16, re-sondado en vivo 2026-10-14). `thinking: "off"` envía `reasoning_effort: "none"` vía el `thinkingLevelMap` del catálogo — sin él el modelo se descontrola hasta `finish_reason: "length"` sin respuesta                                                                                                                                                                                                                                                                                        |
| `qwen3.8-flash`                                            | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | El razonamiento está encendido por defecto (`none` lo apaga, el resto dirige su profundidad). `thinking: "off"` envía `reasoning_effort: "none"`; su presupuesto se limita con `max_tokens`, que el gateway de NaN ahora respeta (issue #36), y hay un tope duro de razonamiento vía `thinking_budget`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `qwen4-max`                                                | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | `none` apaga el razonamiento, `minimal` a `max` lo dirigen, y `max_tokens` limita razonamiento **más** respuesta. Los docs recomiendan fijar un presupuesto: una respuesta abierta puede tardar muchos minutos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `mimo-v2.6-flash`                                          | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | `none` apaga el razonamiento; `minimal` se aplica como `low` y `xhigh` como `max`, así que el mapa envía el valor aplicado en esos dos. La escalera completa se declara porque el endpoint la publica ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). El razonamiento cuenta dentro de `max_tokens`. Medido en vivo 2026-10-14: `none` da 0 tokens de razonamiento con respuesta completa. Su ventana de contexto está fijada en 1.048.576 en vez de los 1.050.000 que anuncia el endpoint: cuatro sondas de frontera (2026-12-11) pararon todas en `prompt_tokens: 1,048,570`, así que la pasarela recorta la entrada a 2^20 y la cifra anunciada dejaría a pi construir una petición que la pasarela trunca |
| `qwen3.8-max`                                              | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | `none` apaga el razonamiento. `max_tokens` cubre razonamiento más respuesta (respuesta de NaN del 2026-12-14: tratar este modelo como `total` hasta que lo re-midan), así que el catálogo envía el campo clásico. Un presupuesto de razonamiento (`thinking_budget`) no se respeta en este modelo                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `qwen4-35b-a3b`                                            | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | Razona por defecto; `reasoning_effort: "none"` (o `enable_thinking: false`) lo apaga, así que `thinking: "off"` envía `none` vía el `thinkingLevelMap` del catálogo, y `minimal` también envía `none` (el mismo contrato "lo apaga" de qwen3.6/gemma4, plegado del 2026-12-11). Los docs lo dejaron fuera de la tabla de effort, pero el endpoint publica la escalera completa con `supports_none_reasoning_effort: true` (comprobado 2026-12-11, [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)), así que se declara cada nivel. `max_tokens` limita la respuesta a 65,536 tokens, razonamiento incluido                                                                                                       |
| `hy4`                                                      | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | Razona por defecto — la pasarela aplica `low` cuando la petición no nombra ningún nivel, y tu valor siempre gana. `none` lo apaga; `minimal` se transmite como `low` (la única aplicación que la tarjeta documenta, plegado del 2026-12-11). La escalera completa se declara porque el endpoint la publica ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). `max_tokens` limita razonamiento más respuesta                                                                                                                                                                                                                                                                                                     |
| `hy4-flash`                                                | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`               | Razona por defecto sin nivel por defecto; `reasoning_effort: "none"` lo apaga (ignora `enable_thinking`). La tarjeta no documenta aplicación para `minimal`, así que el alias llega literal a la pasarela. La escalera completa se declara porque el endpoint la publica ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). `max_tokens` limita razonamiento más respuesta, así que uno pequeño puede volver vacío                                                                                                                                                                                                                                                                                               |
| `kimi-k3.1-pro`, `deepseek-v4-pro`                         | `minimal` · `low` · `medium` · `high` · `xhigh` · `max` _(sin mapeo de `off`)_ | Los docs dejan a estos dos fuera del contrato de razonamiento y dicen que los alias de `none` **no están mapeados** en ellos, así que el catálogo declara la escalera de dirección pero no mapea `off`: `thinking: "off"` no envía ningún parámetro y decide el modelo                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `glm5.4`                                                   | `low` · `high` · `max`                                                         | No se puede apagar el razonamiento. La ficha declara exactamente esos tres valores y aplica `none`/`minimal` como `low` y `medium` como `high`, así que `thinking: "off"` envía `low` — el nivel que la pasarela aplicaría de todas formas — en vez de un valor que traduce. `xhigh` se acepta y se aplica como `max`                                                                                                                                                                                                                                                                                                                                                                                                            |
| `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` | `none` · `low` · `medium` · `high` · `max`                                     | `none` apaga el razonamiento, que es lo que envía `thinking: "off"`. `minimal` se aplica como `low` y `xhigh` como `max`, así que `xhigh` llega a la pasarela como `max`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `gpt-6.1-terra`                                            | `none` · `low` · `medium` · `high` · `xhigh`                                   | `none` apaga el razonamiento. `minimal` se aplica como `low` y `max` como `xhigh`, así que una petición de `max` llega a la pasarela como `xhigh`. Las function tools de chat se aceptan **exactamente con `reasoning_effort: none`** (las sondas en vivo del 2026-12-15), así que viajan con `thinking: off` y se quitan en cualquier otro nivel; usa `gpt-6.1-terra-responses` para herramientas con razonamiento activo ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110))                                                                                                                                                                                                                                     |
| `gpt-6.1-sol`, `gpt-6-astra`                               | `low` · `medium` · `high` · `xhigh`                                            | El razonamiento no se puede apagar (`none` se aplica como `low`), así que `thinking: "off"` envía `low`. `max` se aplica como `xhigh`. Las function tools responden 400 en `/v1/chat/completions` en cualquier modo, así que en pi usa los gemelos `gpt-6.1-sol-responses` / `gpt-6-astra-responses` para herramientas con razonamiento ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110))                                                                                                                                                                                                                                                                                                                        |

> [!NOTE]
> **Todos los modelos del catálogo exponen la escalera completa.** pi-ai solo ofrece `xhigh` y `max` cuando el `thinkingLevelMap` del modelo los declara (`getSupportedThinkingLevels`; si no, una petición de cualquiera de los dos se degrada en silencio a `high`), así que el catálogo lleva entradas de mapa en las veinticinco entradas (21 modelos de chat y sus cuatro gemelos `-responses`) y ambos quedan seleccionables. La pasarela ignora un nivel que no implementa, así que declararlo no cuesta nada — mientras que una entrada ausente lo hace inalcanzable en pi. En un modelo cuya ficha dice que la pasarela aplica un nivel como otro, el mapa envía el valor **aplicado** (`glm5.4` y los dos GPT que siempre razonan envían `low` para `off`; el trío Claude envía `max` para `xhigh`; los GPT envían `xhigh` para `max`; los siete modelos de diciembre envían además `low` para `minimal`, que es donde lo aplican sus fichas), así que pi nunca pide una traducción. `kimi-k3.1-pro` y `deepseek-v4-pro` exponen la escalera sin mapeo de `off`, porque sus docs dicen que el alias `none` no está mapeado en ellos.

> [!NOTE]  
> `maxTokens` puede cortar antes de la respuesta visible en algunos modelos. El caso medido es `deepseek-v4-flash`: `max_tokens=512` aún consumió 13,376 tokens de completación, todos de razonamiento (26x el techo, issue #16, 2026-09-27). `qwen3.8-max` era el otro candidato — sus docs dicen que `max_tokens` solo limita la respuesta visible — pero la sonda de 32/32 y la respuesta de NaN del 2026-12-14 lo hacen `total`, así que vuelve a enviar el `max_tokens` clásico (addendum de #101). `qwen3.8-flash` fue el caso del #34 (NaN confirmó el mismo comportamiento el 2026-11-11); el soporte de NaN confirmó el 2026-11-17 que el arreglo del gateway está desplegado y validado, así que el paquete 1.5.7 retiró el override provisional y vuelve a enviar el `max_tokens` clásico (issue #36). Según los docs del 2026-11-17, `max_tokens` sí cubre razonamiento más respuesta en `qwen4-max` (hasta 131.000), `hy4`/`hy4-flash` (hasta 64.000) y `mimo-v2.6-flash`; la ficha del 2026-12-04 dice lo mismo para `qwen4-35b-a3b` (limitado a 65,536 tokens, razonamiento incluido). Solo el razonamiento aún puede agotar el presupuesto completo y cerrar el turno con contenido vacío; ese corte lleva el marcador `reasoning_only_stream` de NaN; pi-ai lo reintenta, y a partir del corte consecutivo configurado del mismo modelo el guard deja de pedir reintento y falla el turno con la guía de arreglo en vez de gastar todo el presupuesto de reintentos ([#21](https://github.com/gtrabanco/pi-nan-provider/issues/21), [#63](https://github.com/gtrabanco/pi-nan-provider/issues/63), [#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)). El umbral es 2 por defecto y se configura con `NAN_REASONING_BREAKER_THRESHOLD` o `reasoningBreakerThreshold` en `<agentDir>/nan-provider.json` (gana el entorno; `0`/`off` desactiva el breaker). El guard se aplica a los modelos registrados por este provider únicamente; el marcador `nan_truncation` es específico de la pasarela NaN. Aparte, cuando la ruta `/v1/responses` de NaN responde HTTP 200 y cierra el stream SSE sin ningún evento `response.completed`, `response.incomplete` ni `response.failed`, pi-ai lanza `OpenAI Responses stream ended before a terminal response event`; el guard mantiene ese error reintentable durante el conteo consecutivo configurado y después falla el turno como no reintentable con un mensaje que nombra la pasarela de NaN, conserva el texto de pi-ai intacto y lleva `cf-ray`, `attempt_n`, `duration_ms` y el `request_id`/id de llamada capturado ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)).

## 🚀 Desarrollo

```bash
bun install
bun run generate-models   # Regenerar catálogo de fallback
bun test                  # Ejecutar todos los tests
bun run typecheck         # Typechecking (bun check --incremental)
bun run fmt               # Formatear el árbol (bun fmt); fmt:check solo verifica
bun bench/issue-69-sanitizer-single-pass/bench.ts   # Benchmarks y diferenciales (ver `bench/`)
```

Cada harness de medición vive en `bench/<unit>/` — un directorio por unidad, el
mismo esquema que usan los ledgers de issue. Son TypeScript normal, así que `bun
run typecheck` los cubre, y ninguno se publica: `docs/` es documentación y no
aloja ningún fichero ejecutable.

El gate pre-push local (`.githooks/pre-push`, activado por clon con
`git config core.hooksPath .githooks`) ejecuta la regeneración del catálogo,
`bun test` y `bun run typecheck` antes de un push y lo bloquea si alguno falla —
un push cuyos cambios son solo rutas de log de sesión lo salta, y cualquier otra
ruta lo mantiene (issue #77). `bun test` debe respetar el presupuesto de suite de
≤ 5 s registrado en `AGENTS.md`.

Cada cambio de código debe subir la versión de `package.json` en el mismo PR; los valores de
capacidad van en `scripts/manual-overrides.ts` con una nota de
procedencia, nunca editados a mano en el catálogo generado.

_Las versiones siguen semver estricto. CI publica automáticamente al hacer merge a `main`. Tras una
actualización, pi muestra el `CHANGELOG.md` de este paquete (`pi.changelogPath`, pi 1.5.0+)._

## 🙏 Créditos

La capa de admisión in-process ([#123](https://github.com/gtrabanco/pi-nan-provider/issues/123)) está inspirada en [`Javi3Code/jai-inference`](https://github.com/Javi3Code/jai-inference) (rate-limiter-adapter R2/R5/R6/R10 + nan-proxy). Gracias por publicar el diseño.
