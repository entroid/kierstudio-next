/**
 * El WhatsApp del estudio, en un solo lugar.
 *
 * Hoy el número también está escrito a mano en Footer, CTA y landings. Este
 * módulo no los toca (cada cambio en esas secciones merece su propio commit):
 * el asistente lo usa para armar el link de derivación con el resumen de la
 * conversación ya escrito.
 */
export const WHATSAPP_NUMERO = "5493417211814";

export const WHATSAPP_VISIBLE = "+54 9 341 7211814";

/** Link de WhatsApp con el mensaje precargado. */
export function enlaceWhatsApp(mensaje?: string): string {
  const base = `https://wa.me/${WHATSAPP_NUMERO}`;
  if (!mensaje) return base;
  return `${base}?text=${encodeURIComponent(mensaje)}`;
}
