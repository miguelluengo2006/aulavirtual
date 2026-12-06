import Link from "next/link";
import { AssistantLauncher } from "@/components/classroom/course-assistant";
import { CaptureGuard } from "@/components/capture-guard";
import { formatDuration, plural } from "@/lib/format";
import { courseSteps, lessonUrl, stepUrl, testUrl, type LessonContext } from "@/lib/lesson-page";

type Tab = "video" | "test";

/**
 * Marco del aula: cabecera, pestañas (Lección / Foro), índice del curso y el botón
 * flotante del asistente.
 * El vídeo y su test son pasos seguidos del recorrido (el test aparece en el índice
 * justo debajo de su vídeo). Cada página pone abajo sus botones (LessonActions).
 */
export function LessonFrame({ ctx, tab, children }: { ctx: LessonContext; tab: Tab; children: React.ReactNode }) {
  const { lesson, currentModule: module, moduleIndex, index, all, progress } = ctx;
  const completed = progress.get(lesson.id)?.completed;

  return (
    // pb-20: que el botón flotante del asistente no tape los últimos botones en el móvil.
    <div className="grid gap-8 pb-20 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:pb-0 xl:gap-10">
      <CaptureGuard watermark={ctx.watermark}>
        <div className="min-w-0 space-y-6">
          <header className="space-y-4">
            <div className="space-y-1.5">
              {module && (
                <p className="text-sm font-medium text-accent">
                  Módulo {moduleIndex + 1} · {module.title}
                </p>
              )}
              <h1 className="text-2xl sm:text-3xl">{tab === "test" ? `Test: ${lesson.title}` : lesson.title}</h1>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-subtle">
                <span>
                  {tab === "test" ? "Repaso de la lección" : "Lección"} {index + 1} de {all.length}
                </span>
                {tab !== "test" && lesson.durationSeconds ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{formatDuration(lesson.durationSeconds)}</span>
                  </>
                ) : null}
                {tab !== "test" && completed && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="text-accent">Vídeo visto</span>
                  </>
                )}
              </p>
            </div>
            <CourseIndex ctx={ctx} tab={tab} variant="compact" />
            <LessonTabs ctx={ctx} active={tab} />
          </header>

          {children}
        </div>
      </CaptureGuard>

      <CourseIndex ctx={ctx} tab={tab} variant="aside" />

      {/* Fuera de CaptureGuard: el chat se puede copiar y no se tapa con la lección. */}
      <AssistantLauncher key={ctx.lesson.id} lessonId={ctx.lesson.id} enabled={Boolean(process.env.GEMINI_API_KEY)} />
    </div>
  );
}

function LessonTabs({ ctx, active }: { ctx: LessonContext; active: Tab }) {
  const { course, lesson } = ctx;
  const tab = (on: boolean) =>
    `-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
      on ? "border-accent text-white" : "border-transparent text-muted hover:text-white"
    }`;
  // El test no es una pestaña: es el paso siguiente al vídeo (ver el índice y los botones).
  // El asistente tampoco: es el botón flotante.
  return (
    <nav aria-label="Partes de la lección" className="flex gap-5 overflow-x-auto border-b border-white/10 sm:gap-7">
      <Link href={lessonUrl(course.slug, lesson.externalId)} aria-current={active === "video" ? "page" : undefined} className={tab(true)}>
        Lección
      </Link>
      <Link href={`/cursos/${course.slug}/foro`} className={tab(false)}>
        Foro
      </Link>
    </nav>
  );
}

/**
 * Botones para avanzar por el recorrido (vídeo → test → siguiente vídeo…), en un
 * único sitio: paso anterior a la izquierda y siguiente a la derecha. Si lo siguiente
 * es el test, también "Saltar el test" (el test no bloquea).
 */
export function LessonActions({
  ctx,
  at,
  secondary,
}: {
  ctx: LessonContext;
  at: Tab;
  secondary?: { href: string; label: string };
}) {
  const { course, lesson, quizResults } = ctx;
  const steps = courseSteps(ctx.all);
  const i = steps.findIndex((s) => s.lesson.id === lesson.id && s.kind === (at === "test" ? "test" : "video"));
  const prev = steps[i - 1];
  const next = steps[i + 1];
  const afterNext = steps[i + 2];
  const testDone = lesson.quiz ? quizResults.has(lesson.quiz.id) : false;

  const prevLabel = !prev ? "" : prev.lesson.id === lesson.id ? "Volver al vídeo" : prev.kind === "test" ? "Test anterior" : "Lección anterior";

  return (
    <nav aria-label="Avanzar" className="flex flex-wrap items-center justify-between gap-3">
      {prev ? (
        <Link href={stepUrl(course.slug, prev)} className="btn btn-ghost btn-sm" title={prev.lesson.title}>
          {prevLabel}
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
        {next?.kind === "test" ? (
          <>
            <Link href={afterNext ? stepUrl(course.slug, afterNext) : `/cursos/${course.slug}`} className="btn btn-ghost btn-sm">
              Saltar el test
            </Link>
            <Link href={stepUrl(course.slug, next)} className="btn btn-primary btn-sm">
              {testDone ? "Repetir el test" : "Hacer el test"}
            </Link>
          </>
        ) : next ? (
          <Link href={stepUrl(course.slug, next)} className="btn btn-primary btn-sm" title={next.lesson.title}>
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
function CourseIndex({ ctx, tab, variant }: { ctx: LessonContext; tab: Tab; variant: "aside" | "compact" }) {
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
          <ModuleList ctx={ctx} tab={tab} />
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
      <ModuleList ctx={ctx} tab={tab} />
    </aside>
  );
}

function ModuleList({ ctx, tab }: { ctx: LessonContext; tab: Tab }) {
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
                  const here = l.id === lesson.id;
                  const current = here && tab !== "test";
                  const currentTest = here && tab === "test";
                  const hasTest = Boolean(l.quiz && l.quiz.questions.length > 0);
                  const result = l.quiz ? quizResults.get(l.quiz.id) : undefined;
                  const res = resourceCounts.lesson.get(l.id) ?? 0;
                  const meta = [
                    l.durationSeconds ? formatDuration(l.durationSeconds) : null,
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
                      {hasTest && (
                        <Link
                          href={testUrl(course.slug, l.externalId)}
                          aria-current={currentTest ? "page" : undefined}
                          className={`ml-5 mt-0.5 flex items-center gap-3 rounded-2xl px-3 py-1.5 text-sm ${
                            currentTest ? "bg-white text-navy" : "text-muted hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <span
                            aria-hidden
                            className={`grid size-4 shrink-0 place-items-center rounded-[5px] text-[9px] ${
                              result ? "bg-accent text-navy" : currentTest ? "border border-navy/30" : "border border-white/25"
                            }`}
                          >
                            {result && "✓"}
                          </span>
                          <span className="min-w-0 flex-1 leading-snug">
                            Test
                            <span className={`ml-2 text-xs ${currentTest ? "text-navy/60" : "text-subtle"}`}>
                              {result ? `Hecho · ${Math.round(result.best * 100)} %` : `${Math.min(5, l.quiz!.questions.length)} preguntas`}
                            </span>
                          </span>
                        </Link>
                      )}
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
