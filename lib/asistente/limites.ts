/**
 * Constantes compartidas entre servidor y cliente.
 *
 * Viven aparte de `reglas.ts` a propósito: ese archivo importa el contexto
 * completo del estudio, y un componente cliente que lo importe arrastraría
 * todo el texto al bundle del navegador.
 */
export const MARCADOR_DERIVAR = "[[DERIVAR]]";

/**
 * Cuántos mensajes viajan al modelo en cada turno. Son 8 intercambios: alcanza
 * para que recuerde el nombre y el proyecto, y no infla el costo por turno.
 * El tope existe porque el cliente manda toda la charla y sin límite el prompt
 * crece sin techo.
 */
export const MAX_MENSAJES_HISTORIAL = 16;
export const MAX_CARACTERES_MENSAJE = 800;
export const MAX_TOKENS_SALIDA = 400;

/** Tope de mensajes del usuario por charla, antes de ofrecer WhatsApp. */
export const MAX_MENSAJES_SESION = 15;

export type Idioma = "es" | "en";
