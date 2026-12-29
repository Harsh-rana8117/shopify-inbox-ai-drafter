import { createGoogle } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";

/**
 * The one model that writes the replies, read from OPENROUTER_DRAFTER_MODEL on every
 * request. The tracking plan fixes that name, but the model can be a Gemini one:
 * "google/..." goes straight to Google when there's a Gemini key.
 */
export function drafter(): { model: LanguageModel; name: string } | null {
  const name = process.env.OPENROUTER_DRAFTER_MODEL;
  const gemini = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const openrouter = process.env.OPENROUTER_API_KEY;
  if (name?.startsWith("google/") && gemini) return { model: createGoogle({ apiKey: gemini })(name.slice("google/".length)), name };
  if (name && openrouter) return { model: createOpenRouter({ apiKey: openrouter }).chat(name), name };
  return null;
}
