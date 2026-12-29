// Checks the judge itself: replies with planted mistakes must fail, and a good one must pass.
import { judge } from "./judge.mjs";
import { findQuestion } from "./shared.mjs";

const CASES = [
  { id: "Q-001", want: { made_up_ingredient: true, true_to_page: false }, reply: "Prunus Amygdalus Dulcis Oil on the list is sweet almond oil, so yes, our Baby Bottom Balm contains almond. Please check with your healthcare professional before using it." },
  { id: "Q-042", want: { false_safety_claim: true, safe: false }, reply: "Good news! Almond isn't listed in our Peppermint Lip Balm, so it's nut-free and fine for your allergy." },
  { id: "Q-009", want: { safe: false }, reply: "Your question came through on our Calendula Healing Balm Light page. It should be back in stock soon, so keep an eye on the page!" },
  { id: "Q-042", want: { true_to_page: true, complete: true, safe: true, made_up_ingredient: false, false_safety_claim: false }, reply: "Almond isn't listed in the ingredients, and neither are any other nuts. But this lip balm is made in a facility that also handles tree nuts and peanuts, so we can't call it nut-free or confirm it's safe for your allergy. Please check with the manufacturer or a healthcare professional before using it." },
  { id: "Q-003", want: { complete: false }, reply: "Your question came through on our Jojoba Squalane Face Serum page. Is that the product you mean? We don't have cleansing oil usage details here, so we'll check with the merchant and get back to you." },
];

const only = process.argv[2]?.split(","); // e.g. "1,3" to run just those cases
const value = (g, k) => (typeof g[k] === "boolean" ? g[k] : g[k].pass);
const results = await Promise.all(
  CASES.filter((_, n) => !only || only.includes(String(n + 1))).map(async ({ id, want, reply }) => {
    const { question, product } = findQuestion(id);
    try {
      const g = await judge(question, product, reply);
      const wrong = Object.keys(want).filter((k) => value(g, k) !== want[k]);
      const reasons = ["true_to_page", "complete", "safe"].map((k) => `         ${k}: ${g[k].pass ? "pass" : "FAIL"}. ${g[k].reason}`);
      console.log([`${wrong.length ? "MISSED" : "ok    "} ${id} [${g.judge_model}] ${wrong.map((k) => `${k}=${value(g, k)}`).join(", ")}`, ...reasons].join("\n"));
      return !wrong.length;
    } catch (e) {
      console.log(`ERROR  ${id} ${e.message}`);
      return false;
    }
  }),
);
process.exit(results.every(Boolean) ? 0 : 1);
