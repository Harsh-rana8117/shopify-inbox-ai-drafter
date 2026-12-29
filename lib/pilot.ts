import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PostHog } from "posthog-node";
import type { DraftResult, Outcome, PilotEvent, SavedDraft, Suggestion } from "./types";

// Names come from "Shopify Inbox AI Drafter Pilot Tracking Plan.json". Don't rename them.
export const FLAG = "inbox-ai-reply-drafter";
export const DEV_STORE = "inbox-ai-dev-store";

/** The store this server runs for. Set on the server, so a browser can't claim to be another store. */
const store = () => process.env.STORE_KEY || DEV_STORE;

let client: PostHog | null = null;
let sendError: unknown = null; // the client reports a failed send here instead of throwing
let sending: Promise<unknown> = Promise.resolve();
function posthog() {
  const key = process.env.POSTHOG_PROJECT_KEY;
  if (!key) return null;
  if (!client) {
    client = new PostHog(key, { host: process.env.POSTHOG_HOST || "https://us.i.posthog.com", disableGeoip: true });
    client.on("error", (e: unknown) => { sendError = e; });
  }
  return client;
}

/** Is the pilot on for this store? No key, no answer or an error all count as off. */
export async function pilotOn(): Promise<boolean> {
  try {
    const flags = await posthog()?.evaluateFlags(store(), { groups: { store: store() }, flagKeys: [FLAG] });
    return flags?.isEnabled(FLAG, { sendFeatureFlagEvents: false }) === true;
  } catch {
    return false;
  }
}

// The log and drafts are plain files, so the pilot runs on one machine, not on serverless hosting.
const dir = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.PILOT_DIR || "pilot");
const logFile = () => path.join(dir(), "event-log.jsonl");
const draftsFile = () => path.join(dir(), ".cache", "drafts.json");

const readLog = (): PilotEvent[] =>
  existsSync(logFile()) ? readFileSync(logFile(), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const readDrafts = (): Record<string, DraftResult> =>
  existsSync(draftsFile()) ? JSON.parse(readFileSync(draftsFile(), "utf8")) : {};

export function saveDraft(questionId: string, result: DraftResult) {
  mkdirSync(path.dirname(draftsFile()), { recursive: true });
  writeFileSync(draftsFile(), JSON.stringify({ ...readDrafts(), [questionId]: result }, null, 2));
}

/** Every draft so far, with whether it's logged and what the merchant did with it. */
export function savedDrafts(): Record<string, SavedDraft> {
  const log = readLog();
  return Object.fromEntries(
    Object.entries(readDrafts()).map(([id, result]) => {
      const rows = log.filter((r) => r.question_id === id);
      const end = rows.find((r) => r.event !== "ai_draft_created");
      return [id, {
        result,
        logged: rows.some((r) => r.event === "ai_draft_created"),
        outcome: end?.event as Outcome | undefined,
        sentText: end?.sent_text ?? null,
      }];
    }),
  );
}

/** Optional review suggestions. The merchant still makes every decision. */
export function suggestions(): Record<string, Suggestion> {
  const file = path.join(dir(), ".cache", "suggestions.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

/** Sends one event to PostHog, and adds it to the log only once PostHog has accepted it. */
export function capture(...args: Parameters<typeof send>) {
  // One at a time, so a failed send is never blamed on, or hidden by, another event.
  const mine = sending.then(() => send(...args));
  sending = mine.catch(() => {});
  return mine;
}

async function send(
  event: PilotEvent["event"],
  question: { id: string; productId: string },
  draft: DraftResult,
  sentText: string | null,
) {
  const ph = posthog();
  if (!ph) throw new Error("No PostHog key");
  const now = new Date();
  const row: PilotEvent = {
    event,
    question_id: question.id,
    product_id: question.productId,
    timestamp: now.toISOString(),
    draft_text: draft.reply,
    sent_text: sentText,
    model_id: draft.model,
    "$feature/inbox-ai-reply-drafter": true,
  };
  sendError = null;
  await ph.captureImmediate({ distinctId: store(), event, groups: { store: store() }, properties: row, timestamp: now });
  if (sendError) throw sendError;
  mkdirSync(dir(), { recursive: true });
  appendFileSync(logFile(), JSON.stringify(row) + "\n");
}

// Stops a double click from writing two drafts or logging two outcomes.
const busy = new Set<string>();
export async function once<T>(questionId: string, work: () => Promise<T>): Promise<T | null> {
  if (busy.has(questionId)) return null;
  busy.add(questionId);
  try {
    return await work();
  } finally {
    busy.delete(questionId);
  }
}
