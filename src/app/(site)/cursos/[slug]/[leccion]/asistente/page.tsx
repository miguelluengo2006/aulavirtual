import { Suspense } from "react";
import { CourseAssistant } from "@/components/classroom/course-assistant";
import { LessonActions, LessonFrame } from "@/components/classroom/lesson-frame";
import { lessonUrl, loadLesson } from "@/lib/lesson-page";

export default function LessonAssistantPage({ params }: PageProps<"/cursos/[slug]/[leccion]/asistente">) {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando el asistente…</p>}>
      <LessonAssistant params={params} />
    </Suspense>
  );
}

// Asistente del curso (Gemini), con la lección actual como contexto.
async function LessonAssistant({ params }: { params: Promise<{ slug: string; leccion: string }> }) {
  const { slug, leccion } = await params;
  const ctx = await loadLesson(slug, leccion, `/cursos/${slug}/${leccion}/asistente`);
  return (
    <LessonFrame ctx={ctx} tab="asistente">
      <CourseAssistant lessonId={ctx.lesson.id} enabled={Boolean(process.env.GEMINI_API_KEY)} />
      <LessonActions ctx={ctx} at="asistente" secondary={{ href: lessonUrl(ctx.course.slug, ctx.lesson.externalId), label: "Volver al vídeo" }} />
    </LessonFrame>
  );
}
