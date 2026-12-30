import { GoogleGenAI } from "@google/genai";
import { NON_LEAKING_REFUSAL, type RetrievedChunk } from "./retrieval";

export const GENERATION_MODEL = "gemini-2.5-flash";

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment variables.");
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

export async function generateGroundedAnswer(
  question: string,
  chunks: RetrievedChunk[]
): Promise<{ answer: string; outcome: "answered" | "refused" }> {
  // Brief 1 Step 6: if SQL returned no authorized chunks, return the exact
  // non-leaking refusal without calling the LLM at all.
  if (chunks.length === 0) {
    return { answer: NON_LEAKING_REFUSAL, outcome: "refused" };
  }

  const contextBlock = chunks
    .map((c, idx) => `Source ${idx + 1} (${c.cardTitle}):\n${c.content}`)
    .join("\n\n---\n\n");

  const prompt = [
    "You are the Proudly Tutors answer desk.",
    "Answer the question using ONLY the authorized sources provided below.",
    "Rules:",
    "1. Never use outside knowledge, never guess, and never mention restricted information or permissions.",
    `2. If the provided sources do not directly answer the question, reply with this exact sentence and nothing else: ${NON_LEAKING_REFUSAL}`,
    "3. Keep the answer concise, plain English, and directly grounded in the sources.",
    "",
    "AUTHORIZED SOURCES:",
    contextBlock,
    "",
    `QUESTION: ${question}`,
  ].join("\n");

  const ai = getClient();
  const response = await ai.models.generateContent({
    model: GENERATION_MODEL,
    contents: prompt,
  });

  const text = (response.text || "").trim();
  if (!text || text === NON_LEAKING_REFUSAL) {
    return { answer: NON_LEAKING_REFUSAL, outcome: "refused" };
  }

  return { answer: text, outcome: "answered" };
}
