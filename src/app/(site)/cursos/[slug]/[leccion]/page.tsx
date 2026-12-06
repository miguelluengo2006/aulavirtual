import { Suspense } from "react";
import { preconnect } from "react-dom";
import { LessonActions, LessonFrame } from "@/components/classroom/lesson-frame";
import { SectionTabs } from "@/components/classroom/section-tabs";
import { LessonResources } from "@/components/classroom/lesson-resources";
import { LessonDoubts } from "@/components/community/lesson-doubts";
import { VideoPlayer } from "@/components/video-player";
import { loadLesson, testUrl } from "@/lib/lesson-page";
import { r2Origin } from "@/lib/r2";
import { resourcesForLesson } from "@/lib/resources";

export default function LessonPage({ params }: PageProps<"/cursos/[slug]/[leccion]">) {
  return (
    <Suspense fallback={<p className="text-subtle">Cargando lección…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}

// Página del vídeo: reproductor, botones para avanzar y, debajo, un apartado cada vez
// (Resumen, Recursos, Dudas) para no amontonar tarjetas.
async function Lesson({ params }: { params: Promise<{ slug: string; leccion: string }> }) {
  const { slug, leccion } = await params;
  const ctx = await loadLesson(slug, leccion, `/cursos/${slug}/${leccion}`);
  const { course, lesson, currentModule, progress, quizResults, user, role } = ctx;

  // Abre ya la conexión con R2: el primer segmento llega antes.
  const videoOrigin = r2Origin();
  if (videoOrigin) preconnect(videoOrigin, { crossOrigin: "anonymous" });

  const res = await resourcesForLesson(lesson.id, currentModule?.id ?? null);
  const mine = progress.get(lesson.id);
  const hasSummary = Boolean(lesson.description) || lesson.keyPoints.length > 0;
  const quiz = lesson.quiz && lesson.quiz.questions.length > 0 ? lesson.quiz : null;
  const result = quiz ? quizResults.get(quiz.id) : undefined;
  const resourceTotal = res.lesson.length + res.module.length;

  const summary = hasSummary ? (
    <div className="space-y-5">
      {lesson.description && <p className="leading-relaxed text-muted">{lesson.description}</p>}
      {lesson.keyPoints.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-subtle">Ideas clave</h2>
          <ul className="space-y-2.5">
            {lesson.keyPoints.map((k, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  ) : null;

  return (
    <LessonFrame ctx={ctx} tab="video">
      <VideoPlayer
        lessonId={lesson.id}
        watermark={ctx.watermark}
        // Retoma donde lo dejó, salvo que ya la haya terminado.
        startAt={mine && !mine.completed ? mine.position : 0}
      />

      <LessonActions
        ctx={ctx}
        secondary={quiz ? { href: testUrl(course.slug, lesson.externalId), label: result ? "Repetir el test" : "Hacer el test" } : undefined}
      />

      <SectionTabs
        sections={[
          ...(summary ? [{ id: "resumen", label: "Resumen", content: summary }] : []),
          ...(resourceTotal > 0
            ? [
                {
                  id: "recursos",
                  label: "Recursos",
                  count: resourceTotal,
                  content: <LessonResources lesson={res.lesson} module={res.module} moduleTitle={currentModule?.title} />,
                },
              ]
            : []),
          {
            id: "dudas",
            label: "Dudas",
            content: <LessonDoubts lessonId={lesson.id} userId={user.id} role={role} forumUrl={`/cursos/${course.slug}/foro`} />,
          },
        ]}
      />
    </LessonFrame>
  );
}
