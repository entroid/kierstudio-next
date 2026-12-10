/**
 * Textos del asistente web.
 *
 * El nombre y el rol viven en `lib/asistente/personalidad.ts` (los usa también
 * el prompt del servidor). Acá queda solo el saludo, que necesita el
 * placeholder `{nombre}` para no duplicar la identidad en dos idiomas.
 */
export const asistente = {
  saludo:
    "Hola, soy {nombre}, la asistente de Kier Studio. ¿Tenés alguna idea o proyecto dando vueltas que te gustaría discutir? Si preferís, también te cuento qué hacemos y cómo trabajamos.",

  abrir: "Abrir asistente",
  cerrar: "Cerrar asistente",
  reiniciar: "Empezar de nuevo",

  sugerencias: [
    "¿Qué hace Kier Studio?",
    "¿Cómo es el diagnóstico?",
    "¿Qué automatizaron en Oil & Gas?",
  ],

  placeholder: "Escribí tu pregunta…",
  enviar: "Enviar",
  escribiendo: "Escribiendo…",

  humano: "Hablar con una persona",

  ctaTitulo: "¿Querés hacer una consulta gratuita?",
  ctaBoton: "Abrir WhatsApp",
  ctaNota: "La primera charla es sin cargo.",

  aviso: "Kira es una asistente con IA. No compartas datos sensibles.",
  error: "No pude responder. Probá de nuevo o escribinos por WhatsApp.",
  limite: "Llegamos al límite de esta charla. Seguimos por WhatsApp.",
};
