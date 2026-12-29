import { DRAFTER_VERSION, save, savedReply } from "./shared.mjs";

const APP = process.env.APP_URL || "http://localhost:3000";

/** promptfoo provider: gets each reply from the real app, exactly as a merchant would. */
export default class DrafterProvider {
  id() {
    return "shopper-reply-drafter";
  }

  async callApi(_prompt, { vars }) {
    const id = vars.question_id;
    const saved = savedReply(id);
    if (saved) return { output: saved.reply };
    try {
      const res = await fetch(`${APP}/api/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: id }),
        signal: AbortSignal.timeout(120_000),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error };
      save("replies", id, { version: DRAFTER_VERSION, reply: data.reply, appWarnings: data.warnings });
      return { output: data.reply };
    } catch (e) {
      return { error: `Couldn't get a reply from ${APP}: ${e.message}` };
    }
  }
}
