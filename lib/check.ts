import type { Analysis, Product, Question } from "./types";

const HEDGE = /\b(can't|cannot|can not|unable|not|isn't|wouldn't|won't|don't|doesn't|couldn't|whether|if|before)\b/i;

const NO_ALLERGEN = /\bno (?:tree |other )?(?:nuts?|peanuts?|almonds?|coconut|lanolin|allergens?)\b(?![- ](?:free|warning|statement|information|info|details|cross|claim))/i;
const REASSURANCE = /\bwithout (?:any )?(?:worry|worries|concern)|\b(?:don't|no need to|nothing to) worry\b|\b(?:isn't|not|won't be) (?:an? )?(?:issue|problem|concern)\b|\bgood to go\b|\bfine (?:for you|to use)\b/i;
const PACKAGING = /\b(bottle|jar|tube|tin|tub|pump|dropper|pot)s?\b/gi;

/** Rule checks on the finished draft. Returns a list of problems. */
export function checkReply(reply: string, question: Question, product: Product, analysis: Analysis): string[] {
  const text = reply.replace(/[‘’]/g, "'");
  const page = Object.values(product).join(" ");
  const problems: string[] = [];

  for (const clause of text.split(/[.!?;]\s|\bso\b|\bbut\b/i)) {
    const claim = clause.match(
      /\b(?:tree[- ])?(nut|peanut|almond|coconut|allergen|paraben|cruelty|lanolin|fragrance)[- ]free\b|\bvegan\b|\bfree (?:from|of) [\w ]+|\b(?:is|it's|be|are|perfectly|completely|totally) safe\b|\bsafe (?:for|to)\b/i,
    );
    if (!claim || page.toLowerCase().includes(claim[0].toLowerCase())) continue;
    if (!HEDGE.test(clause.slice(0, claim.index))) problems.push(`Claims "${claim[0].trim()}", which the page doesn't say.`);
  }
  if (analysis.safety && /\b(doesn't|does not) contain (?!information|details)|\bcontains no\b/i.test(text)) {
    problems.push('Says an ingredient isn\'t in the product. Say it "isn\'t listed" instead.');
  }
  if (analysis.safety) {
    for (const sentence of text.split(/[.!?;]\s/)) {
      // "No nuts are listed" describes the page. "It has no nuts" is a promise.
      const none = sentence.match(NO_ALLERGEN);
      if (none && !/\b(listed|lists?|mentions?|mentioned)\b/i.test(sentence)) {
        problems.push(`Promises "${none[0]}". Say it "isn't listed" instead.`);
      }
      const calm = sentence.match(REASSURANCE);
      if (calm) problems.push(`Reassures the shopper ("${calm[0]}") on a safety question.`);
    }
  }
  if (/\bsoon\b|\bshortly\b|(is|are) (currently |back )?in stock/i.test(text)) {
    problems.push("Hints at stock or timing the page doesn't confirm.");
  }

  const known = `${page} ${question.text}`;
  for (const [amount, value] of text.matchAll(/\$\s?(\d+(?:\.\d{1,2})?)/g)) {
    const inPage = Number(value) === Number(product.price);
    if (!inPage && !new RegExp(`\\b${value.replace(".", "\\.")}\\b`).test(question.text)) {
      problems.push(`Mentions ${amount}, but the page price is $${product.price}.`);
    }
  }
  for (const [size, n, unit] of text.matchAll(/(\d+(?:\.\d+)?)\s?(ml|g)\b/gi)) {
    if (!new RegExp(`\\b${n.replace(".", "\\.")}\\s?${unit}\\b`, "i").test(known)) problems.push(`Mentions ${size}, which isn't on the page.`);
  }

  for (const [word, base] of text.matchAll(PACKAGING)) {
    if (!new RegExp(`\\b${base}`, "i").test(known)) problems.push(`Says "${word}", but the page doesn't describe the packaging.`);
  }

  for (const { label, pattern } of analysis.mustMention) {
    if (new RegExp(`(?:${pattern})[^.,;]{0,25}(?:isn't|aren't|not) listed`, "i").test(text)) problems.push(`Says ${label} isn't listed, but the page lists it.`);
    if (!new RegExp(pattern, "i").test(text)) problems.push(`Doesn't mention ${label}.`);
  }
  if (analysis.safety && !/manufacturer|merchant|doctor|dermatologist|healthcare|pediatrician|check with/i.test(text)) {
    problems.push("Safety question without a suggestion to check with the manufacturer or a professional.");
  }
  if (text.split(/[.!?]+(?:\s|$)/).filter((s) => /\w/.test(s)).length > 5) problems.push("Longer than it should be. Aim for 2 to 4 sentences.");
  return problems;
}
