import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL ?? "gemini-3.8-flash";

async function withRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: any) {
      const status = err?.status ?? err?.code;
      if ((status !== 503 && status !== 429) || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  throw new Error("unreachable");
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { message, history } = await req.json();

    // 1. Embed user question
    const embedRes = await withRetry(() =>
      ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: message,
        config: { outputDimensionality: 768 },
      })
    );
    const queryEmbedding = embedRes.embeddings?.[0]?.values;

    // 2. Retrieve top 12 matching chunks across all uploaded brochures
    const { data: chunks } = await supabaseAdmin.rpc("match_brochure_chunks", {
      query_embedding: queryEmbedding,
      match_threshold: 0.3,
      match_count: 12,
    });

    const contextText =
      chunks && chunks.length > 0
        ? chunks.map((c: { content: string }) => c.content).join("\n\n---\n\n")
        : "NO RELEVANT BROCHURE DATA FOUND.";

    const systemInstruction = `You are an expert Hyundai Automotive Consultant. Answer customer questions strictly using ONLY the provided brochure excerpts below.

RULES:
1. GROUNDING: Do NOT invent, assume, or extrapolate any specifications, features, prices, or engine figures. If the provided context does not contain the answer, explicitly state: "The uploaded brochures do not contain information regarding this topic."
2. FORMATTING:
   - When comparing vehicles (e.g., Alcazar vs. Creta) or variants (e.g., Prestige vs. Platinum vs. Signature), output a clean Markdown comparison table covering Engine/Performance, Safety, Comfort, and Technology where available.
   - When listing features, use structured bullet points grouped by category.
   - When recommending a vehicle (e.g., i20 vs. Aura), map the customer's stated requirements directly to verified brochure features.
3. CITATIONS: Cite the exact brochure file name at the end of claims or table sections (e.g., [Source: Hyundai_Alcazar_Brochure.pdf]).

BROCHURE EXCERPTS:
${contextText}`;

    const chatHistory = (history || []).map(
      (msg: { role: string; text: string }) => ({
        role: msg.role === "user" ? "user" : "model",
        parts: [{ text: msg.text }],
      })
    );

    // 3. Generate a strictly grounded answer
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: CHAT_MODEL,
        contents: [
          ...chatHistory,
          { role: "user", parts: [{ text: message }] },
        ],
        config: { systemInstruction, temperature: 0.2 },
      })
    );

    return NextResponse.json({ reply: response.text ?? "No response generated." });
  } catch (error: unknown) {
    const status = (error as any)?.status ?? (error as any)?.code;
    console.error("Chat error:", error);

    if (status === 503) {
      return NextResponse.json(
        { error: "The AI model is busy right now. Please try again in a minute." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Something went wrong while generating the answer." },
      { status: 500 }
    );
  }
}