import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { z } from "zod";
import { analyse } from "@/lib/analyse";
import { findQuestion } from "@/lib/catalog";
import { checkReply } from "@/lib/check";
import { buildPrompt, SYSTEM_PROMPT } from "@/lib/prompt";
import type { DraftResult, Status } from "@/lib/types";

export const maxDuration = 120;

// Free models are often rate-limited, so OpenRouter tries these in order.
// Set OPENROUTER_MODEL in .env.local to put a different model first.
const MODELS = [
  process.env.OPENROUTER_MODEL || "z-ai/glm-5.3:free",
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
];

const FIELDS = ["title", "type", "price", "size", "description", "ingredients", "allergens", "usage"] as const;
const draftSchema = z.object({
  status: z.enum(["answered", "partly_answered", "needs_merchant"]),
  reply: z.string(),
  factsUsed: z.array(z.object({ field: z.enum(FIELDS), quote: z.string() })),
  toConfirm: z.array(z.string()),
});

const bodySchema = z.object({
  questionId: z.string(),
  instruction: z.string().trim().max(300).optional(),
  currentReply: z.string().max(3000).optional(),
});

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return fail("OPENROUTER_API_KEY is missing. Add it to .env.local and restart the server.", 500);

  // The question and product page always come from the CSVs, never the browser.
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("That request is too long or incomplete. Shorten it and try again.", 400);
  const found = findQuestion(body.data.questionId);
  if (!found) return fail("That question isn't in the questions file.", 404);

  const { question, product } = found;
  const analysis = analyse(question, product);
  const prompt = buildPrompt(question, product, analysis, body.data);
  const model = createOpenRouter({ apiKey }).chat(MODELS[0], { models: MODELS });

  const generate = async (text: string) => {
    const { output, response } = await generateText({
      model,
      system: SYSTEM_PROMPT,
      prompt: text,
      output: Output.object({ schema: draftSchema }),
      temperature: 0.2,
      maxRetries: 2,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
    console.log(`Drafted ${question.id} with ${response.modelId}`);
    return { ...output, problems: checkReply(output.reply, question, product, analysis) };
  };

  try {
    let draft = await generate(prompt);
    if (draft.problems.length) {
      // One chance to fix it. Keep the retry only if it's actually better.
      const fixes = draft.problems.map((p) => `- ${p}`).join("\n");
      const retry = await generate(
        `${prompt}\n\nYour last draft was:\n${JSON.stringify(draft.reply)}\n\nFix these problems:\n${fixes}`,
      ).catch(() => null);
      if (retry && retry.problems.length < draft.problems.length) draft = retry;
    }

    // Keep only quotes that really are on the page.
    const claimed = draft.factsUsed.filter(({ field }) => product[field]);
    const factsUsed = claimed.filter(({ field, quote }) => {
      const value = field === "price" ? `$${product.price}` : product[field];
      return quote.trim() !== "" && value.toLowerCase().includes(quote.trim().toLowerCase());
    });
    const dropped = claimed.length - factsUsed.length;

    // The model can't mark a question fully answered when code found a gap.
    let status: Status = draft.status;
    const toConfirm = [...draft.toConfirm];
    if (status === "answered" && (analysis.notOnPage.length || analysis.productMismatch || toConfirm.length)) {
      status = "partly_answered";
    }
    if (!toConfirm.length) toConfirm.push(...analysis.notOnPage);

    const result: DraftResult = {
      status,
      reply: draft.reply.trim(),
      factsUsed,
      toConfirm,
      warnings: [
        ...draft.problems.map((p) => `Check the draft: ${p}`),
        ...(dropped ? [`${dropped} quoted fact${dropped > 1 ? "s" : ""} didn't match the page and ${dropped > 1 ? "were" : "was"} removed.`] : []),
      ],
    };
    return Response.json(result);
  } catch (error) {
    console.error("Draft failed:", error instanceof Error ? `${error.name}: ${error.message}` : error);
    return fail("The model didn't return a usable draft. It may be busy or out of free requests. Try again in a minute.", 502);
  }
}
