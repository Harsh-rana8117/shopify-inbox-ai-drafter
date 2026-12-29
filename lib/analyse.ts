import type { Analysis, Product, Question } from "./types";

type Term = {
  label: string;
  /** How shoppers refer to it. */
  ask: RegExp;
  /** How the ingredient list names it, including Latin (INCI) names. */
  page: RegExp;
  /** Ingredients often made from it, where the page doesn't state the source. */
  maybe?: RegExp;
  /** Can be an undisclosed part of "Parfum (Fragrance)". */
  scentPart?: boolean;
};

const TERMS: Term[] = [
  { label: "almond", ask: /almond/i, page: /amygdalus dulcis|almond/i },
  { label: "macadamia", ask: /macadamia/i, page: /macadamia/i },
  { label: "coconut", ask: /co+c?on+ut/i, page: /cocos nucifera|coconut/i, maybe: /coco-glucoside|cocoyl|caprylic\/capric/i },
  { label: "shea butter", ask: /\bshea\b|butyrospermum/i, page: /butyrospermum|\bshea\b/i },
  { label: "peanut", ask: /peanut/i, page: /arachis|peanut/i },
  { label: "lanolin", ask: /lanolin|\bwool\b/i, page: /lanolin/i },
  { label: "beeswax", ask: /beeswax|\bbees?\b/i, page: /cera alba|beeswax/i },
  { label: "honey", ask: /\bhoney\b|\bbees?\b/i, page: /\bmel\b|honey/i },
  { label: "propolis", ask: /propolis|\bbees?\b/i, page: /propolis/i },
  { label: "oat", ask: /\boats?\b|gluten/i, page: /avena sativa|\boat\b/i },
  { label: "vitamin E", ask: /\bvit(amin)?\.? ?e\b|tocopherol/i, page: /tocopherol/i },
  { label: "vitamin C", ask: /\bvit(amin)?\.? ?c\b|ascorb/i, page: /ascorb/i },
  { label: "retinol", ask: /retino/i, page: /retin(ol|al|yl)/i },
  { label: "niacinamide", ask: /niacinamide/i, page: /niacinamide/i },
  { label: "aloe", ask: /\baloe\b/i, page: /\baloe\b/i },
  { label: "argan", ask: /\bargan/i, page: /argan/i },
  { label: "glycerin", ask: /glycerin/i, page: /glycerin/i },
  { label: "lavender", ask: /lavender oil|lavender for/i, page: /lavandula|lavender/i },
  { label: "paraben", ask: /paraben/i, page: /paraben/i },
  { label: "linalool", ask: /linalool/i, page: /linalool/i, scentPart: true },
  { label: "limonene", ask: /limonene/i, page: /limonene/i, scentPart: true },
  { label: "fragrance", ask: /fragrance[- ]free|perfume|sensitive to fragrance/i, page: /parfum|fragrance/i },
  {
    label: "essential oil",
    ask: /essential oils?/i,
    page: /(lavender|peppermint|orange\) peel|lemon\) peel|ginger\) root|tea tree\) leaf)\)? oil|rosa damascena flower oil/i,
    scentPart: true,
  },
];

/** Parts of a question the page may still answer when an ingredient or topic isn't on it. */
const OTHER_ASK = /\bhow (big|often|many (pumps|drops|times))\b|\bhow much (is|are|does|do|for|it)\b|\bprice|\bcost|\bcheaper\b|\bsize\b|patch test|\b(ok|okay|can i|should i|do i)\b[^.?!]*\b(use|put|apply)\b/i;

const NUT_QUESTION = /\bnuts?\b|almond|walnut|cashew|pecan|pistachio|hazelnut|macadamia/i;
/** Worth naming to anyone asking about nuts. */
const NUT_RELATED = ["almond", "macadamia", "peanut", "shea butter", "coconut"];

const NUTS = ["almond", "macadamia", "peanut"];

const TOPICS: { label: string; ask: RegExp }[] = [
  { label: "shipping", ask: /\bship(s|ping|ped)?\b|deliver/i },
  { label: "stock or restock dates", ask: /in stock|restock|sold out/i },
  { label: "returns or refunds", ask: /refund|\breturn\b|send (it|the jar) back/i },
  { label: "pregnancy safety", ask: /pregnan|nursing|breastfeed/i },
  { label: "cruelty-free, vegan or other certification", ask: /cruelty|certified|tested on animals|\bvegan\b/i },
  { label: "discounts or bundles", ask: /discount|if i buy two/i },
  { label: "refill options", ask: /refill/i },
  { label: "how long one pack lasts", ask: /how long does .* last/i },
];

const SAFETY =
  /allerg|\bnuts?\b|nut[- ]free|pregnan|eczema|\breact(s|ion|ions)?\b|hives|irritat|sensitive|dermatologist|doctor|\bbaby\b|infant|\bsafe\b|break(s)? me out|headache/i;

// Product words shoppers use, most specific first, and what the linked
// product's title or type must contain for the word to fit.
const KINDS: [RegExp, RegExp][] = [
  [/\blip balm\b/i, /lip balm/i],
  [/\bbody butter\b/i, /body butter/i],
  [/\bscrub\b/i, /scrub/i],
  [/\bscalp oil\b/i, /scalp/i],
  [/\beye cream\b/i, /eye/i],
  [/\bhand (cream|balm)\b/i, /hand/i],
  [/\bnight (cream|balm)\b/i, /night|sleep/i],
  [/\bcleansing (oil|balm)\b/i, /cleansing (oil|balm)/i],
  [/\b(bar )?soap\b/i, /\bbar\b/i],
  [/\bcleanser\b/i, /cleans/i],
  [/\b(body|massage) oil\b/i, /body oil|massage oil/i],
  [/\bface oil\b/i, /face oil/i],
  [/\bserum\b/i, /serum/i],
  [/\b(sunscreen|spf)\b/i, /sunscreen/i],
  [/\btoner\b/i, /toner/i],
  [/\bmask\b/i, /mask/i],
  [/\bgel\b/i, /\bgel\b/i],
  [/\b(cream|lotion|moisturi[sz]er)\b/i, /cream|moisturi/i],
  [/\bbalm\b/i, /balm/i],
];
const VARIANT = /\b(rose|lavender|peppermint|vanilla|berry|calendula|arnica|oat|citrus|charcoal)\s+(lip balm|balm|scrub|serum|cleanser|cream|mask|toner)\b/i;

function shopperProductWords(text: string, product: Product): string | null {
  const name = `${product.title} ${product.type}`;
  const variant = text.match(VARIANT);
  if (variant && !new RegExp(`\\b${variant[1]}\\b`, "i").test(product.title)) return variant[0];

  // Take the first product word, skipping ones the shopper already owns.
  const mentioned = text.replace(/\bmy (\w+ )?(moisturi[sz]er|serum|cream|cleanser|toner)\b/gi, "");
  let first: { at: number; word: string; fits: boolean } | null = null;
  for (const [ask, fits] of KINDS) {
    const m = mentioned.match(ask);
    if (m && (!first || m.index! < first.at)) {
      first = { at: m.index!, word: m[0], fits: fits.test(name) };
    }
  }
  return first && !first.fits ? first.word : null;
}

/** The page's own "free from" wording for an ingredient, if it has any. */
function freeClaim(label: string, product: Product): string | null {
  const words = label === "fragrance" ? "(?:fragrance|perfume)" : label;
  const claim = new RegExp(`\\b${words}s?[- ]free\\b|\\bfree (?:from|of) ${words}s?\\b|\\bno (?:added )?${words}s?\\b${label === "fragrance" ? "|\\bunscented\\b" : ""}`, "i");
  return `${product.allergens} ${product.description}`.match(claim)?.[0] ?? null;
}

export function analyse(question: Question, product: Product): Analysis {
  const text = question.text;
  const ingredients = product.ingredients.split(/,\s*/);
  const matching = (re: RegExp) => ingredients.filter((i) => re.test(i));
  const hasParfum = /parfum/i.test(product.ingredients);

  const findings: string[] = [];
  const warnings: string[] = [];
  const flagged = new Set<string>();
  const mustMention: Analysis["mustMention"] = [];
  let settled = false; // the page says something about what was asked
  let gap = false; // something asked isn't on the page
  const seen = new Set<string>();

  const reportListed = (term: Term, hits: string[], answers = true) => {
    if (seen.has(term.label)) return;
    seen.add(term.label);
    if (answers) settled = true;
    hits.forEach((h) => flagged.add(h));
    findings.push(`LISTED: ${term.label} is in the ingredient list as "${hits.join('", "')}".`);
    mustMention.push({ label: term.label, pattern: term.ask.source + "|" + term.page.source });
  };

  const safety = SAFETY.test(text);
  const asksNuts = NUT_QUESTION.test(text.replace(/co+c?on+uts?/gi, ""));

  for (const term of TERMS) {
    if (!term.ask.test(text)) continue;
    const hits = matching(term.page);
    if (hits.length) {
      reportListed(term, hits);
      continue;
    }
    const claim = freeClaim(term.label, product);
    if (claim) {
      settled = true;
      findings.push(`PAGE CLAIM: the page says "${claim}". You can repeat that wording.`);
      continue;
    }
    gap = true;
    findings.push(
      `NOT LISTED: ${term.label} does not appear in the ingredient list. Say it "isn't listed"; do not promise the product is free from it.`,
    );
    const maybe = term.maybe ? matching(term.maybe) : [];
    if (maybe.length) {
      maybe.forEach((m) => flagged.add(m));
      findings.push(`SOURCE UNKNOWN: ${maybe.join(", ")} can be made from ${term.label}, and the page doesn't state the source.`);
      warnings.push(`${maybe.join(", ")} can be made from ${term.label}. Confirm the source.`);
    }
    if (term.scentPart && hasParfum) {
      findings.push(`UNKNOWN: the page lists Parfum (Fragrance) without its components, so ${term.label} can't be ruled out.`);
      warnings.push(`Parfum is listed without its components, so ${term.label} can't be ruled out.`);
    }
  }

  if (asksNuts) {
    for (const term of TERMS.filter((t) => NUT_RELATED.includes(t.label))) {
      const hits = matching(term.page);
      // Shea and coconut are worth naming, but they don't answer "is it nut-free?".
      if (hits.length) reportListed(term, hits, NUTS.includes(term.label));
    }
  }
  const nutStatement = /\b(tree )?nuts?\b|peanut/i.test(product.allergens);
  if (asksNuts && !nutStatement) {
    gap = true;
    findings.push("UNKNOWN: the page says nothing about nut cross-contact or shared facilities. Say so.");
    warnings.push("This page says nothing about nut cross-contact or shared facilities.");
  }
  if (asksNuts && nutStatement) {
    settled = true;
    findings.push(`ALLERGEN STATEMENT covers nuts: "${product.allergens}" The reply must mention this.`);
    if (/facility/i.test(product.allergens)) mustMention.push({ label: "the shared nut facility", pattern: "facility|made (in|where)" });
  }
  const animal = /\bvegan\b/i.test(text) ? matching(/cera alba|\bmel\b|lanolin|propolis/i) : [];
  if (animal.length) {
    settled = true;
    animal.forEach((a) => flagged.add(a));
    findings.push(`ANIMAL-DERIVED: ${animal.join(", ")}, so this product isn't vegan.`);
  }

  if (safety && !product.allergens) {
    findings.push("UNKNOWN: the allergen statement is blank. Blank means not listed, never allergen-free.");
    warnings.push("The allergen statement on this page is blank.");
  }

  const notOnPage = TOPICS.filter((t) => t.ask.test(animal.length ? text.replace(/vegan/gi, "") : text)).map((t) => t.label);
  if (notOnPage.length) gap = true;
  if (notOnPage.length) findings.push(`NOT ON PAGE: ${notOnPage.join("; ")}. Offer to check with the merchant.`);

  const askedSizes = [...text.matchAll(/(\d+(?:\.\d+)?)\s?(ml|g)\b/gi)].map((m) => `${m[1]} ${m[2].toLowerCase()}`);
  const wrongSizes = [...new Set(askedSizes)].filter((s) => !product.size.includes(s));
  if (wrongSizes.length) {
    findings.push(`SIZE: the shopper mentions ${wrongSizes.join(", ")}, but this page only lists ${product.size}.`);
    warnings.push(`The shopper mentions ${wrongSizes.join(", ")}. This page lists ${product.size}.`);
  }

  const words = shopperProductWords(text, product);
  if (words) {
    findings.push(
      `PRODUCT MISMATCH: the shopper says "${words}", but the question is linked to "${product.title}". Name "${product.title}" and ask them to confirm it's the one they mean.`,
    );
    warnings.unshift(`The shopper says “${words}”, but this question is linked to ${product.title}.`);
    mustMention.push({ label: `the product name, ${product.title}`, pattern: product.title.replace(/[^\w ]/g, ".") });
  }
  const pageSilent = gap && !settled && !OTHER_ASK.test(text);
  if (pageSilent) findings.push('PAGE SILENT: the page answers none of this question. Set status "needs_merchant" and use the fixed sentence.');
  if (safety) warnings.push("Allergy or safety question. Read the draft closely before sending.");

  return { findings, warnings, notOnPage, flagged: [...flagged], mustMention, productMismatch: !!words, safety, settled, pageSilent };
}
