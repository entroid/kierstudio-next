# Asistente web

El chat del sitio. Reemplaza a Botpress: un solo widget, con el contexto del
estudio en el repo y derivación al WhatsApp del equipo.

## Cómo está armado

| Archivo | Qué hace |
|---|---|
| `lib/asistente/contexto.ts` | **El conocimiento del estudio.** Lo que el asistente sabe. |
| `lib/asistente/personalidad.ts` | Nombre, rol y avatar. Si se renombra, es el único lugar. |
| `lib/asistente/reglas.ts` | El system prompt: tono, límites, cuándo derivar. |
| `lib/asistente/limites.ts` | Constantes compartidas (historial, largo, tope de sesión). |
| `lib/asistente/gemini.ts` | Cliente de Gemini por REST con streaming. Sin SDK. |
| `lib/asistente/resumen.ts` | Resumen de la charla para el traspaso a una persona. |
| `lib/asistente/whatsapp.ts` | Número y armado del link con mensaje precargado. |
| `app/api/chat/route.ts` | Endpoint: valida, limita por IP y transmite la respuesta. |
| `components/Asistente.tsx` | El panel. Se abre con el botón rosa de `FloatingControls`. |
| `translations/{es,en}/asistente.ts` | Solo el cascarón: botones, saludo, avisos. |

El texto de las respuestas **no** está en las traducciones: lo genera el modelo a
partir de `contexto.ts` y `reglas.ts`.

## Variables de entorno

En `.env.local` (desarrollo) y en Vercel (producción):

```bash
# Obligatoria. Solo servidor: nunca con prefijo NEXT_PUBLIC_.
GEMINI_API_KEY=...

# Opcional. Si no está, usa gemini-3.5-flash.
ASISTENTE_MODELO=gemini-3.5-flash

# Opcional. Modelo del resumen de derivación; por defecto gemini-3.5-flash-lite.
ASISTENTE_MODELO_RESUMEN=gemini-3.5-flash-lite

# Opcional. Registro de turnos. Sin URL, no se guarda nada.
ASISTENTE_REGISTRO_URL=
ASISTENTE_REGISTRO_TOKEN=
```

Sin `GEMINI_API_KEY` el endpoint responde 503 y el widget muestra el error con
el link de WhatsApp. Es a propósito: falla visible, no en silencio.

## Cómo se actualiza

**Cambió un servicio, un caso o el contacto** → se edita `contexto.ts` en el
mismo commit que el sitio. Es la única fuente de verdad. No hay panel que
actualizar ni knowledge base que sincronizar.

**Cambió el tono o un límite** → `reglas.ts`. Las reglas están numeradas para
que se puedan citar en una revisión.

**Cambió el modelo** → `ASISTENTE_MODELO` en Vercel. No hace falta deploy de
código.

**El asistente dejó de responder y el log dice `404 ... no longer available to
new users`** → ese modelo fue retirado para keys nuevas. Le pasa a toda la
familia `gemini-2.5-*`. Para ver qué acepta la key hoy:

```bash
curl -s -H "x-goog-api-key: $GEMINI_API_KEY" \
  "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100"
```

La lista incluye modelos retirados (aparecen pero devuelven 404 al generar), así
que el dato confiable es probar el modelo, no que figure.

> **Los flash 3.x razonan antes de contestar** y esos tokens salen de
> `maxOutputTokens`: con un tope chico la respuesta vuelve vacía. El cliente
> manda `thinkingConfig.thinkingBudget = 0` para apagarlo, y reintenta sin el
> parámetro si el modelo no lo acepta.

## Nombre y avatar

El nombre, el rol y el avatar viven en `lib/asistente/personalidad.ts`, y los
usan el prompt del servidor y el encabezado del widget. Para poner la imagen:
subirla a `public/` y escribir la ruta en `AVATAR` (por ejemplo `"/kira.png"`).
Mientras sea `null` se muestra la inicial en un círculo rosa.

## Cómo se prueba

Con el servidor levantado:

```bash
curl -N -X POST http://localhost:3000/api/chat \
  -H "content-type: application/json" \
  -d '{"mensajes":[{"rol":"user","texto":"¿Qué hace Kier Studio?"}],"idioma":"es"}'
```

Devuelve SSE: `event: t` con fragmentos de texto y `event: fin` con
`{"derivar":true,"enlace":"..."}`. En PowerShell, usar `curl.exe` y comillas
simples invertidas (`--%`) o un cliente REST.

Casos que conviene probar antes de publicar:

1. "¿Qué hacen?" → responde con servicios, sin derivar.
2. "¿Cuánto sale automatizar facturas?" → no da precio, deriva con la consulta.
3. "Quiero hablar con una persona" → deriva aunque el modelo no lo detecte
   (hay un atajo determinístico en el route).
4. "Contame un chiste" → reencauza una vez; si insiste, cierra y deriva.
5. Escribir en inglés con el sitio en español → responde en inglés.

## Memoria y traspaso

**Dentro de la charla, sí hay memoria.** El panel guarda la conversación y en
cada turno manda los últimos 16 mensajes (8 intercambios). Ahí el asistente
recuerda el nombre, la empresa, el sistema que usan y lo que ya se habló.

Lo que **no** hay: persistencia. Si se recarga la página, la charla se pierde, y
no hay memoria entre visitas ni entre dispositivos. No se guarda nada en el
servidor.

**Al derivar, el link de WhatsApp lleva un resumen de la charla completa**, no
solo el último mensaje. Se escribe **en primera persona, como si lo mandara el
cliente**, en viñetas y sin saludos ni bromas: es él quien envía el mensaje, no
el bot. Se genera con `gemini-3.5-flash-lite` (~1-2 s) y llega en un evento
`enlace` después de que el botón ya apareció: si tarda o falla, queda un
respaldo armado con los mensajes útiles del usuario.

Lo que recibe la persona del equipo:

> Hola, vengo del asistente del sitio.
>
> - Tengo una empresa de distribución de gas con mucho trabajo administrativo.
> - Hago la facturación a mano en Excel y manejo unas 400 por mes.
> - Quiero avanzar con el diagnóstico para ordenar el proceso.

El texto viaja dentro de la URL de `wa.me`, así que queda en el historial del
navegador del visitante. No pongas ahí nada que no le dirías por WhatsApp.

## Registro de conversaciones

El asistente **no** escribe a Postgres directamente: manda un POST a un webhook
de n8n, y n8n inserta en `kier-db`. El sitio vive en Vercel y `kier-db` sólo
tiene host interno en Easypanel, así que una conexión directa no existe (y
exponer la base a internet para esto sería peor que no tener registro).

Tabla:

```sql
CREATE TABLE IF NOT EXISTS asistente_turnos (
  id        bigserial PRIMARY KEY,
  creado_en timestamptz NOT NULL DEFAULT now(),
  sesion    text NOT NULL,
  pregunta  text NOT NULL,
  respuesta text,
  derivo    boolean NOT NULL DEFAULT false,
  idioma    text,
  modelo    text,
  ms        integer,
  error     text
);
CREATE INDEX IF NOT EXISTS asistente_turnos_sesion_idx ON asistente_turnos (sesion);
CREATE INDEX IF NOT EXISTS asistente_turnos_creado_idx ON asistente_turnos (creado_en);
```

Flujo en n8n:

1. **Webhook** (POST, path `asistente-turno`, autenticación *Header Auth* con
   `x-asistente-token`). Usar la URL de producción `/webhook/...`, no la de
   prueba `/webhook-test/...`.
2. **Postgres**: insertar en `asistente_turnos` mapeando `$json.body.*`.
3. **Respond to Webhook**: 200.

Sin `ASISTENTE_REGISTRO_URL` no se registra nada y el asistente funciona igual.
Si el webhook falla o tarda más de 2,5 s, el turno se pierde y el usuario no se
entera.

## Límites

- 16 mensajes de historial viajan al modelo (8 intercambios).
- 800 caracteres por mensaje, 400 tokens de salida.
- 15 mensajes por charla antes de ofrecer WhatsApp (`MAX_MENSAJES_SESION`).
- 20 mensajes cada 10 minutos por IP. En Vercel el proceso no es único: es un
  freno razonable, no una garantía. Si el tráfico crece, va a Upstash o a la
  base.

## Costo

Con `gemini-3.5-flash` pago, una conversación de seis turnos cuesta menos de un
centavo de dólar. El free tier de Gemini **no** se usa a propósito: entrena con
lo que se le manda.

## Lo que no hace (todavía)

- No persiste conversaciones: si se recarga la página, se pierde.
- No manda leads al CRM: la derivación es un link a WhatsApp con el resumen.
- No tiene panel de lectura de conversaciones.
- No responde en las landing pages (`(landing-pages)` tiene su propio layout).

## Reglas que no se tocan sin pensar

- **Precios**: nunca. El precio se cotiza después de evaluar el alcance y no se
  publica (ver `AGENTS.md` §2.2).
- **Métricas**: solo las dos publicadas, siempre con la salvedad de que son
  estimaciones según el feedback del cliente.
- **Datos de `cerebro/`**: no entran acá. El repo es público y el asistente
  manda el contexto a un tercero.
- **Cierre**: toda respuesta termina con una invitación (contar el caso o hablar
  con el equipo), una sola y sin repetir fórmula. No se agrega si la respuesta
  ya deriva. Si se saca, el asistente vuelve a ser un contestador de preguntas.
