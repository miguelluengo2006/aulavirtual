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
export function CourseAssistant({ lessonId, enabled }: { lessonId: string; enabled: boolean }) {
  const ids = useId();
  const storageKey = `asistente:${lessonId}`;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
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

  if (!enabled) {
    return (
      <section className="glass space-y-2 p-5 sm:p-8">
        <h2 className="text-2xl">Asistente del curso</h2>
        <p className="text-muted">
          El asistente todavía no está activado. Mientras tanto, pregunta tus dudas al profesor en el apartado «Dudas» del
          vídeo.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby={`${ids}-t`} className="glass flex flex-col overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 p-5 sm:px-8 sm:py-6">
        <div className="space-y-1">
          <h2 id={`${ids}-t`} className="text-2xl">
            Asistente del curso
          </h2>
          <p className="text-sm text-muted">
            Pregúntale sobre esta lección o sobre cualquier parte del curso. Responde con inteligencia artificial y puede
            equivocarse: para dudas importantes, pregunta al profesor.
          </p>
        </div>
        {turns.length > 0 && (
          <button type="button" onClick={reset} className="btn btn-ghost btn-sm">
            Empezar de nuevo
          </button>
        )}
      </header>

      <ol
        ref={listRef}
        aria-live="polite"
        className="max-h-[60vh] min-h-48 space-y-4 overflow-y-auto p-5 sm:px-8"
      >
        {turns.length === 0 && (
          <li className="space-y-3">
            <p className="text-sm text-subtle">Puedes empezar con una de estas preguntas:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="chip text-left hover:border-white/30 hover:text-white">
                  {s}
                </button>
              ))}
            </div>
          </li>
        )}
        {turns.map((t, i) => (
          <li key={i} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-3 text-sm leading-relaxed ${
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
        className="space-y-2 border-t border-white/10 p-4 sm:px-8"
      >
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor={`${ids}-q`} className="sr-only">
            Tu pregunta
          </label>
          <textarea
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
            className="field min-h-12 flex-1 resize-none !rounded-2xl"
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn btn-primary shrink-0">
            {busy ? "Respondiendo…" : "Preguntar"}
          </button>
        </div>
      </form>
    </section>
  );
}
