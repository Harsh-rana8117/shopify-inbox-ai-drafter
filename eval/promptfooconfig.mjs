import { questions } from "./shared.mjs";

const ids = process.env.EVAL_IDS?.split(",");

export default {
  description: "Shopper Reply Drafter: are the replies send-ready?",
  prompts: ["{{question_text}}"],
  providers: ["file://drafter-provider.mjs"],
  defaultTest: { assert: [{ type: "javascript", value: "file://judge.mjs" }] },
  tests: questions
    .filter((q) => !ids || ids.includes(q.id))
    .map((q) => ({ description: q.id, vars: { question_id: q.id, question_text: q.text } })),
};
