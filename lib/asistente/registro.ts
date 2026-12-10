/**
 * Registro de turnos para análisis.
 *
 * No escribe a Postgres: manda un POST a un webhook de n8n, que corre en el
 * mismo VPS que `kier-db` y sí llega al host interno. El sitio vive en Vercel y
 * no puede hablar con un contenedor de Docker de otro servidor; exponer Postgres
 * a internet para esto sería peor que el problema.
 *
 * Si `ASISTENTE_REGISTRO_URL` no está configurada, no hace nada: el asistente
 * funciona igual. Si el webhook falla, tampoco rompe la respuesta.
 */
export type TurnoRegistrado = {
  /** Id anónimo por pestaña; permite reconstruir la conversación. */
  sesion: string;
  pregunta: string;
  respuesta: string;
  derivo: boolean;
  idioma: "es" | "en";
  modelo: string;
  /** Milisegundos desde que entró el request hasta la respuesta completa. */
  ms: number;
  /** Código o etiqueta si el turno falló. */
  error?: string;
};

export async function registrarTurno(turno: TurnoRegistrado): Promise<void> {
  const url = process.env.ASISTENTE_REGISTRO_URL;
  if (!url) return;

  const token = process.env.ASISTENTE_REGISTRO_TOKEN;

  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-asistente-token": token } : {}),
      },
      body: JSON.stringify({
        ...turno,
        // El recorte es del lado del servidor por si el modelo se fue de largo.
        pregunta: turno.pregunta.slice(0, 2000),
        respuesta: turno.respuesta.slice(0, 4000),
        creado_en: new Date().toISOString(),
      }),
      // No queremos que un n8n colgado retenga la función de Vercel.
      signal: AbortSignal.timeout(2500),
    });
  } catch (error) {
    // Se pierde el turno, no la conversación: el usuario ya tiene su respuesta.
    console.warn(
      "[asistente] no se pudo registrar el turno:",
      error instanceof Error ? error.message : error,
    );
  }
}
