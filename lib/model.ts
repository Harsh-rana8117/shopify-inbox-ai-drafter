import { createGoogle } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";

const GEMINI = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// Used only when there's no Gemini key. Free models are often rate-limited, so
// OpenRouter tries these in order. OPENROUTER_MODEL puts a different one first.
const OPENROUTER = [
  process.env.OPENROUTER_MODEL || "z-ai/glm-5.3:free",
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
];

/** The model that writes the replies. With a Gemini key, it's always Gemini, never a mix. */
export function drafter(): { model: LanguageModel; name: string } | null {
  const gemini = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (gemini) return { model: createGoogle({ apiKey: gemini })(GEMINI), name: `google/${GEMINI}` };
  const openrouter = process.env.OPENROUTER_API_KEY;
  if (openrouter) return { model: createOpenRouter({ apiKey: openrouter }).chat(OPENROUTER[0], { models: OPENROUTER }), name: "openrouter" };
  return null;
}
