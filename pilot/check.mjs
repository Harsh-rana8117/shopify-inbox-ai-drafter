// Checks pilot/event-log.jsonl against the tracking plan, then works out the unedited send rate.
import { existsSync, readFileSync } from "node:fs";
import { questions } from "../lib/catalog.ts";

const plan = JSON.parse(readFileSync("Shopify Inbox AI Drafter Pilot Tracking Plan.json", "utf8"));
const { properties, required } = plan.$defs.pilot_event;
const log = `${process.env.PILOT_DIR || "pilot"}/event-log.jsonl`;
const rows = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const productOf = new Map(questions.map((q) => [q.id, q.productId]));
const problems = [];

for (const [n, r] of rows.entries()) {
  const bad = (what) => problems.push(`Row ${n + 1} (${r.question_id} ${r.event}): ${what}`);
  if (Object.keys(r).sort().join() !== [...required].sort().join()) bad("property names don't match the plan");
  if (!properties.event.enum.includes(r.event)) bad("unknown event");
  if (!new RegExp(properties.timestamp.pattern).test(r.timestamp)) bad("timestamp format");
  if (productOf.get(r.question_id) !== r.product_id) bad("product_id doesn't match the question");
  if (!r.draft_text || !r.model_id || r["$feature/inbox-ai-reply-drafter"] !== true) bad("empty draft or model, or flag not true");
  const sent = r.event.startsWith("ai_draft_sent");
  if (sent ? !r.sent_text : r.sent_text !== null) bad("sent_text should be " + (sent ? "text" : "null"));
  if (sent && (r.sent_text === r.draft_text) !== (r.event === "ai_draft_sent_unchanged")) bad("sent text doesn't fit the event");
}
let waiting = 0;
for (const { id } of questions) {
  const mine = rows.filter((r) => r.question_id === id);
  const created = mine.filter((r) => r.event === "ai_draft_created");
  const ended = mine.length - created.length;
  if (created.length !== 1) problems.push(`${id}: ${created.length} drafts logged, should be 1`);
  else if (ended === 0) waiting++;
  else if (ended > 1) problems.push(`${id}: ${ended} outcomes logged, should be 1`);
  if (new Set(mine.map((r) => r.draft_text)).size > 1) problems.push(`${id}: draft_text changed between events`);
}

const count = (e) => rows.filter((r) => r.event === e).length;
for (const e of properties.event.enum) console.log(`${e}: ${count(e)}`);
const { start, end } = plan["x-pilot_window"];
const outside = rows.filter((r) => r.timestamp.slice(0, 10) < start || r.timestamp.slice(0, 10) > end).length;
console.log(`Outside the planned dates (${start} to ${end}): ${outside} of ${rows.length}`);
console.log(`Waiting for a decision: ${waiting}`);
for (const p of problems.slice(0, 15)) console.log(`PROBLEM ${p}`);
if (problems.length > 15) console.log(`...and ${problems.length - 15} more`);

if (problems.length || waiting) {
  console.log("INCOMPLETE: finish the log before reporting the send rate.");
  process.exitCode = 1;
} else {
  const rate = count("ai_draft_sent_unchanged") / count("ai_draft_created");
  console.log(`Unedited send rate: ${(rate * 100).toFixed(1)}% (needs at least 60%). Confirm it against the PostHog counts.`);
}
