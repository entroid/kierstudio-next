import type { NextRequest } from "next/server";
import {
  MAX_CARACTERES_MENSAJE,
  MAX_MENSAJES_HISTORIAL,
  MAX_TOKENS_SALIDA,
  MARCADOR_DERIVAR,
  construirSistema,
  type Idioma,
} from "@/lib/asistente/reglas";
import {
  ErrorAsistente,
  MODELO_POR_DEFECTO,
  transmitirTexto,
  type MensajeChat,
} from "@/lib/asistente/gemini";
import { enlaceWhatsApp } from "@/lib/asistente/whatsapp";
import { resumirConversacion } from "@/lib/asistente/resumen";
import { registrarTurno } from "@/lib/asistente/registro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Límite por IP. En Vercel el proceso no es único, así que esto es un freno
 * razonable y no una garantía: alcanza para que nadie queme la cuota en un
 * rato. Si algún día hay más tráfico, va a Upstash o a la base.
 */
const VENTANA_MS = 10 * 60 * 1000;
const MAX_POR_VENTANA = 20;
const registro = new Map<string, number[]>();

function permitido(ip: string): boolean {
  const ahora = Date.now();
  const previos = (registro.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);

  if (previos.length >= MAX_POR_VENTANA) {
    registro.set(ip, previos);
    return false;
  }

  previos.push(ahora);
  registro.set(ip, previos);

  // Poda barata para que el Map no crezca sin techo en una instancia viva.
  if (registro.size > 500) {
    for (const [clave, tiempos] of registro) {
      if (!tiempos.some((t) => ahora - t < VENTANA_MS)) registro.delete(clave);
    }
  }

  return true;
}

/**
 * Atajo determinístico: hay pedidos de humano que el modelo no debería tener
 * que clasificar. Si el texto pide WhatsApp o una persona, derivamos igual.
 * Bilingüe a propósito: la interfaz puede estar en español y el mensaje en
 * inglés.
 */
const PIDE_HUMANO =
  /\b(whats\s?app|humano|human|persona real|real person|hablar con (alguien|una persona|el equipo)|speak to (someone|a person|the team)|talk to (someone|a person|the team)|derivar|derivame|pasame con)\b/i;

function esMensajeValido(valor: unknown): valor is MensajeChat {
  if (!valor || typeof valor !== "object") return false;
  const m = valor as Record<string, unknown>;
  return (
    (m.rol === "user" || m.rol === "assistant") &&
    typeof m.texto === "string" &&
    m.texto.trim().length > 0 &&
    m.texto.length <= MAX_CARACTERES_MENSAJE
  );
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "desconocida";

  if (!permitido(ip)) {
    return new Response(
      JSON.stringify({ error: "Demasiados mensajes seguidos. Probá en unos minutos." }),
      { status: 429, headers: { "content-type": "application/json" } },
    );
  }

  // Un historial legítimo no llega ni cerca de esto; un cuerpo enorme es abuso
  // o un cliente roto, y no vale la pena parsearlo.
  const largoDeclarado = Number(req.headers.get("content-length") ?? 0);
  if (largoDeclarado > 20_000) {
    return new Response(JSON.stringify({ error: "Mensaje demasiado largo" }), {
      status: 413,
      headers: { "content-type": "application/json" },
    });
  }

  let cuerpo: { mensajes?: unknown; idioma?: unknown; sesion?: unknown };
  try {
    cuerpo = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Cuerpo inválido" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const crudos = Array.isArray(cuerpo.mensajes) ? cuerpo.mensajes : [];
  const validos = crudos.filter(esMensajeValido);
  // Al modelo le mandamos una ventana; al resumen de derivación, más historia,
  // porque ahí importa lo que dijo al principio (nombre, empresa, volumen).
  const mensajes = validos.slice(-MAX_MENSAJES_HISTORIAL);

  if (mensajes.length === 0 || mensajes[mensajes.length - 1].rol !== "user") {
    return new Response(JSON.stringify({ error: "Falta el mensaje del usuario" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const idioma: Idioma = cuerpo.idioma === "en" ? "en" : "es";
  const ultimo = mensajes[mensajes.length - 1].texto;
  const yaPidioHumano = PIDE_HUMANO.test(ultimo);
  const inicio = Date.now();
  const modelo = process.env.ASISTENTE_MODELO || MODELO_POR_DEFECTO;
  const sesion =
    typeof cuerpo.sesion === "string" && cuerpo.sesion.trim()
      ? cuerpo.sesion.trim().slice(0, 64)
      : `anon-${inicio}`;

  const abortar = new AbortController();
  req.signal.addEventListener("abort", () => abortar.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();

      const enviar = (evento: string, datos: unknown) => {
        // Si el cliente cerró la pestaña, enqueue lanza. No es un error del
        // que haya que informar: la conexión ya no existe.
        try {
          controller.enqueue(
            encoder.encode(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`),
          );
        } catch {
          /* cortado */
        }
      };

      let acumulado = "";
      let emitido = 0;

      try {
        const iterador = transmitirTexto({
          sistema: construirSistema(idioma),
          mensajes,
          modelo,
          maxTokens: MAX_TOKENS_SALIDA,
          signal: abortar.signal,
        });

        for await (const trozo of iterador) {
          acumulado += trozo;

          // Retenemos la cola: si el marcador llega partido entre dos chunks,
          // no queremos haberlo mandado ya a la pantalla.
          const seguro = acumulado.length - MARCADOR_DERIVAR.length - 8;
          if (seguro > emitido) {
            enviar("t", { d: acumulado.slice(emitido, seguro) });
            emitido = seguro;
          }
        }

        const resto = acumulado.slice(emitido);
        const derivar = yaPidioHumano || acumulado.includes(MARCADOR_DERIVAR);
        const limpio = resto.split(MARCADOR_DERIVAR).join("").trimEnd();

        if (limpio) enviar("t", { d: limpio });

        // Un modelo que no devuelve nada (bloqueo de seguridad, corte raro) no
        // puede dejar el panel en silencio: lo tratamos como error y sigue el
        // mismo camino que una caída de la API (aviso + registro).
        if (!acumulado.trim()) {
          throw new ErrorAsistente("Respuesta vacía", 502);
        }

        const enlaceBase = enlaceWhatsApp(
          `Hola, vengo del asistente del sitio.\n\n${ultimo.trim().slice(0, 300)}`,
        );

        // `fin` sale ya: el botón tiene que aparecer aunque el resumen tarde o
        // la función se corte a mitad de camino. El resumen llega después, en
        // un evento aparte, y mejora el texto que lleva el link.
        enviar("fin", { derivar, enlace: derivar ? enlaceBase : null });

        // El registro arranca ya y se espera al final: no suma latencia visible
        // y llega antes de que la función se apague.
        const registro = registrarTurno({
          sesion,
          pregunta: ultimo,
          respuesta: acumulado.split(MARCADOR_DERIVAR).join("").trim(),
          derivo: derivar,
          idioma,
          modelo,
          ms: Date.now() - inicio,
        });

        if (derivar) {
          const resumen = await resumirConversacion(validos.slice(-40));
          const enlace = enlaceWhatsApp(
            `Hola, vengo del asistente del sitio.\n\n${resumen}`,
          );
          if (enlace !== enlaceBase) enviar("enlace", { enlace });
        }

        await registro;
      } catch (error) {
        if (abortar.signal.aborted) return; // el cliente se fue

        const status = error instanceof ErrorAsistente ? error.status : 500;
        // El detalle va al log del servidor, no al navegador.
        console.error("[asistente]", status, error);
        enviar("error", {
          codigo: status,
          mensaje:
            status === 429
              ? "El asistente está recibiendo muchas consultas. Probá en un minuto."
              : "No pude responder ahora.",
        });

        await registrarTurno({
          sesion,
          pregunta: ultimo,
          respuesta: acumulado,
          derivo: false,
          idioma,
          modelo,
          ms: Date.now() - inicio,
          error: String(status),
        });
      } finally {
        try {
          controller.close();
        } catch {
          // El cliente ya cortó: cerrar de nuevo no aporta nada.
        }
      }
    },
    cancel() {
      abortar.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Evita que un proxy bufferee el stream y la respuesta llegue de golpe.
      "x-accel-buffering": "no",
    },
  });
}
