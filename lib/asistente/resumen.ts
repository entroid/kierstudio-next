/**
 * Resumen de la conversación para el traspaso a una persona.
 *
 * Sin esto, el link de WhatsApp lleva solo el último mensaje: la persona del
 * equipo abre el chat sin saber quién es el cliente, qué contó ni qué quiere.
 *
 * El texto lo escribe el cliente, no el asistente: es él quien manda el
 * mensaje. Por eso va en primera persona, sin narrar lo que el bot respondió y
 * sin aclarar qué datos faltan. Si el resumen dijera "un cliente cuyo nombre no
 * figura", el que lo envía sería el bot, no la persona.
 */
import { ErrorAsistente, generarTexto, type MensajeChat } from "./gemini";

const SISTEMA = `Sos la persona que acaba de hablar con el asistente de Kier Studio y le
escribe al equipo por WhatsApp.

Escribí en estilo telegráfico: frases nominales, sin pronombres y sin "tengo",
"hago", "quiero", "manejo". Mal: "Tengo una empresa de gas y hago las facturas a
mano". Bien: "Empresa de gas. Facturación a mano en Excel, 400 por mes. Busca el
diagnóstico."

2 a 5 líneas, cada una empieza con "- ". Texto plano, sin negritas, sin saludo.

Solo lo útil para retomar: rubro, qué tarea le come horas, con qué trabaja hoy
(Excel, Tango, papel, un sistema propio), volumen, y qué busca (diagnóstico,
automatización, una app, un sitio).

No incluyas saludos, bromas, ni preguntas que ya se respondieron. Si no dio su
nombre, no lo menciones. No repitas lo que el asistente le explicó. No inventes.`;

const MAX_CARACTERES_RESUMEN = 500;

/**
 * Modelo del resumen, aparte del de la conversación: es una tarea de extracción,
 * no de redacción, y el lite lo hace en ~2 s. Con el flash tardaba 8-13 s.
 */
const MODELO_RESUMEN =
  process.env.ASISTENTE_MODELO_RESUMEN || "gemini-3.5-flash-lite";

/** Saludos y muletillas: no aportan nada al traspaso. */
const RUIDO =
  /^(hola|holi|buenas|buen día|buenas tardes|buenas noches|hey|qué tal|como va|cómo va|gracias|dale|ok|oka|listo|perfecto|jaja+|jeje+|sí|si|no|claro|genial|bárbaro)\b/i;

function resumenDeRespaldo(mensajes: MensajeChat[]): string {
  const suyos = mensajes
    .filter((m) => m.rol === "user")
    .map((m) => m.texto.trim())
    .filter((texto) => texto.length >= 20 && !RUIDO.test(texto));

  const elegidos = (suyos.length ? suyos : mensajes.filter((m) => m.rol === "user").map((m) => m.texto.trim()))
    .slice(-4);

  return elegidos
    .map((texto) => `- ${texto.slice(0, 140)}`)
    .join("\n")
    .slice(0, MAX_CARACTERES_RESUMEN);
}

function transcripcion(mensajes: MensajeChat[]): string {
  // Últimos 6 mensajes: el arranque suele ser saludo y el final es lo que
  // importa. Menos texto también es menos latencia.
  return mensajes
    .slice(-6)
    .map((m) => `${m.rol === "user" ? "Cliente" : "Asistente"}: ${m.texto.trim().slice(0, 300)}`)
    .join("\n");
}

/**
 * Deja solo las viñetas: el modelo se escapa con markdown aunque se le pida
 * texto plano, y colapsar los saltos de línea rompería la lista.
 */
function limpiar(crudo: string): string {
  return crudo
    .replace(/\*\*|__|`/g, "")
    .split("\n")
    .map((linea) => linea.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((linea) => `- ${linea.replace(/^[-•*]\s*/, "")}`)
    .join("\n")
    .slice(0, MAX_CARACTERES_RESUMEN);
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
      maxTokens: 200,
      temperature: 0.2,
      modelo: MODELO_RESUMEN,
      // Si tarda más que esto, el usuario está esperando un botón: mejor el
      // respaldo que una espera.
      signal: AbortSignal.timeout(8000),
    });

    const limpio = limpiar(crudo);
    return limpio || respaldo;
  } catch (error) {
    if (!(error instanceof ErrorAsistente) || error.status !== 499) {
      console.warn("[asistente] resumen de derivación falló, uso respaldo", error);
    }
    return respaldo;
  }
}
