import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { NewThreadForm } from "@/components/community/forms";
import { Avatar } from "@/components/community/message";
import { getCommunityRole, listThreads } from "@/lib/community";
import { getCourseOutline } from "@/lib/course-data";
import { formatDateTime, plural } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Foro del curso" };

export default function ForumPage({ params }: PageProps<"/cursos/[slug]/foro">) {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando el foro…</p>}>
      <Forum params={params} />
    </Suspense>
  );
}

async function Forum({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser(`/cursos/${slug}/foro`);
  const course = await getCourseOutline(slug);
  if (!course) notFound();
  const role = await getCommunityRole(user, course.id);
  if (!role.access) redirect(`/cursos/${slug}`);

  const threads = await listThreads(course.id);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-4">
        <Link href={`/cursos/${slug}`} className="text-sm text-muted hover:text-white">
          {course.title}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl">Foro del curso</h1>
            <p className="max-w-2xl text-muted">
              Comparte lo que estás haciendo y ayuda a tus compañeros. Los profesores también responden aquí.
            </p>
          </div>
        </div>
      </header>

      {/* El formulario solo se abre cuando se quiere escribir. */}
      <details className="group" open={threads.length === 0}>
        <summary className="btn btn-primary cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Abrir un tema</span>
          <span className="hidden group-open:inline">Cerrar el formulario</span>
        </summary>
        <div className="glass mt-4 space-y-4 p-5 sm:p-8">
          <h2 className="text-xl">Nuevo tema</h2>
          <NewThreadForm courseId={course.id} slug={slug} />
        </div>
      </details>

      <section aria-labelledby="temas" className="space-y-3">
        <h2 id="temas" className="sr-only">
          Temas
        </h2>
        {threads.length === 0 ? (
          <p className="glass p-8 text-center text-muted">Todavía no hay temas. Abre el primero con el formulario de arriba.</p>
        ) : (
          <div className="glass overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1fr)_7rem_10rem] gap-4 border-b border-white/10 px-6 py-3 text-xs font-medium text-subtle sm:grid">
              <span>Tema</span>
              <span className="text-center">Respuestas</span>
              <span className="text-right">Última actividad</span>
            </div>
            <ul className="divide-y divide-white/8">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/cursos/${slug}/foro/${t.id}`}
                    className="grid gap-2 px-5 py-4 transition-colors hover:bg-white/5 sm:grid-cols-[minmax(0,1fr)_7rem_10rem] sm:items-center sm:gap-4 sm:px-6"
                  >
                    <span className="flex min-w-0 items-start gap-3">
                      <Avatar name={t.author} />
                      <span className="min-w-0 space-y-1">
                        <span className="flex flex-wrap items-center gap-2">
                          {t.pinned && <span className="chip chip-accent">Fijado</span>}
                          {t.locked && <span className="chip">Cerrado</span>}
                          <span className="font-medium">{t.title}</span>
                        </span>
                        <span className="block text-xs text-subtle">
                          {t.author} · {formatDateTime(t.createdAt)}
                        </span>
                      </span>
                    </span>
                    <span className="pl-11 text-xs text-muted sm:pl-0 sm:text-center sm:text-sm">
                      <span className="sm:hidden">{plural(t.replies, "respuesta", "respuestas")}</span>
                      <span className="hidden tabular-nums sm:inline">{t.replies}</span>
                    </span>
                    <span className="hidden text-right text-xs text-subtle sm:block">{formatDateTime(t.lastActivity)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
