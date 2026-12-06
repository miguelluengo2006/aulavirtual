import { and, asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ToastProvider } from "@/app/admin/_components/feedback";
import { ResourcesPanel } from "@/app/admin/_components/resources-panel";
import { db } from "@/db";
import { courses, courseTeachers, lessons, modules } from "@/db/schema";
import { resourcesForCourseEdit } from "@/lib/resources";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Recursos del curso", robots: { index: false, follow: false } };

export default function TeacherResourcesPage({ params }: PageProps<"/profesor/cursos/[id]/recursos">) {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando…</p>}>
      <TeacherResources params={params} />
    </Suspense>
  );
}

// Recursos de un curso para su profesor (o el admin). La página solo muestra;
// cada cambio lo vuelve a comprobar la acción en el servidor (adminAction + courseStaff).
async function TeacherResources({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole(["teacher", "admin"], `/profesor/cursos/${id}/recursos`);

  const course = await db.query.courses.findFirst({
    where: eq(courses.id, id),
    columns: { id: true, slug: true, title: true },
    with: {
      modules: {
        orderBy: asc(modules.position),
        columns: { id: true, title: true },
        with: { lessons: { orderBy: asc(lessons.position), columns: { id: true, title: true } } },
      },
    },
  });
  if (!course) notFound();
  if (user.role !== "admin") {
    const [own] = await db
      .select({ c: courseTeachers.courseId })
      .from(courseTeachers)
      .where(and(eq(courseTeachers.courseId, id), eq(courseTeachers.userId, user.id)))
      .limit(1);
    // Mismo 404 si no es su curso: no revela qué cursos existen.
    if (!own) notFound();
  }
  const list = await resourcesForCourseEdit(course.id);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link href="/profesor" className="text-sm text-muted hover:text-white">
          Tus cursos como profesor
        </Link>
        <h1 className="text-3xl sm:text-4xl">Recursos de {course.title}</h1>
        <p className="max-w-3xl text-muted">
          Sube archivos (PDF, planos, modelos…) o añade enlaces a cada lección o a un módulo entero. Los alumnos del curso
          los ven en la página del vídeo y pueden descargarlos.
        </p>
      </header>
      <ToastProvider>
        <div className="admin-shell rounded-3xl p-4 sm:p-6">
          <ResourcesPanel modules={course.modules} resources={list} />
        </div>
      </ToastProvider>
    </div>
  );
}
