import Link from "next/link";
import { CaptureGuard } from "@/components/capture-guard";
import { formatDuration, plural } from "@/lib/format";
import { assistantUrl, lessonUrl, testUrl, type LessonContext } from "@/lib/lesson-page";

type Tab = "video" | "test" | "asistente";

/**
 * Marco del aula: cabecera de la lección, pestañas (Vídeo / Test / Asistente / Foro)
 * e índice del curso. El vídeo, el test y el asistente van en páginas distintas;
 * esto es lo que comparten. Cada página pone abajo sus botones (LessonActions).
 */
export function LessonFrame({ ctx, tab, children }: { ctx: LessonContext; tab: Tab; children: React.ReactNode }) {
  const { lesson, currentModule: module, moduleIndex, index, all, progress } = ctx;
  const completed = progress.get(lesson.id)?.completed;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start xl:gap-10">
      <CaptureGuard watermark={ctx.watermark}>
        <div className="min-w-0 space-y-6">
          <header className="space-y-4">
            <div className="space-y-1.5">
              {module && (
                <p className="text-sm font-medium text-accent">
                  Módulo {moduleIndex + 1} · {module.title}
                </p>
              )}
              <h1 className="text-2xl sm:text-3xl">{lesson.title}</h1>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-subtle">
                <span>
                  Lección {index + 1} de {all.length}
                </span>
                {lesson.durationSeconds ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{formatDuration(lesson.durationSeconds)}</span>
                  </>
                ) : null}
                {completed && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="text-accent">Vídeo visto</span>
                  </>
                )}
              </p>
            </div>
            <CourseIndex ctx={ctx} variant="compact" />
            <LessonTabs ctx={ctx} active={tab} />
          </header>

          {children}
        </div>
      </CaptureGuard>

      <CourseIndex ctx={ctx} variant="aside" />
    </div>
  );
}

function LessonTabs({ ctx, active }: { ctx: LessonContext; active: Tab }) {
  const { course, lesson, quizResults } = ctx;
  const quiz = lesson.quiz;
  const testDone = quiz ? quizResults.has(quiz.id) : false;
  const hasTest = Boolean(quiz && quiz.questions.length > 0);
  const tab = (on: boolean) =>
    `-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
      on ? "border-accent text-white" : "border-transparent text-muted hover:text-white"
    }`;
  return (
    <nav aria-label="Partes de la lección" className="flex gap-5 overflow-x-auto border-b border-white/10 sm:gap-7">
      <Link href={lessonUrl(course.slug, lesson.externalId)} aria-current={active === "video" ? "page" : undefined} className={tab(active === "video")}>
        Vídeo
      </Link>
      {hasTest && (
        <Link href={testUrl(course.slug, lesson.externalId)} aria-current={active === "test" ? "page" : undefined} className={tab(active === "test")}>
          Test
          {testDone && (
            <span aria-label="hecho" className="grid size-4 place-items-center rounded-full bg-accent text-[9px] text-navy">
              ✓
            </span>
          )}
        </Link>
      )}
      <Link
        href={assistantUrl(course.slug, lesson.externalId)}
        aria-current={active === "asistente" ? "page" : undefined}
        className={tab(active === "asistente")}
      >
        Asistente
      </Link>
      <Link href={`/cursos/${course.slug}/foro`} className={tab(false)}>
        Foro
      </Link>
    </nav>
  );
}

/**
 * Botones para avanzar, en un único sitio: lección anterior a la izquierda y, a la
 * derecha, la acción secundaria de la página (si la hay) y la siguiente lección.
 */
export function LessonActions({
  ctx,
  secondary,
}: {
  ctx: LessonContext;
  secondary?: { href: string; label: string };
}) {
  const { course, prev, next } = ctx;
  return (
    <nav aria-label="Avanzar" className="flex flex-wrap items-center justify-between gap-3">
      {prev ? (
        <Link href={lessonUrl(course.slug, prev.externalId)} className="btn btn-ghost btn-sm" title={prev.title}>
          Lección anterior
        </Link>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {secondary && (
          <Link href={secondary.href} className="btn btn-ghost btn-sm">
            {secondary.label}
          </Link>
        )}
        {next ? (
          <Link href={lessonUrl(course.slug, next.externalId)} className="btn btn-primary btn-sm" title={next.title}>
            Siguiente lección
          </Link>
        ) : (
          <Link href={`/cursos/${course.slug}`} className="btn btn-primary btn-sm">
            Volver al curso
          </Link>
        )}
      </div>
    </nav>
  );
}

/**
 * Índice del curso: módulos desplegables (abierto el actual), estado de cada lección, test y recursos.
 * "aside": columna lateral en escritorio. "compact": en móvil y tablet, un desplegable bajo las
 * pestañas (cerrado), para no tener que bajar hasta el final de la página para cambiar de lección.
 */
function CourseIndex({ ctx, variant }: { ctx: LessonContext; variant: "aside" | "compact" }) {
  const { course, all, progress } = ctx;
  const done = all.filter((l) => progress.get(l.id)?.completed).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;

  if (variant === "compact") {
    return (
      <details className="glass group/idx lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="flex justify-between gap-3 text-sm">
              <span className="font-medium">Contenido del curso</span>
              <span className="text-muted tabular-nums">
                {done}/{all.length} vistas
              </span>
            </span>
            <span className="progress-track block">
              <span className="progress-bar block" style={{ width: `${pct}%` }} />
            </span>
          </span>
          <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-subtle transition-transform group-open/idx:rotate-180 motion-reduce:transition-none">
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className="max-h-[65vh] overflow-y-auto border-t border-white/10 p-2">
          <ModuleList ctx={ctx} />
        </div>
      </details>
    );
  }

  return (
    <aside
      aria-label="Contenido del curso"
      className="glass hidden h-fit space-y-4 p-3 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
    >
      <div className="space-y-2 px-3 pt-3">
        <Link href={`/cursos/${course.slug}`} className="line-clamp-2 font-medium hover:underline">
          {course.title}
        </Link>
        <div className="progress-track">
          <div className="progress-bar" style={{ width: `${pct}%` }} />
        </div>
        <p className="flex justify-between text-xs text-muted">
          <span>{plural(done, "lección vista", "lecciones vistas")} de {all.length}</span>
          <span className={pct === 100 ? "text-accent" : ""}>{pct} %</span>
        </p>
      </div>
      <ModuleList ctx={ctx} />
    </aside>
  );
}

function ModuleList({ ctx }: { ctx: LessonContext }) {
  const { course, lesson, moduleIndex, progress, quizResults, resourceCounts } = ctx;
  return (
      <div className="space-y-1.5">
        {course.modules.map((m, mi) => {
          const mDone = m.lessons.filter((l) => progress.get(l.id)?.completed).length;
          const mRes = resourceCounts.module.get(m.id) ?? 0;
          return (
            <details key={m.id} open={mi === moduleIndex} className="group rounded-2xl">
              <summary className="flex cursor-pointer list-none items-start gap-3 rounded-2xl px-3 py-2.5 hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-subtle">
                    Módulo {mi + 1}
                    {mRes > 0 && ` · ${plural(mRes, "recurso", "recursos")}`}
                  </span>
                  <span className="block text-sm font-medium leading-snug">{m.title}</span>
                </span>
                <span className={`mt-1 text-xs tabular-nums ${mDone === m.lessons.length && mDone > 0 ? "text-accent" : "text-muted"}`}>
                  {mDone}/{m.lessons.length}
                </span>
                <svg aria-hidden viewBox="0 0 20 20" className="mt-1 size-4 shrink-0 text-subtle transition-transform group-open:rotate-180 motion-reduce:transition-none">
                  <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <ol className="mt-0.5 space-y-0.5 pb-1">
                {m.lessons.map((l) => {
                  const completed = progress.get(l.id)?.completed;
                  const current = l.id === lesson.id;
                  const testDone = l.quiz ? quizResults.has(l.quiz.id) : false;
                  const res = resourceCounts.lesson.get(l.id) ?? 0;
                  const meta = [
                    l.durationSeconds ? formatDuration(l.durationSeconds) : null,
                    l.quiz && l.quiz.questions.length > 0 ? (testDone ? "Test hecho" : "Test") : null,
                    res > 0 ? plural(res, "recurso", "recursos") : null,
                  ].filter(Boolean);
                  return (
                    <li key={l.id}>
                      <Link
                        href={lessonUrl(course.slug, l.externalId)}
                        aria-current={current ? "page" : undefined}
                        className={`flex items-start gap-3 rounded-2xl px-3 py-2 text-sm ${current ? "bg-white text-navy" : "text-muted hover:bg-white/5 hover:text-white"}`}
                      >
                        <span
                          className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[9px] ${completed ? "bg-accent text-navy" : current ? "border border-navy/30" : "border border-white/25"}`}
                        >
                          {completed && <span aria-label="Vista">✓</span>}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block leading-snug">{l.title}</span>
                          {meta.length > 0 && (
                            <span className={`mt-0.5 block text-xs ${current ? "text-navy/60" : "text-subtle"}`}>{meta.join(" · ")}</span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </details>
          );
        })}
      </div>
  );
}
