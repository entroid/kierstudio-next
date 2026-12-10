/**
 * Identidad del asistente.
 *
 * Un solo lugar para el nombre, el rol y el avatar: los usa el prompt del
 * servidor (`reglas.ts`) y el encabezado del widget. Si se renombra, se cambia
 * acá y en ningún otro lado.
 */
export const NOMBRE = "Kira";

export const ROL: Record<"es" | "en", string> = {
  es: "Asistente de Kier",
  en: "Kier Assistant",
};

/**
 * Avatar del widget. `null` = círculo con la inicial del nombre.
 * Cuando esté la imagen: subirla a `public/` y poner acá la ruta, por ejemplo
 * `"/kira.png"`.
 */
export const AVATAR: string | null = null;
