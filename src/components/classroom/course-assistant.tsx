"use client";

import { useEffect, useId, useRef, useState } from "react";

type Turn = { role: "user" | "model"; text: string };

const SUGGESTIONS = [
  "Resúmeme esta lección en pocas frases",
  "Explícame la idea principal de otra forma",
  "Ponme un ejemplo práctico para un estudio de arquitectura",
  "¿Qué debería repasar antes de hacer el test?",
];

/**
 * Chat con el asistente del curso. La conversación vive solo en este navegador
 * (sessionStorage, por lección); el servidor no la guarda.
 */
function CourseAssistant({
  lessonId,
  enabled,
  open,
  onClose,
}: {
  lessonId: string;
  enabled: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const ids = useId();
  const storageKey = `asistente:${lessonId}`;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Al abrir el chat, el cursor va directo a la caja de la pregunta.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  const abortRef = useRef<AbortController | null>(null);

  // Recupera la conversación de esta lección (si la había) al entrar.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única del almacenamiento del navegador
      if (saved) setTurns(JSON.parse(saved) as Turn[]);
    } catch {}
    return () => abortRef.current?.abort();
  }, [storageKey]);

  useEffect(() => {
    try {
      if (turns.length) sessionStorage.setItem(storageKey, JSON.stringify(turns.slice(-30)));
    } catch {}
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, storageKey]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setError(null);
    setBusy(true);
    setInput("");
    const history = turns;
    setTurns([...history, { role: "user", text: q }, { role: "model", text: "" }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, question: q, history }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const msg = (await res.text().catch(() => "")) || "El asistente no ha podido responder. Inténtalo de nuevo.";
        setTurns(history);
        setInput(q);
        setError(msg);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        const shown = answer;
        setTurns([...history, { role: "user", text: q }, { role: "model", text: shown }]);
      }
      if (!answer.trim()) {
        setTurns(history);
        setInput(q);
        setError("El asistente no ha podido responder. Inténtalo de nuevo.");
      }
    } catch {
      if (!ctrl.signal.aborted) {
        setTurns(history);
        setInput(q);
        setError("No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.");
      }
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setTurns([]);
    setError(null);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
  };

  const header = (
    <header className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
      <div className="min-w-0 space-y-0.5">
        <h2 id={`${ids}-t`} className="text-lg">
          Asistente del curso
        </h2>
        <p className="text-xs text-subtle">Responde sobre el contenido del curso. Puede equivocarse.</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {enabled && turns.length > 0 && (
          <button type="button" onClick={reset} className="btn btn-ghost btn-sm">
            Empezar de nuevo
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar el asistente"
          className="grid size-9 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-white"
        >
          <svg aria-hidden viewBox="0 0 20 20" className="size-5">
            <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );

  if (!enabled) {
    return (
      <>
        {header}
        <p className="p-5 text-sm text-muted">
          El asistente todavía no está activado. Mientras tanto, pregunta tus dudas al profesor en el apartado «Dudas» de la
          lección.
        </p>
      </>
    );
  }

  return (
    <>
      {header}
      <ol ref={listRef} aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {turns.length === 0 && (
          <li className="space-y-3">
            <p className="text-sm text-subtle">Puedes empezar con una de estas preguntas:</p>
            <div className="flex flex-col items-start gap-2">
              {SUGGESTIONS.map((q) => (
                <button key={q} type="button" onClick={() => ask(q)} className="chip text-left hover:border-white/30 hover:text-white">
                  {q}
                </button>
              ))}
            </div>
          </li>
        )}
        {turns.map((t, i) => (
          <li key={i} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`max-w-[88%] whitespace-pre-wrap rounded-3xl px-4 py-3 text-sm leading-relaxed ${
                t.role === "user" ? "rounded-br-lg bg-white text-navy" : "inset rounded-bl-lg"
              }`}
            >
              <span className="sr-only">{t.role === "user" ? "Tú: " : "Asistente: "}</span>
              {t.text || (
                <span className="inline-flex gap-1" aria-label="Escribiendo">
                  <span className="size-1.5 animate-pulse rounded-full bg-white/60" />
                  <span className="size-1.5 animate-pulse rounded-full bg-white/60 [animation-delay:150ms]" />
                  <span className="size-1.5 animate-pulse rounded-full bg-white/60 [animation-delay:300ms]" />
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="space-y-2 border-t border-white/10 p-3"
      >
        {error && (
          <p role="alert" className="px-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor={`${ids}-q`} className="sr-only">
            Tu pregunta
          </label>
          <textarea
            ref={inputRef}
            id={`${ids}-q`}
            rows={2}
            maxLength={2000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            placeholder="Escribe tu pregunta…"
            className="field min-h-12 flex-1 resize-none !rounded-2xl text-sm"
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn btn-primary btn-sm shrink-0">
            {busy ? "…" : "Preguntar"}
          </button>
        </div>
      </form>
    </>
  );
}

/**
 * Botones flotantes de la lección, abajo a la derecha: el foro del curso y, debajo,
 * el asistente, que abre el chat encima de la lección (ventana pequeña en ordenador,
 * pantalla completa en el móvil). En el móvil son redondos y solo con icono.
 * Se puede seguir viendo el vídeo con el chat abierto. Escape lo cierra.
 */
export function AssistantLauncher({ lessonId, enabled, forumUrl }: { lessonId: string; enabled: boolean; forumUrl: string }) {
  const [open, setOpen] = useState(false);
  // Una vez abierto, el chat se queda montado (oculto al cerrarlo): no se pierde la
  // conversación y una respuesta a medias sigue llegando.
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const fab =
    "pointer-events-auto flex size-14 items-center justify-center gap-2 rounded-full text-sm font-medium shadow-xl shadow-black/40 transition focus-visible:outline-2 focus-visible:outline-offset-2 sm:size-auto sm:px-5 sm:py-3.5";

  return (
    <>
      {mounted && (
        <div
          id={panelId}
          hidden={!open}
          role="dialog"
          aria-label="Asistente del curso"
          className="fixed inset-0 z-50 flex flex-col overflow-hidden border-white/12 shadow-2xl shadow-black/60 backdrop-blur-xl sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(640px,calc(100vh-8rem))] sm:w-[400px] sm:rounded-3xl sm:border"
          style={{ backgroundColor: "rgb(22 51 95 / 0.98)" }}
        >
          <CourseAssistant lessonId={lessonId} enabled={enabled} open={open} onClose={close} />
        </div>
      )}

      <div className="pointer-events-none fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {!open && (
          <a
            href={forumUrl}
            aria-label="Foro del curso"
            className={`${fab} border border-white/25 bg-white/15 text-white backdrop-blur-md hover:bg-white/25`}
          >
            <svg aria-hidden viewBox="0 0 20 20" className="size-6 sm:size-5">
              <path
                d="M4 5.5A1.5 1.5 0 015.5 4h9A1.5 1.5 0 0116 5.5v6a1.5 1.5 0 01-1.5 1.5H9l-3.5 3v-3A1.5 1.5 0 014 11.5v-6z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden sm:inline">Foro del curso</span>
          </a>
        )}
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            if (open) return close();
            setMounted(true);
            setOpen(true);
          }}
          aria-label={open ? "Cerrar el asistente" : "Pregunta al asistente"}
          className={`${fab} bg-accent text-navy hover:brightness-110 ${open ? "max-sm:hidden" : ""}`}
        >
          <svg aria-hidden viewBox="0 0 20 20" className="size-6 sm:size-5">
            {open ? (
              <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            ) : (
              <path
                d="M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6L10 3z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            )}
          </svg>
          <span className="hidden sm:inline">{open ? "Cerrar" : "Pregunta al asistente"}</span>
        </button>
      </div>
    </>
  );
}
