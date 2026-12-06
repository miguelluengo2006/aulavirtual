import { and, count, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { assistantMessages, courses, lessons } from "@/db/schema";
import { canAccessCourse } from "@/lib/access";
import {
  assistantRequestSchema,
  buildSystemPrompt,
  canAskNow,
  isModelNotFound,
  modelCandidates,
  splitSse,
  textFromGeminiEvent,
  trimHistory,
} from "@/lib/assistant-rules";
import { getCourseOutline } from "@/lib/course-data";
import { getCurrentUser } from "@/lib/session";

// Respuestas largas en streaming: hasta 60 s.
export const maxDuration = 60;


const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * Asistente del curso. Comprueba sesión, acceso al curso y límite de mensajes,
 * y devuelve la respuesta de Gemini en streaming (texto plano).
 * La clave de Gemini solo vive en el servidor (GEMINI_API_KEY).
 */
export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return text("El asistente todavía no está activado.", 503);

  const user = await getCurrentUser();
  if (!user) return text("Tu sesión ha caducado. Vuelve a entrar.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return text("Petición no válida.", 400);
  }
  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) return text(parsed.error.issues[0]?.message ?? "Petición no válida.", 400);
  const { lessonId, question, history } = parsed.data;

  const [lesson] = await db
    .select({ courseId: lessons.courseId, slug: courses.slug })
    .from(lessons)
    .innerJoin(courses, eq(courses.id, lessons.courseId))
    .where(eq(lessons.id, lessonId))
    .limit(1);
  // Mismo 404 si no existe o no hay acceso.
  if (!lesson || !(await canAccessCourse(user.id, lesson.courseId))) return text("No encontrado.", 404);

  const since = (interval: string) => sql`now() - ${sql.raw(`interval '${interval}'`)}`;
  const tally = (interval: string) =>
    db
      .select({ n: count() })
      .from(assistantMessages)
      .where(and(eq(assistantMessages.userId, user.id), gt(assistantMessages.createdAt, since(interval))))
      .then(([r]) => r.n);
  const [last10, lastDay] = await Promise.all([tally("10 minutes"), tally("1 day")]);
  if (!canAskNow(last10, lastDay)) {
    return text("Has hecho muchas preguntas seguidas. Espera un rato y vuelve a intentarlo.", 429);
  }

  const course = await getCourseOutline(lesson.slug);
  if (!course) return text("No encontrado.", 404);

  await db.insert(assistantMessages).values({ userId: user.id, courseId: lesson.courseId, lessonId });

  const contents = [
    ...trimHistory(history).map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: question }] },
  ];
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: buildSystemPrompt(course, lessonId, user.name.split(" ")[0]) }] },
    contents,
    generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
  });

  // Modelo económico; si Google no reconoce el nombre (lo retiran o lo cambian),
  // se prueba el siguiente de la lista en vez de dejar al alumno sin respuesta.
  let upstream: Response | null = null;
  for (const model of modelCandidates(process.env.GEMINI_MODEL)) {
    try {
      upstream = await fetch(
        // GEMINI_BASE_URL solo para pruebas con un Gemini de mentira en local.
        `${process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: payload,
          signal: AbortSignal.timeout(55_000),
        },
      );
    } catch (e) {
      console.error("[asistente] no se pudo conectar con Gemini:", e);
      return text("El asistente no está disponible ahora mismo. Inténtalo en unos minutos.", 502);
    }
    if (upstream.ok) break;
    const detail = (await upstream.text().catch(() => "")).slice(0, 500);
    console.error(`[asistente] Gemini (${model}) respondió`, upstream.status, detail);
    if (!isModelNotFound(upstream.status, detail)) break;
  }
  if (!upstream || !upstream.ok || !upstream.body) {
    if (upstream?.status === 429) {
      return text("El asistente está muy solicitado ahora mismo. Inténtalo dentro de un minuto.", 503);
    }
    return text("El asistente no está disponible ahora mismo. Inténtalo en unos minutos.", 502);
  }

  // Convierte el SSE de Gemini en texto plano que el navegador va mostrando.
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          const { events } = splitSse(buffer + "\n\n");
          for (const e of events) controller.enqueue(encoder.encode(textFromGeminiEvent(e)));
          controller.close();
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const { events, rest } = splitSse(buffer);
        buffer = rest;
        const chunk = events.map(textFromGeminiEvent).join("");
        if (chunk) controller.enqueue(encoder.encode(chunk));
      } catch (e) {
        console.error("[asistente] corte en la respuesta:", e);
        controller.close();
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
