"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Send, X } from "lucide-react";
import { useLanguage } from "./LanguageContext";
import { asistenteAbierto, asistenteDerivado } from "@/lib/analytics";
import {
  MAX_CARACTERES_MENSAJE,
  MAX_MENSAJES_SESION,
} from "@/lib/asistente/limites";
import { enlaceWhatsApp } from "@/lib/asistente/whatsapp";
import { AVATAR, NOMBRE, ROL } from "@/lib/asistente/personalidad";

type Mensaje = { rol: "user" | "assistant"; texto: string };

type DatosEvento = {
  d?: string;
  derivar?: boolean;
  enlace?: string | null;
  mensaje?: string;
};

/**
 * El botón rosa de `FloatingControls` no abre un chat propio: dispara este
 * evento. Así hay un solo punto de entrada visible en todo el sitio y el
 * widget no necesita duplicar el control flotante.
 */
const EVENTO_ALTERNAR = "kier:alternar-asistente";

/**
 * Logo de WhatsApp (Simple Icons, CC0). Va como SVG y no como imagen para que
 * herede el color del botón y no sume un request.
 */
function IconoWhatsApp({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

/** Escoba: empezar de nuevo. No está en lucide, así que va dibujada. */
function IconoEscoba({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M17.5 3.2 11.3 11" />
      <path d="m11.3 11 3.6 3.4-4.4 4.2-3.4-3.7z" />
      <path d="M8.2 15.6 6.6 20M10.7 17.3 9.6 21M12.8 17.2 12.9 20.6" />
    </svg>
  );
}

function leerEvento(bloque: string): { evento: string; datos: string } | null {
  let evento = "";
  let datos = "";
  for (const linea of bloque.split("\n")) {
    if (linea.startsWith("event:")) evento = linea.slice(6).trim();
    else if (linea.startsWith("data:")) datos += linea.slice(5).trim();
  }
  return evento ? { evento, datos } : null;
}

export function Asistente() {
  const { language, translations } = useLanguage();
  const textos = translations.asistente;
  const rol = ROL[language === "en" ? "en" : "es"];
  const saludo = textos.saludo.replace("{nombre}", NOMBRE);

  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  // Id anónimo de la pestaña: es lo que permite reconstruir la conversación en
  // la tabla de turnos. No identifica a nadie.
  const [sesion] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const [entrada, setEntrada] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [derivado, setDerivado] = useState(false);

  const finRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const abiertoUnaVez = useRef(false);
  // Derivar puede pasar más de una vez en la misma charla; el evento se manda
  // una sola vez o la tasa de derivación queda inflada.
  const yaDerivado = useRef(false);

  const alternar = useCallback(() => {
    setAbierto((visible) => {
      if (!visible && !abiertoUnaVez.current) {
        abiertoUnaVez.current = true;
        asistenteAbierto();
      }
      return !visible;
    });
  }, []);

  useEffect(() => {
    const alAlternar = () => alternar();
    window.addEventListener(EVENTO_ALTERNAR, alAlternar);
    return () => window.removeEventListener(EVENTO_ALTERNAR, alAlternar);
  }, [alternar]);

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [mensajes, cargando, derivado]);

  // Cortar el stream si el componente se desmonta con una respuesta en curso.
  useEffect(() => () => abortRef.current?.abort(), []);

  const enviar = useCallback(
    async (textoCrudo: string) => {
      const texto = textoCrudo.trim().slice(0, MAX_CARACTERES_MENSAJE);
      if (!texto || cargando) return;

      const previos = mensajes;
      const conUsuario: Mensaje[] = [...previos, { rol: "user", texto }];

      setMensajes([...conUsuario, { rol: "assistant", texto: "" }]);
      setEntrada("");
      setError(null);
      setCargando(true);

      const controller = new AbortController();
      abortRef.current = controller;
      // Si el stream se corta después de `fin` (por ejemplo, la función de
      // Vercel se apaga mientras se arma el resumen), no es un error para el
      // usuario: la respuesta y el botón ya están en pantalla.
      let termino = false;

      try {
        const respuesta = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mensajes: conUsuario, idioma: language, sesion }),
          signal: controller.signal,
        });

        if (!respuesta.ok || !respuesta.body) {
          const datos = (await respuesta.json().catch(() => null)) as
            | { error?: string }
            | null;
          throw new Error(datos?.error ?? textos.error);
        }

        const lector = respuesta.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await lector.read();
          if (done) break;
          if (controller.signal.aborted) break;

          buffer += decoder.decode(value, { stream: true });
          const bloques = buffer.split("\n\n");
          buffer = bloques.pop() ?? "";

          for (const bloque of bloques) {
            const leido = leerEvento(bloque);
            if (!leido) continue;

            let datos: DatosEvento;
            try {
              datos = JSON.parse(leido.datos) as DatosEvento;
            } catch {
              continue;
            }

            if (leido.evento === "t" && typeof datos.d === "string") {
              const fragmento = datos.d;
              setMensajes((prev) => {
                const copia = [...prev];
                const ultimo = copia[copia.length - 1];
                // Puede pasar si se reinició la charla con el stream abierto:
                // el mensaje vacío ya no está y no hay dónde escribir.
                if (!ultimo || ultimo.rol !== "assistant") return copia;
                copia[copia.length - 1] = {
                  ...ultimo,
                  texto: ultimo.texto + fragmento,
                };
                return copia;
              });
            } else if (leido.evento === "fin") {
              termino = true;
              // El botón ya está: no hacemos esperar el resumen para habilitar
              // el campo otra vez.
              setCargando(false);
              if (datos.derivar) {
                setDerivado(true);
                setEnlace(datos.enlace ?? enlaceWhatsApp());
                if (!yaDerivado.current) {
                  yaDerivado.current = true;
                  asistenteDerivado();
                }
              }
            } else if (leido.evento === "enlace") {
              // Llega después de `fin`: es el link con el resumen de la charla,
              // que tarda más que el botón. Se ignora si ya empezó otro turno.
              if (
                abortRef.current === controller &&
                typeof datos.enlace === "string"
              ) {
                setEnlace(datos.enlace);
              }
            } else if (leido.evento === "error") {
              setError(datos.mensaje ?? textos.error);
            }
          }
        }
      } catch (fallo) {
        if ((fallo as Error).name !== "AbortError" && !termino) {
          setError(textos.error);
        }
      } finally {
        setCargando(false);
        abortRef.current = null;
      }
    },
    [mensajes, cargando, language, sesion, textos.error],
  );

  const reiniciar = () => {
    abortRef.current?.abort();
    yaDerivado.current = false;
    setMensajes([]);
    setEntrada("");
    setError(null);
    setEnlace(null);
    setDerivado(false);
  };

  if (!abierto) return null;

  const enviados = mensajes.filter((m) => m.rol === "user").length;
  const alcanzoLimite = enviados >= MAX_MENSAJES_SESION;
  const escribiendo =
    cargando && mensajes[mensajes.length - 1]?.texto.length === 0;

  return (
    <div
      id="asistente-kier"
      role="dialog"
      aria-label={`${NOMBRE}, ${rol}`}
      className="fixed z-[70] right-4 sm:right-6 bottom-24 w-[calc(100vw-2rem)] max-w-[380px] h-[min(70vh,540px)] flex flex-col overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] shadow-2xl"
    >
      {/* Encabezado */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-black/10 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          {AVATAR ? (
            <Image
              src={AVATAR}
              alt={NOMBRE}
              width={36}
              height={36}
              className="w-9 h-9 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-9 h-9 shrink-0 rounded-full bg-[#D52169] flex items-center justify-center"
            >
              <span
                className="font-archivo text-[0.9375rem] text-white"
                style={{ fontWeight: 700 }}
              >
                {NOMBRE.charAt(0)}
              </span>
            </div>
          )}
          <div>
            <p
              className="font-archivo text-[0.9375rem] leading-tight text-[#28292D] dark:text-white"
              style={{ fontWeight: 700 }}
            >
              {NOMBRE}
            </p>
            <p className="font-archivo text-[0.75rem] text-[#28292D]/60 dark:text-white/50 mt-0.5">
              {rol}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          aria-label={textos.cerrar}
          className="shrink-0 w-8 h-8 -mr-1 -mt-1 flex items-center justify-center rounded-full text-[#28292D]/50 hover:text-[#28292D] dark:text-white/50 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Conversación */}
      <div
        className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
        aria-live="polite"
      >
        <p className="max-w-[92%] rounded-2xl rounded-tl-sm bg-[#F5F5F5] dark:bg-[#1d1d1d] px-3.5 py-2.5 font-archivo text-[0.875rem] leading-relaxed text-[#28292D] dark:text-white whitespace-pre-wrap">
          {saludo}
        </p>

        {mensajes.map((mensaje, indice) =>
          mensaje.rol === "user" ? (
            <p
              key={indice}
              className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[#D52169] px-3.5 py-2.5 font-archivo text-[0.875rem] leading-relaxed text-white whitespace-pre-wrap"
            >
              {mensaje.texto}
            </p>
          ) : mensaje.texto ? (
            <p
              key={indice}
              className="max-w-[92%] rounded-2xl rounded-tl-sm bg-[#F5F5F5] dark:bg-[#1d1d1d] px-3.5 py-2.5 font-archivo text-[0.875rem] leading-relaxed text-[#28292D] dark:text-white whitespace-pre-wrap"
            >
              {mensaje.texto}
            </p>
          ) : null,
        )}

        {escribiendo && (
          <div className="flex items-center gap-1.5 px-2 py-1">
            {[0, 150, 300].map((retraso) => (
              <span
                key={retraso}
                className="w-1.5 h-1.5 rounded-full bg-[#28292D]/40 dark:bg-white/40 animate-pulse"
                style={{ animationDelay: `${retraso}ms` }}
              />
            ))}
            <span className="sr-only">{textos.escribiendo}</span>
          </div>
        )}

        {mensajes.length === 0 && (
          <div className="pt-1 space-y-2">
            {textos.sugerencias.map((sugerencia) => (
              <button
                key={sugerencia}
                type="button"
                onClick={() => void enviar(sugerencia)}
                className="w-full text-left rounded-xl border border-black/10 dark:border-white/15 px-3 py-2 font-archivo text-[0.8125rem] text-[#28292D]/80 dark:text-white/70 hover:border-[#D52169] hover:text-[#D52169] dark:hover:text-[#D52169] transition-colors cursor-pointer"
              >
                {sugerencia}
              </button>
            ))}
          </div>
        )}

        {derivado && (
          <div className="rounded-xl border border-[#D52169]/30 bg-[#D52169]/5 px-3.5 py-3">
            <p
              className="font-archivo text-[0.8125rem] text-[#28292D] dark:text-white"
              style={{ fontWeight: 600 }}
            >
              {textos.ctaTitulo}
            </p>
            <p className="font-archivo text-[0.75rem] text-[#28292D]/60 dark:text-white/50 mt-1">
              {textos.ctaNota}
            </p>
            <a
              href={enlace ?? enlaceWhatsApp()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex items-center justify-center rounded-lg bg-[#D52169] px-3.5 py-2 font-archivo text-[0.8125rem] text-white hover:bg-[#28292D] transition-colors"
              style={{ fontWeight: 600 }}
            >
              {textos.ctaBoton}
            </a>
          </div>
        )}

        {error && (
          <p className="font-archivo text-[0.75rem] text-[#D52169]">{error}</p>
        )}

        <div ref={finRef} />
      </div>

      {/* Entrada */}
      <div className="border-t border-black/10 dark:border-white/10 px-3 py-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enviar(entrada);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={entrada}
            onChange={(e) => setEntrada(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void enviar(entrada);
              }
            }}
            rows={1}
            maxLength={MAX_CARACTERES_MENSAJE}
            disabled={alcanzoLimite}
            placeholder={
              alcanzoLimite ? textos.limite : textos.placeholder
            }
            aria-label={textos.placeholder}
            className="flex-1 resize-none rounded-xl border border-black/10 dark:border-white/15 bg-transparent px-3 py-2 font-archivo text-[0.875rem] text-[#28292D] dark:text-white placeholder:text-[#28292D]/40 dark:placeholder:text-white/30 focus:outline-none focus:border-[#D52169] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!entrada.trim() || cargando || alcanzoLimite}
            aria-label={textos.enviar}
            className="shrink-0 w-9 h-9 flex items-center justify-center rounded-xl bg-[#D52169] text-white hover:bg-[#28292D] disabled:opacity-40 disabled:hover:bg-[#D52169] transition-colors cursor-pointer disabled:cursor-default"
          >
            <Send size={15} />
          </button>
        </form>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="flex-1 font-archivo text-[0.625rem] leading-tight text-[#28292D]/40 dark:text-white/30">
            {textos.aviso}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={reiniciar}
              aria-label={textos.reiniciar}
              title={textos.reiniciar}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-black/10 text-[#28292D]/55 transition-colors hover:border-[#28292D]/30 hover:bg-black/[0.03] hover:text-[#28292D] dark:border-white/15 dark:text-white/50 dark:hover:border-white/30 dark:hover:bg-white/[0.06] dark:hover:text-white cursor-pointer"
            >
              <IconoEscoba size={14} />
            </button>
            <a
              href={enlaceWhatsApp()}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={textos.humano}
              title={textos.humano}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#25D366] text-white transition-colors hover:bg-[#1FB855]"
            >
              <IconoWhatsApp size={14} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
