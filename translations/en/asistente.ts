/**
 * Web assistant copy. Kept structurally identical to `es/asistente.ts`.
 * Name and role live in `lib/asistente/personalidad.ts`.
 */
export const asistente = {
  saludo:
    "Hi, I'm {nombre}, the Kier Studio assistant. Is there an idea or a project on your mind you'd like to talk through? If not, I can tell you what we do and how we work.",

  abrir: "Open assistant",
  cerrar: "Close assistant",
  reiniciar: "Start over",

  sugerencias: [
    "What does Kier Studio do?",
    "How does the diagnostic work?",
    "What did you automate in Oil & Gas?",
  ],

  placeholder: "Type your question…",
  enviar: "Send",
  escribiendo: "Typing…",

  humano: "Talk to a person",

  ctaTitulo: "Would you like a free consultation?",
  ctaBoton: "Open WhatsApp",
  ctaNota: "The first conversation is free.",

  aviso: "Kira is an AI assistant. Don't share sensitive data.",
  error: "I couldn't answer. Try again or message us on WhatsApp.",
  limite: "We reached the limit for this chat. Let's continue on WhatsApp.",
};
