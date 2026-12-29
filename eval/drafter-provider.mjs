import { DRAFTER_VERSION, GEMINI_DRAFTER, save, savedReply } from "./shared.mjs";

const APP = process.env.APP_URL || "http://localhost:3000";

// Gemini's free tier also limits requests per minute, so space the drafts out.
const GAP = Number(process.env.DRAFT_GAP_MS ?? (GEMINI_DRAFTER ? 6000 : 0));
let next = 0;
async function myTurn() {
  const start = Math.max(Date.now(), next);
  next = start + GAP;
  await new Promise((r) => setTimeout(r, start - Date.now()));
}

/** promptfoo provider: gets each reply from the real app, exactly as a merchant would. */
export default class DrafterProvider {
  id() {
    return "shopper-reply-drafter";
  }

  async callApi(_prompt, { vars }) {
    const id = vars.question_id;
    const saved = savedReply(id);
    if (saved) return { output: saved.reply };
    await myTurn();
    try {
      const res = await fetch(`${APP}/api/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: id }),
        signal: AbortSignal.timeout(120_000),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error };
      if (GEMINI_DRAFTER && data.model !== GEMINI_DRAFTER) return { error: `Written by ${data.model}, not ${GEMINI_DRAFTER}. Restart the app.` };
      save("replies", id, { version: DRAFTER_VERSION, reply: data.reply, model: data.model, appWarnings: data.warnings });
      return { output: data.reply };
    } catch (e) {
      return { error: `Couldn't get a reply from ${APP}: ${e.message}` };
    }
  }
}
