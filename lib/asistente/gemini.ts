/**
 * Cliente mínimo de Gemini por REST, sin SDK.
 *
 * Por qué a mano y no con el Vercel AI SDK: para un solo endpoint y un solo
 * proveedor, el SDK actual (v7) pide Node 22 y este proyecto declara Node 20.
 * Son ~150 líneas contra una dependencia mayor que además no aporta nada acá
 * (no hay tools, no hay multi-proveedor, no hay persistencia). Si más adelante
 * hace falta llamar herramientas o cambiar de proveedor, se migra.
 */

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export type MensajeChat = {
  rol: "user" | "assistant";
  texto: string;
};

export class ErrorAsistente extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ErrorAsistente";
  }
}

/**
 * Modelo por defecto. Se puede cambiar sin tocar código con ASISTENTE_MODELO.
 *
 * `gemini-2.5-*` sigue apareciendo en /v1beta/models pero la API lo rechaza con
 * 404 "no longer available to new users" para keys creadas después del corte.
 * Los modelos 3.5 son los que responden hoy.
 */
export const MODELO_POR_DEFECTO = "gemini-3.5-flash";

type ParteRespuesta = { text?: string; thought?: boolean };
type Candidato = {
  content?: { parts?: ParteRespuesta[] };
  finishReason?: string;
};

function clave(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ErrorAsistente("Falta GEMINI_API_KEY en el entorno", 503);
  }
  return apiKey;
}

/**
 * Los modelos "flash" de la familia 3.x razonan antes de contestar y ese
 * razonamiento consume `maxOutputTokens`. Con un tope chico la respuesta llega
 * vacía con finishReason MAX_TOKENS. Apagarlo explícitamente es lo que hace que
 * el asistente conteste y no gaste el doble.
 */
function configuracion(maxTokens: number, temperature: number, conThinking: boolean) {
  return {
    temperature,
    topP: 0.9,
    maxOutputTokens: maxTokens,
    ...(conThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };
}

function contenido(mensajes: MensajeChat[]) {
  return mensajes.map((m) => ({
    role: m.rol === "assistant" ? "model" : "user",
    parts: [{ text: m.texto }],
  }));
}

/**
 * Pide a Gemini y normaliza el error. Si el modelo no acepta `thinkingConfig`
 * (400 con la palabra thinking en el mensaje), reintenta sin el parámetro en vez
 * de atar el código a una familia de modelos.
 */
async function pedir(args: {
  url: string;
  cuerpo: (conThinking: boolean) => unknown;
  signal?: AbortSignal;
}): Promise<Response> {
  const apiKey = clave();

  const enviar = (conThinking: boolean) =>
    fetch(args.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(args.cuerpo(conThinking)),
      signal: args.signal,
    });

  let respuesta = await enviar(true);
  if (respuesta.ok) return respuesta;

  const detalle = await respuesta.text().catch(() => "");

  // Los modelos lite rechazan `thinkingConfig` con un 400 genérico
  // ("Request contains an invalid argument"), sin nombrar el parámetro. Por eso
  // el reintento va por status y no por texto: un 400 al pedir no se arregla
  // solo, así que el segundo intento es barato y evita atar el código a una
  // familia de modelos.
  if (respuesta.status === 400) {
    respuesta = await enviar(false);
    if (respuesta.ok) return respuesta;

    const segundo = await respuesta.text().catch(() => "");
    throw new ErrorAsistente(
      segundo.slice(0, 300) || `Gemini respondió ${respuesta.status}`,
      respuesta.status,
    );
  }

  // El mensaje de Google es el que sirve para diagnosticar (modelo retirado,
  // cuota, key mal). Se recorta para no llenar los logs.
  throw new ErrorAsistente(
    detalle.slice(0, 300) || `Gemini respondió ${respuesta.status}`,
    respuesta.status || 502,
  );
}

/**
 * Respuesta completa, sin streaming. Se usa para el resumen de derivación, que
 * no se muestra en pantalla.
 */
export async function generarTexto(opciones: {
  sistema?: string;
  mensajes: MensajeChat[];
  maxTokens: number;
  temperature?: number;
  modelo?: string;
  signal?: AbortSignal;
}): Promise<string> {
  const modelo = opciones.modelo || process.env.ASISTENTE_MODELO || MODELO_POR_DEFECTO;
  const temperatura = opciones.temperature ?? 0.5;
  // Los lite no soportan thinkingConfig y devuelven 400. Evitamos el viaje.
  const admiteThinking = !/lite/i.test(modelo);

  const respuesta = await pedir({
    url: `${BASE}/${encodeURIComponent(modelo)}:generateContent`,
    cuerpo: (conThinking) => ({
      ...(opciones.sistema
        ? { systemInstruction: { parts: [{ text: opciones.sistema }] } }
        : {}),
      contents: contenido(opciones.mensajes),
      generationConfig: configuracion(
        opciones.maxTokens,
        temperatura,
        conThinking && admiteThinking,
      ),
    }),
    signal: opciones.signal,
  });

  const json = (await respuesta.json().catch(() => null)) as {
    candidates?: Candidato[];
  } | null;

  const partes = json?.candidates?.[0]?.content?.parts ?? [];
  return partes
    .filter((p) => !p.thought && p.text)
    .map((p) => p.text)
    .join("")
    .trim();
}

/**
 * Lee el SSE de Gemini y va devolviendo texto plano.
 *
 * Gemini corta una misma respuesta en varios eventos, así que acumular no es
 * opcional: quien consuma esto tiene que tratar cada chunk como un fragmento.
 */
export async function* transmitirTexto(opciones: {
  sistema: string;
  mensajes: MensajeChat[];
  maxTokens: number;
  modelo?: string;
  signal?: AbortSignal;
}): AsyncGenerator<string> {
  const modelo = opciones.modelo || process.env.ASISTENTE_MODELO || MODELO_POR_DEFECTO;

  const respuesta = await pedir({
    url: `${BASE}/${encodeURIComponent(modelo)}:streamGenerateContent?alt=sse`,
    cuerpo: (conThinking) => ({
      systemInstruction: { parts: [{ text: opciones.sistema }] },
      contents: contenido(opciones.mensajes),
      generationConfig: configuracion(opciones.maxTokens, 0.5, conThinking),
    }),
    signal: opciones.signal,
  });

  if (!respuesta.body) {
    throw new ErrorAsistente("Gemini no devolvió cuerpo", 502);
  }

  const lector = respuesta.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await lector.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Los eventos SSE se separan por línea en blanco; nos alcanza con cortar
      // por salto de línea y quedarnos con las que empiezan con "data:".
      const lineas = buffer.split("\n");
      buffer = lineas.pop() ?? "";

      for (const linea of lineas) {
        const limpia = linea.trim();
        if (!limpia.startsWith("data:")) continue;

        const payload = limpia.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        let json: { candidates?: Candidato[] };
        try {
          json = JSON.parse(payload);
        } catch {
          // Un evento partido no debería llegar acá (el buffer ya lo cubre),
          // pero si llega preferimos perder ese fragmento antes que romper.
          continue;
        }

        const partes = json.candidates?.[0]?.content?.parts;
        if (!partes) continue;

        for (const parte of partes) {
          // `thought` viene en true cuando el modelo devuelve su razonamiento.
          // Nunca debe llegar al usuario.
          if (parte.thought) continue;
          if (parte.text) yield parte.text;
        }
      }
    }
  } finally {
    await lector.cancel().catch(() => {});
  }
}
