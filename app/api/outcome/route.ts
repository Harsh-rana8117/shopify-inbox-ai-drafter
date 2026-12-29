import { z } from "zod";
import { findQuestion, LIVE } from "@/lib/catalog";
import { capture, once, pilotOn, savedDrafts } from "@/lib/pilot";
import type { Outcome } from "@/lib/types";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), questionId: z.string(), text: z.string().max(5000).refine((t) => t.trim() !== "") }),
  z.object({ action: z.literal("discard"), questionId: z.string() }),
]);

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Logs what the merchant did with a draft. Each draft gets exactly one outcome. */
export async function POST(request: Request) {
  if (LIVE) return fail("This page is a demo, so nothing is sent or logged.", 403);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("The reply is empty or too long. Fix it and try again.", 400);
  const body = parsed.data;
  const found = findQuestion(body.questionId);
  if (!found) return fail("That question isn't in the questions file.", 404);
  if (!(await pilotOn())) return fail("The reply drafter is off for this store.", 403);

  const done = await once(body.questionId, async () => {
    const draft = savedDrafts()[body.questionId];
    if (!draft?.logged) return fail("There's no draft for this question yet.", 409);
    if (draft.outcome) return fail("This draft already has an outcome. Reload the page to see it.", 409);

    const sentText = body.action === "send" ? body.text : null;
    const outcome: Outcome =
      sentText === null ? "ai_draft_discarded" : sentText === draft.result.reply ? "ai_draft_sent_unchanged" : "ai_draft_sent_edited";
    try {
      await capture(outcome, found.question, draft.result, sentText);
    } catch (error) {
      console.error("PostHog didn't accept the event:", error instanceof Error ? error.message : error);
      return fail("PostHog didn't confirm this, so nothing was logged. Try again.", 502);
    }
    return Response.json({ outcome, sentText });
  });
  return done ?? fail("This draft is already being saved.", 409);
}
