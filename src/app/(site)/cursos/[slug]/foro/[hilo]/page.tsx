import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CommunityAction, ReplyForm } from "@/components/community/forms";
import { Message } from "@/components/community/message";
import { getCommunityRole, getThread } from "@/lib/community";
import { canDelete, canReply } from "@/lib/community-rules";
import { getCourseOutline } from "@/lib/course-data";
import { plural } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Foro del curso" };

export default function ThreadPage({ params }: PageProps<"/cursos/[slug]/foro/[hilo]">) {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando el tema…</p>}>
      <ThreadView params={params} />
    </Suspense>
  );
}

async function ThreadView({ params }: { params: Promise<{ slug: string; hilo: string }> }) {
  const { slug, hilo } = await params;
  const user = await requireUser(`/cursos/${slug}/foro/${hilo}`);
  const course = await getCourseOutline(slug);
  if (!course) notFound();
  const thread = await getThread(hilo);
  // Mismo 404 si no existe o es de otro curso.
  if (!thread || thread.courseId !== course.id) notFound();
  const role = await getCommunityRole(user, course.id);
  if (!role.access) redirect(`/cursos/${slug}`);

  const forumUrl = `/cursos/${slug}/foro`;
  const [first, ...replies] = thread.posts;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <Link href={forumUrl} className="text-sm text-muted hover:text-white">
          Volver al foro de {course.title}
        </Link>
        <h1 className="break-words text-2xl sm:text-3xl">{thread.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {thread.pinned && <span className="chip chip-accent">Fijado</span>}
          {thread.locked && <span className="chip">Cerrado</span>}
          {(role.moderate || canDelete(role, thread.userId, user.id)) && (
            <span className="ml-auto flex flex-wrap gap-4">
              {role.moderate && (
                <>
                  <CommunityAction action={thread.pinned ? "unpin" : "pin"} id={thread.id} label={thread.pinned ? "Quitar de fijados" : "Fijar arriba"} />
                  <CommunityAction action={thread.locked ? "unlock" : "lock"} id={thread.id} label={thread.locked ? "Reabrir tema" : "Cerrar tema"} />
                </>
              )}
              <CommunityAction
                action="deleteThread"
                id={thread.id}
                label="Borrar tema"
                confirm="¿Borrar el tema y todas sus respuestas? No se puede deshacer."
                redirectTo={forumUrl}
              />
            </span>
          )}
        </div>
      </header>

      {first && <Message highlight author={first.author} isTeacher={first.isTeacher} createdAt={first.createdAt} body={first.body} />}

      <section aria-labelledby="respuestas" className="space-y-3">
        <h2 id="respuestas" className="text-sm font-medium text-subtle">
          {replies.length ? plural(replies.length, "respuesta", "respuestas") : "Todavía no hay respuestas"}
        </h2>
        {replies.length > 0 && (
          <ol className="space-y-3">
            {replies.map((p) => (
              <li key={p.id}>
                <Message
                  author={p.author}
                  isTeacher={p.isTeacher}
                  createdAt={p.createdAt}
                  body={p.body}
                  actions={
                    canDelete(role, p.userId, user.id) ? (
                      <CommunityAction action="deletePost" id={p.id} label="Borrar" confirm="¿Borrar este mensaje?" />
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ol>
        )}
      </section>

      {canReply(role, thread.locked) ? (
        <section className="glass space-y-3 p-5 sm:p-6">
          <h2 className="text-lg">Responder al tema</h2>
          <ReplyForm threadId={thread.id} />
        </section>
      ) : (
        <p className="inset px-5 py-4 text-sm text-muted">Este tema está cerrado. Si tienes otra duda, abre un tema nuevo en el foro.</p>
      )}
    </div>
  );
}
