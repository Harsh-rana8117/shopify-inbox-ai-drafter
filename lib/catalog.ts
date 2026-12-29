import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import type { Product, Question } from "./types";

const PRODUCTS_CSV = "Shopify Dev Store Product Pages (catalog snapshot, 16 Nov 2026).csv";

/**
 * The deployed page is a public demo. It shows the 20 held-out questions and keeps nothing:
 * no files, no pilot events. `next dev` runs the pilot, with the 120 questions and the event log.
 */
export const LIVE = process.env.NODE_ENV === "production";

const QUESTIONS_CSV = LIVE
  ? "Shopify Inbox Held-out Questions (names removed).csv"
  : "Shopify Inbox Shopper Questions (19 Oct - 16 Nov 2026).csv";

function readCsv(file: string): Record<string, string>[] {
  const text = readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), file), "utf8");
  return parse(text, { columns: true, bom: true, skip_empty_lines: true, trim: true });
}

export const products: Product[] = readCsv(PRODUCTS_CSV).map((r) => ({
  id: r.product_id,
  title: r.title,
  type: r.product_type,
  price: r.price,
  size: r.size,
  description: r.description,
  ingredients: r.ingredient_list,
  allergens: r.allergen_statement,
  usage: r.usage_instructions,
}));

// Only these columns leave this file. expected_answer_note and
// answerable_from_page are dropped because many contradict the product pages.
// Shopper first names were removed from the CSV itself.
export const questions: Question[] = readCsv(QUESTIONS_CSV).map((r) => ({
  id: r.question_id,
  productId: r.product_id,
  receivedAt: r.chat_received_at,
  text: r.question_text,
}));

const productById = new Map(products.map((p) => [p.id, p]));
const questionById = new Map(questions.map((q) => [q.id, q]));

export function findQuestion(id: string) {
  const question = questionById.get(id);
  const product = question && productById.get(question.productId);
  return question && product ? { question, product } : null;
}
