// Grades the replies with promptfoo, saves progress, and writes the report.
// Run it again to carry on where it stopped: npm run grade
import { spawnSync } from "node:child_process";
import { writeReport } from "./report.mjs";
import { JUDGE_MODEL, questions, savedGrade } from "./shared.mjs";

const APP = process.env.APP_URL || "http://localhost:3000";
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

if (!process.env.OPENROUTER_JUDGE_API_KEY) stop("OPENROUTER_JUDGE_API_KEY is missing from .env.local.");
if (!(await fetch(APP).catch(() => null))?.ok) stop(`The app isn't running at ${APP}. Start it with: npm run dev`);

let pending = questions.map((q) => q.id).filter((id) => !savedGrade(id));

// Free models have a daily limit. Only start what today's requests can finish
// (up to two for the draft and one for the judge).
const usesFree = !process.env.OPENROUTER_MODEL || [process.env.OPENROUTER_MODEL, JUDGE_MODEL].some((m) => m.endsWith(":free"));
if (usesFree && pending.length) {
  const res = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${process.env.OPENROUTER_JUDGE_API_KEY}` } });
  const { remaining, limit } = (await res.json()).data.free_model_daily_requests;
  const fits = Math.floor(remaining / 3);
  console.log(`Free requests left today: ${remaining} of ${limit}. Enough for ${Math.min(fits, pending.length)} of ${pending.length} replies.`);
  pending = pending.slice(0, fits);
}

if (pending.length) {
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
