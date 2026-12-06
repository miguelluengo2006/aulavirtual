import type { ReactNode } from "react";
import { formatDateTime } from "@/lib/format";

/**
 * Un mensaje del foro o de las dudas. El texto se muestra tal cual (sin HTML ni
 * Markdown): React lo escapa, así que nadie puede inyectar código en la página.
 */
/** Inicial del nombre en un círculo (no hay fotos de perfil). */
export function Avatar({ name, teacher = false }: { name: string; teacher?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${
        teacher ? "bg-accent text-navy" : "bg-white/10 text-white"
      }`}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

export function Message({
  author,
  isTeacher,
  createdAt,
  body,
  actions,
  muted = false,
  highlight = false,
}: {
  author: string;
  isTeacher: boolean;
  createdAt: Date | string;
  body: string;
  actions?: ReactNode;
  muted?: boolean;
  /** Primer mensaje de un tema (la pregunta): algo más destacado. */
  highlight?: boolean;
}) {
  return (
    <article
      className={`flex gap-3 ${muted ? "" : `inset px-4 py-4 sm:px-5 ${highlight ? "bg-white/[0.06]" : ""}`} ${isTeacher && !muted ? "border-accent/40" : ""}`}
    >
      <Avatar name={author} teacher={isTeacher} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-medium">{author}</span>
          {isTeacher && <span className="chip chip-accent">Profesor</span>}
          <time className="text-subtle" dateTime={new Date(createdAt).toISOString()}>
            {formatDateTime(createdAt)}
          </time>
          {actions && <span className="ml-auto flex gap-3">{actions}</span>}
        </header>
        <p className={`whitespace-pre-wrap break-words leading-relaxed text-white/90 ${highlight ? "text-base" : "text-sm"}`}>{body}</p>
      </div>
    </article>
  );
}
