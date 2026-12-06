import { describe, expect, it } from "vitest";
import {
  assistantRequestSchema,
  buildSystemPrompt,
  canAskNow,
  isModelNotFound,
  modelCandidates,
  MAX_HISTORY,
  splitSse,
  textFromGeminiEvent,
  trimHistory,
} from "./assistant-rules";

describe("límite de mensajes", () => {
  it("permite hasta 20 en 10 min y 100 al día", () => {
    expect(canAskNow(0, 0)).toBe(true);
    expect(canAskNow(19, 99)).toBe(true);
    expect(canAskNow(20, 20)).toBe(false);
    expect(canAskNow(1, 100)).toBe(false);
  });
});

describe("petición", () => {
  it("valida la pregunta", () => {
    expect(assistantRequestSchema.safeParse({ lessonId: "a", question: "  " }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ lessonId: "a", question: "x".repeat(2001) }).success).toBe(false);
    const ok = assistantRequestSchema.parse({ lessonId: "a", question: " ¿Qué es BIM? " });
    expect(ok.question).toBe("¿Qué es BIM?");
    expect(ok.history).toEqual([]);
  });
});

describe("trimHistory", () => {
  it("empieza por el alumno, alterna y acaba en respuesta", () => {
    const h = trimHistory([
      { role: "model", text: "hola" },
      { role: "user", text: "a" },
      { role: "user", text: "b" },
      { role: "model", text: "c" },
      { role: "user", text: "d" },
    ]);
    expect(h).toEqual([
      { role: "user", text: "b" },
      { role: "model", text: "c" },
    ]);
  });
  it("se queda con los últimos turnos", () => {
    const long = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: String(i) }) as const);
    const h = trimHistory([...long]);
    expect(h.length).toBeLessThanOrEqual(MAX_HISTORY);
    expect(h[0].role).toBe("user");
    expect(h[h.length - 1].role).toBe("model");
  });
});

describe("buildSystemPrompt", () => {
  const course = {
    title: "BIM",
    description: "Curso de BIM",
    modules: [
      {
        title: "Inicio",
        lessons: [
          { id: "l1", title: "Qué es BIM", description: "Intro", keyPoints: ["BIM es una metodología"] },
          { id: "l2", title: "Niveles", description: null, keyPoints: [] },
        ],
      },
    ],
  };
  it("incluye el temario y marca la lección actual", () => {
    const p = buildSystemPrompt(course, "l2", "Ana");
    expect(p).toContain("«BIM»");
    expect(p).toContain("BIM es una metodología");
    expect(p).toContain("1.2 Niveles  ← LECCIÓN ACTUAL");
    expect(p).toContain("Ahora está en la lección 1.2 Niveles");
    expect(p).toContain("Ana");
    // Solo el contenido del curso: nada de conocimiento de fuera.
    expect(p).toContain("SOLO respondes preguntas sobre el contenido de ESTE curso");
    expect(p).toContain("No des orientaciones generales ni conocimiento de fuera del curso");
  });
});

describe("respuesta de Gemini en streaming", () => {
  it("separa eventos y conserva lo incompleto", () => {
    const { events, rest } = splitSse('data: {"a":1}\n\ndata: {"b":2}\r\n\r\ndata: {"c"');
    expect(events).toEqual(['{"a":1}', '{"b":2}']);
    expect(rest).toBe('data: {"c"');
  });
  it("saca el texto (sin el razonamiento interno)", () => {
    const ev = JSON.stringify({
      candidates: [{ content: { parts: [{ text: "pienso", thought: true }, { text: "Hola " }, { text: "mundo" }] } }],
    });
    expect(textFromGeminiEvent(ev)).toBe("Hola mundo");
    expect(textFromGeminiEvent("no json")).toBe("");
  });
});

describe("modelo de Gemini", () => {
  it("por defecto, el económico (Flash-Lite) con reservas", () => {
    expect(modelCandidates()).toEqual(["gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-flash-latest"]);
    expect(modelCandidates("  ")[0]).toBe("gemini-flash-lite-latest");
  });
  it("GEMINI_MODEL va primero, sin repetir", () => {
    expect(modelCandidates("gemini-2.5-flash-lite")).toEqual(["gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"]);
  });
  it("solo cambia de modelo si Google no lo conoce", () => {
    expect(isModelNotFound(404, "")).toBe(true);
    expect(isModelNotFound(400, "models/x is not found for API version v1beta")).toBe(true);
    expect(isModelNotFound(429, "quota")).toBe(false);
    expect(isModelNotFound(403, "API key not valid")).toBe(false);
  });
});
