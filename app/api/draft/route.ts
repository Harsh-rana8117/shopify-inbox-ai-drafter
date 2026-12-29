import { generateText, Output } from "ai";
import { z } from "zod";
import { analyse } from "@/lib/analyse";
import { findQuestion, LIVE } from "@/lib/catalog";
import { checkReply } from "@/lib/check";
import { drafter } from "@/lib/model";
import { capture, once, pilotOn, saveDraft, savedDrafts } from "@/lib/pilot";
import { buildPrompt, HONEST_UNKNOWN, SYSTEM_PROMPT } from "@/lib/prompt";
import type { DraftResult, Question, Status } from "@/lib/types";

export const maxDuration = 120;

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
  // The question and product page always come from the CSVs, never the browser.
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("That request is too long or incomplete. Shorten it and try again.", 400);
  const found = findQuestion(body.data.questionId);
  if (!found) return fail("That question isn't in the questions file.", 404);

  // The pilot flag comes before everything else: if it's off, no draft and no event.
  if (!(await pilotOn())) return fail("The reply drafter is off for this store.", 403);
  // The public page takes no instructions, so visitors can't use the model for anything else.
  const ask = LIVE ? { questionId: body.data.questionId } : body.data;
  const done = await once(found.question.id, () => draftOnce(request, found, ask));
  return done ?? fail("A draft for this question is already being written.", 409);
}

/** Live drafts are kept in memory only, so repeat visits don't use up the model's free requests. */
const liveDrafts = new Map<string, DraftResult>();

/** The tracking plan counts one draft per question, so a second request gets the same draft back. */
async function draftOnce(
  request: Request,
  { question, product }: NonNullable<ReturnType<typeof findQuestion>>,
  ask: z.infer<typeof bodySchema>,
) {
  const live = liveDrafts.get(question.id);
  if (live) return Response.json(live);
  const saved = LIVE ? undefined : savedDrafts()[question.id];
  if (saved?.logged) return Response.json(saved.result);
  if (saved) return logDraft(question, saved.result); // written earlier, but PostHog never confirmed it

  const ai = drafter();
  if (!ai) return fail("The model isn't set up. Add OPENROUTER_DRAFTER_MODEL and its key to the environment, then restart the app.", 500);
  const analysis = analyse(question, product);
  const prompt = buildPrompt(question, product, analysis, ask);

  const generate = async (text: string) => {
    const { output } = await generateText({
      model: ai.model,
      system: SYSTEM_PROMPT,
      prompt: text,
      output: Output.object({ schema: draftSchema }),
      temperature: 0.2,
      maxRetries: 2,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
    console.log(`Drafted ${question.id} with ${ai.name}`);
    // The page can't answer: always the exact sentence, whatever the model wrote around it.
    if (analysis.pageSilent || (output.status === "needs_merchant" && !analysis.settled)) {
      return { ...output, status: "needs_merchant" as const, reply: HONEST_UNKNOWN, factsUsed: [], problems: [] };
    }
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
      model: ai.name,
      status,
      reply: draft.reply.replace(/\r\n?/g, "\n").trim(), // text boxes only keep \n, so a \r would look like an edit
      factsUsed,
      toConfirm,
      warnings: [
        ...draft.problems.map((p) => `Check the draft: ${p}`),
        ...(dropped ? [`${dropped} quoted fact${dropped > 1 ? "s" : ""} didn't match the page and ${dropped > 1 ? "were" : "was"} removed.`] : []),
      ],
    };
    if (!result.reply) throw new Error("The model returned an empty reply");
    if (LIVE) {
      liveDrafts.set(question.id, result);
      return Response.json(result);
    }
    saveDraft(question.id, result);
    return await logDraft(question, result);
  } catch (error) {
    console.error("Draft failed:", error instanceof Error ? `${error.name}: ${error.message}` : error);
    return fail("The model didn't return a usable draft. It may be busy or out of free requests. Try again in a minute.", 502);
  }
}

async function logDraft(question: Question, result: DraftResult) {
  try {
    await capture("ai_draft_created", question, result, null);
    return Response.json(result);
  } catch (error) {
    console.error("PostHog didn't accept the event:", error instanceof Error ? error.message : error);
    return fail("The draft is written, but PostHog didn't confirm it. Try again to log it.", 502);
  }
}
