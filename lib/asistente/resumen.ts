/**
 * Resumen de la conversación para el traspaso a una persona.
 *
 * Sin esto, el link de WhatsApp lleva solo el último mensaje: la persona del
 * equipo abre el chat sin saber quién es el cliente, qué contó ni qué quiere.
 * El resumen se genera con el mismo modelo y una llamada corta, solo cuando se
 * deriva. Si falla o tarda, cae en un resumen armado con los mensajes del
 * usuario: peor redacción, misma información.
 */
import { ErrorAsistente, generarTexto, type MensajeChat } from "./gemini";

const SISTEMA = `Sos el asistente de Kier Studio. Tu tarea es resumir una conversación
para que una persona del equipo la retome por WhatsApp sin haberla leído.

Escribí entre 2 y 4 líneas, en español, en texto plano (sin markdown, sin listas,
sin saludo, sin firmar).

Incluí, solo si aparecieron en la conversación:
- Nombre de la persona y datos de contacto (email, teléfono, empresa).
- Qué quiere resolver o qué proyecto quiere discutir.
- Datos concretos que haya dado: volumen, sistema que usa, plazos, tamaño del
  equipo, presupuesto si lo mencionó.
- Cualquier cosa que haya que saber antes de responderle.

No inventes nada. Si un dato no está, no lo menciones ni lo pongas como
"desconocido". Empezá directamente por lo más importante: quién es y qué quiere.`;

const MAX_CARACTERES_RESUMEN = 600;

/**
 * Modelo del resumen, aparte del de la conversación: es una tarea de extracción,
 * no de redacción, y el lite lo hace en ~2 s. Con el flash tardaba 8-13 s.
 */
const MODELO_RESUMEN =
  process.env.ASISTENTE_MODELO_RESUMEN || "gemini-3.5-flash-lite";

function resumenDeRespaldo(mensajes: MensajeChat[]): string {
  const suyos = mensajes
    .filter((m) => m.rol === "user")
    .map((m) => m.texto.trim())
    .filter(Boolean);

  return suyos.join(" · ").slice(0, MAX_CARACTERES_RESUMEN);
}

function transcripcion(mensajes: MensajeChat[]): string {
  return mensajes
    .map((m) => `${m.rol === "user" ? "Cliente" : "Asistente"}: ${m.texto.trim()}`)
    .join("\n")
    .slice(0, 6000);
}

export async function resumirConversacion(mensajes: MensajeChat[]): Promise<string> {
  const respaldo = resumenDeRespaldo(mensajes);

  // Un solo mensaje del usuario no necesita resumen: ya es el resumen.
  const delUsuario = mensajes.filter((m) => m.rol === "user");
  if (delUsuario.length < 2) return respaldo;

  try {
    const crudo = await generarTexto({
      sistema: SISTEMA,
      mensajes: [{ rol: "user", texto: transcripcion(mensajes) }],
      maxTokens: 260,
      temperature: 0.2,
      modelo: MODELO_RESUMEN,
      // Si tarda más que esto, el usuario está esperando un botón: mejor el
      // respaldo que una espera.
      signal: AbortSignal.timeout(6000),
    });

    const limpio = crudo
      // El modelo se escapa con markdown aunque se le pida texto plano.
      .replace(/\*\*|__|`/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_CARACTERES_RESUMEN);
    return limpio || respaldo;
  } catch (error) {
    if (!(error instanceof ErrorAsistente) || error.status !== 499) {
      console.warn("[asistente] resumen de derivación falló, uso respaldo", error);
    }
    return respaldo;
  }
}
