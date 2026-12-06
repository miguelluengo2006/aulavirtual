import { and, asc, eq, inArray, or } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { courses, enrollments, lessonProgress, lessons, modules, subscriptions } from "@/db/schema";
import { CourseCover } from "@/components/landing/marketing";
import { plural } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default function MisCursosPage() {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando…</p>}>
      <MyCourses />
    </Suspense>
  );
}

async function MyCourses() {
  const user = await requireUser("/mis-cursos");
  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-3xl sm:text-4xl">Hola, {user.name.split(" ")[0]}</h1>
        <p className="text-muted">Tus cursos y por dónde ibas.</p>
      </header>
      <CourseHome userId={user.id} />
    </div>
  );
}

async function CourseHome({ userId }: { userId: string }) {
  const user = { id: userId };

  const [sub] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, user.id),
        inArray(subscriptions.status, ["active", "trialing"]),
      ),
    )
    .limit(1);

  const purchased = db
    .select({ courseId: enrollments.courseId })
    .from(enrollments)
    .where(eq(enrollments.userId, user.id));

  const list = await db
    .select({
      id: courses.id,
      slug: courses.slug,
      title: courses.title,
      description: courses.description,
    })
    .from(courses)
    .where(
      and(
        inArray(courses.status, ["published", "archived"]),
        sub
          ? or(
              inArray(courses.id, purchased),
              and(eq(courses.status, "published"), eq(courses.includedInSubscription, true)),
            )
          : inArray(courses.id, purchased),
      ),
    )
    .orderBy(asc(courses.title));

  if (list.length === 0) {
    return (
      <div className="glass space-y-4 p-8">
        <p className="text-muted">
          Aún no tienes cursos. Cuando compres uno o te suscribas, aparecerán aquí.
        </p>
        <Link href="/cursos" className="btn btn-primary">
          Ver el catálogo
        </Link>
      </div>
    );
  }

  // Lecciones de esos cursos en orden, con el progreso de este alumno.
  const rows = await db
    .select({
      courseId: lessons.courseId,
      externalId: lessons.externalId,
      title: lessons.title,
      completedAt: lessonProgress.completedAt,
      lastSeenAt: lessonProgress.lastSeenAt,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, user.id)))
    .where(inArray(lessons.courseId, list.map((c) => c.id)))
    .orderBy(asc(modules.position), asc(lessons.position));

  const cards = list.map((c) => {
    const ls = rows.filter((r) => r.courseId === c.id);
    const done = ls.filter((l) => l.completedAt).length;
    const last = ls.filter((l) => l.lastSeenAt).sort((a, b) => +b.lastSeenAt! - +a.lastSeenAt!)[0];
    // Seguir: la última que vio si no la terminó; si no, la primera sin terminar.
    const next = (last && !last.completedAt ? last : ls.find((l) => !l.completedAt)) ?? ls[0];
    const pct = ls.length ? Math.round((done / ls.length) * 100) : 0;
    return { ...c, done, total: ls.length, pct, next, lastSeen: last?.lastSeenAt ?? null, position: next ? ls.indexOf(next) + 1 : 0 };
  });
  // Arriba, el curso que tocó por última vez.
  cards.sort((a, b) => (+(b.lastSeen ?? 0) - +(a.lastSeen ?? 0)) || a.title.localeCompare(b.title));
  const [main, ...rest] = cards;
  const label = (c: (typeof cards)[number]) => (c.done === 0 && !c.lastSeen ? "Empezar el curso" : c.pct === 100 ? "Repasar" : "Continuar");

  return (
    <div className="space-y-10">
      <section aria-labelledby="seguir" className="space-y-4">
        <h2 id="seguir" className="text-sm font-medium text-subtle">
          {main.lastSeen ? "Continúa donde lo dejaste" : "Tu curso"}
        </h2>
        <article className="glass overflow-hidden !rounded-[2rem] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <CourseCover slug={main.slug} className="min-h-40 md:min-h-full">
            <div className="flex h-full flex-col justify-end p-6 sm:p-8">
              <p className="text-sm text-white/70">Curso</p>
              <p className="text-2xl font-semibold tracking-tight sm:text-3xl">{main.title}</p>
            </div>
          </CourseCover>
          <div className="space-y-6 p-6 sm:p-8">
            {main.next && (
              <div className="space-y-1">
                <p className="text-sm text-subtle">
                  {main.pct === 100 ? "Curso terminado" : `Lección ${main.position} de ${main.total}`}
                </p>
                <p className="text-xl font-medium">{main.next.title}</p>
              </div>
            )}
            <Progress done={main.done} total={main.total} pct={main.pct} />
            <div className="flex flex-wrap gap-2">
              {main.next && (
                <Link href={`/cursos/${main.slug}/${main.next.externalId}`} className="btn btn-primary">
                  {label(main)}
                </Link>
              )}
              <Link href={`/cursos/${main.slug}`} className="btn btn-ghost">
                Ver el temario
              </Link>
              <Link href={`/cursos/${main.slug}/foro`} className="btn btn-ghost">
                Foro
              </Link>
            </div>
          </div>
        </article>
      </section>

      {rest.length > 0 && (
        <section aria-labelledby="otros" className="space-y-4">
          <h2 id="otros" className="text-sm font-medium text-subtle">
            Tus otros cursos
          </h2>
          <ul className="grid gap-5 md:grid-cols-2">
            {rest.map((c) => (
              <li key={c.id} className="glass flex h-full flex-col gap-5 p-6">
                <div className="flex-1 space-y-1">
                  <h3 className="text-lg">{c.title}</h3>
                  {c.next && <p className="text-sm text-subtle">Siguiente: {c.next.title}</p>}
                </div>
                <Progress done={c.done} total={c.total} pct={c.pct} />
                <div className="flex flex-wrap gap-2">
                  {c.next && (
                    <Link href={`/cursos/${c.slug}/${c.next.externalId}`} className="btn btn-primary btn-sm">
                      {label(c)}
                    </Link>
                  )}
                  <Link href={`/cursos/${c.slug}`} className="btn btn-ghost btn-sm">
                    Ver el temario
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Progress({ done, total, pct }: { done: number; total: number; pct: number }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-muted">
          {done} de {plural(total, "lección vista", "lecciones vistas")}
        </span>
        <span className={pct === 100 ? "text-accent" : "text-muted"}>{pct} %</span>
      </div>
      <div className="progress-track">
        <div className="progress-bar" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
