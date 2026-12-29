import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { findQuestion, questions } from "../lib/catalog.ts";

export { findQuestion, questions };

// One judge for every reply, so grades are comparable. It must not be one of
// the drafter's own models (see app/api/draft/route.ts).
export const JUDGE_MODEL = process.env.JUDGE_MODEL || "recursive/flint-v1.1:free";

const DIR = process.env.EVAL_CACHE || "eval/.cache";
mkdirSync(DIR, { recursive: true });

export function load(name) {
  const file = `${DIR}/${name}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

export function save(name, key, value) {
  const all = load(name);
  all[key] = value;
  writeFileSync(`${DIR}/${name}.json`, JSON.stringify(all, null, 2));
}

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
const source = (files) => files.map((f) => readFileSync(f, "utf8")).join("\n");

/** Changes when the drafter changes, so old replies aren't graded as new ones. */
export const DRAFTER_VERSION = hash(
  source(["app/api/draft/route.ts", "lib/analyse.ts", "lib/check.ts", "lib/prompt.ts", "lib/catalog.ts"]) +
    (process.env.OPENROUTER_MODEL ?? ""),
);
export const JUDGE_VERSION = hash(source(["eval/judge.mjs"]) + (process.env.JUDGE_MODEL ?? ""));

export function savedReply(id) {
  const r = load("replies")[id];
  return r?.version === DRAFTER_VERSION ? r : null;
}
export function savedGrade(id) {
  const reply = savedReply(id);
  const g = load("grades")[id];
  return reply && g?.version === JUDGE_VERSION && g.reply === reply.reply ? g : null;
}
