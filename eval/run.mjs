// Grades the replies with promptfoo, saves progress, and writes the report.
// Run it again to carry on where it stopped: npm run grade
import { spawnSync } from "node:child_process";
import { writeReport } from "./report.mjs";
import { GEMINI_DRAFTER, JUDGE_MODEL, questions, savedGrade, savedReply } from "./shared.mjs";

const APP = process.env.APP_URL || "http://localhost:3000";
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const claudeJudge = JUDGE_MODEL.startsWith("claude-code/");
if (!claudeJudge && !process.env.OPENROUTER_JUDGE_API_KEY) stop("OPENROUTER_JUDGE_API_KEY is missing from .env.local.");
if (!(await fetch(APP).catch(() => null))?.ok) stop(`The app isn't running at ${APP}. Start it with: npm run dev`);

let pending = questions.map((q) => q.id).filter((id) => !savedGrade(id));

// OpenRouter's free models have a daily limit. Only start what today's requests can finish: up to
// two for a new draft, plus one if the judge is also a free OpenRouter model.
const draftCost = GEMINI_DRAFTER ? 0 : !process.env.OPENROUTER_MODEL || process.env.OPENROUTER_MODEL.endsWith(":free") ? 2 : 0;
const judgeCost = JUDGE_MODEL.endsWith(":free") ? 1 : 0;
const cost = (id) => (savedReply(id) ? 0 : draftCost) + judgeCost;
const usesFree = draftCost + judgeCost > 0;
if (usesFree && pending.length) {
  const res = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` } });
  const { remaining, limit } = (await res.json()).data.free_model_daily_requests;
  let budget = remaining;
  const fits = pending.toSorted((a, b) => cost(a) - cost(b)).filter((id) => (budget -= cost(id)) >= 0);
  console.log(`Free requests left today: ${remaining} of ${limit}. Grading ${fits.length} of ${pending.length} remaining replies.`);
  pending = fits;
}

if (pending.length) {
  console.log(`Replies by ${GEMINI_DRAFTER ?? "OpenRouter"}. Judge: ${JUDGE_MODEL}. ${pending.length} to grade.`);
  spawnSync(
    "npx",
    ["-y", "promptfoo@0.128.0", "eval", "-c", "eval/promptfooconfig.mjs", "--no-cache", "--no-table", "-j", process.env.EVAL_CONCURRENCY || "3"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        EVAL_IDS: pending.join(","),
        PROMPTFOO_CONFIG_DIR: `${process.env.EVAL_CACHE || "eval/.cache"}/promptfoo`,
        PROMPTFOO_DISABLE_TELEMETRY: "1",
        PROMPTFOO_DISABLE_UPDATE: "1",
      },
    },
  );
}

const r = writeReport();
console.log(`\n${r.verdict}: ${r.ready} send-ready, ${r.failed.length} failed, ${r.missing.length} not graded. Report: ${r.dir}/`);
