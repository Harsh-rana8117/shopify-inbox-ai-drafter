// Runs all 120 shopper questions through the app, one draft each. Safe to rerun: it only does what's missing.
import { existsSync, readFileSync } from "node:fs";
import { questions } from "../lib/catalog.ts";

const APP = process.env.APP_URL || "http://localhost:3000";
const GAP = Number(process.env.DRAFT_GAP_MS ?? 6000); // Gemini's free tier limits requests per minute
const log = `${process.env.PILOT_DIR || "pilot"}/event-log.jsonl`;
const rows = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const done = new Set(rows.filter((r) => r.event === "ai_draft_created").map((r) => r.question_id));
const todo = questions.filter((q) => !done.has(q.id));

console.log(`${done.size} already drafted, ${todo.length} to go.`);
let failed = 0;
let inARow = 0;
const draft = (id) =>
  fetch(`${APP}/api/draft`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questionId: id }),
  }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: e.message }) }));

for (const { id } of todo) {
  const wait = new Promise((r) => setTimeout(r, GAP));
  let res = await draft(id);
  // A slow answer from PostHog also counts as "off", so ask again before believing it.
  for (let tries = 0; res.status === 403 && tries < 3; tries++) {
    await new Promise((r) => setTimeout(r, 15_000));
    res = await draft(id);
  }
  if (res.ok) {
    inARow = 0;
    console.log(`${id} drafted`);
  } else {
    failed++;
    inARow++;
    console.log(`${id} failed: ${(await res.json()).error}`);
    if (res.status === 403 || res.status === 0 || inARow === 5) break; // off, not running, or out of requests
  }
  await wait;
}
if (failed) {
  console.log("Not finished. Run it again to do the rest.");
  process.exitCode = 1;
}
