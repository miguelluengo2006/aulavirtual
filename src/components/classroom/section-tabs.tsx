"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type Section = { id: string; label: string; count?: number; content: ReactNode };

/**
 * Apartados de la lección bajo el vídeo (Resumen, Recursos, Dudas): se ve uno cada vez.
 * Se cambia en el navegador, sin recargar la página (el vídeo sigue reproduciéndose).
 * Abre el apartado del enlace si lo hay (p. ej. …#dudas desde el panel del profesor).
 */
export function SectionTabs({ sections }: { sections: Section[] }) {
  const ids = useId();
  const [active, setActive] = useState(sections[0]?.id);
  const tabsRef = useRef<HTMLDivElement>(null);

  // Solo depende de qué apartados hay (no de su contenido, que cambia al refrescar).
  const idsKey = sections.map((s) => s.id).join(",");
  useEffect(() => {
    const known = idsKey.split(",");
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (known.includes(h)) {
        setActive(h);
        tabsRef.current?.scrollIntoView({ block: "start" });
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [idsKey]);

  if (sections.length === 0) return null;

  const move = (dir: 1 | -1) => {
    const i = sections.findIndex((s) => s.id === active);
    const next = sections[(i + dir + sections.length) % sections.length];
    setActive(next.id);
    document.getElementById(`${ids}-tab-${next.id}`)?.focus();
  };

  return (
    <div className="glass overflow-hidden">
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="Apartados de la lección"
        className="flex scroll-mt-24 gap-1 overflow-x-auto border-b border-white/10 px-3 sm:px-5"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1);
          if (e.key === "ArrowLeft") move(-1);
        }}
      >
        {sections.map((s) => {
          const on = s.id === active;
          return (
            <button
              key={s.id}
              id={`${ids}-tab-${s.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${ids}-panel-${s.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(s.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-4 text-sm font-medium transition-colors ${
                on ? "border-accent text-white" : "border-transparent text-muted hover:text-white"
              }`}
            >
              {s.label}
              {s.count ? (
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${on ? "bg-accent/15 text-accent" : "bg-white/8 text-subtle"}`}>
                  {s.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {sections.map((s) => (
        <div
          key={s.id}
          id={`${ids}-panel-${s.id}`}
          role="tabpanel"
          aria-labelledby={`${ids}-tab-${s.id}`}
          hidden={s.id !== active}
          className="p-5 sm:p-8"
        >
          {s.content}
        </div>
      ))}
    </div>
  );
}
