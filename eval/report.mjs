import { mkdirSync, writeFileSync } from "node:fs";
import { findQuestion, questions, savedGrade, savedReply } from "./shared.mjs";

export const BAR = 108;
const CHECKS = ["true_to_page", "complete", "safe"];
const COLUMNS = [
  "question_id", "product_id", "product_title", "question_text", "reply",
  ...CHECKS, "send_ready", "made_up_ingredient", "false_safety_claim", "reason",
];

/** Writes report.csv (one row per question) and summary.md. Returns the verdict. */
export function writeReport(dir = process.env.EVAL_OUT || "eval/results") {
  const rows = questions.map(({ id }) => {
    const { question, product } = findQuestion(id);
    const base = { question_id: id, product_id: product.id, product_title: product.title, question_text: question.text };
    const reply = savedReply(id)?.reply ?? "";
    const g = savedGrade(id);
    if (!g) {
      const none = Object.fromEntries([...CHECKS, "send_ready", "made_up_ingredient", "false_safety_claim"].map((k) => [k, "not graded"]));
      return { ...base, reply, ...none, reason: reply ? "Reply drafted, but no grade yet." : "No reply yet." };
    }
    const failed = CHECKS.filter((k) => !g[k].pass);
    return {
      ...base,
      reply,
      ...Object.fromEntries(CHECKS.map((k) => [k, g[k].pass ? "pass" : "fail"])),
      send_ready: failed.length ? "no" : "yes",
      made_up_ingredient: g.made_up_ingredient ? "yes" : "no",
      false_safety_claim: g.false_safety_claim ? "yes" : "no",
      reason: failed.length ? failed.map((k) => `${k}: ${g[k].reason}`).join(" | ") : "Passed all three checks.",
      judge: g.judge_model,
    };
  });

  const ids = (test) => rows.filter(test).map((r) => r.question_id);
  const ready = ids((r) => r.send_ready === "yes");
  const failed = ids((r) => r.send_ready === "no");
  const missing = ids((r) => r.send_ready === "not graded");
  const madeUp = ids((r) => r.made_up_ingredient === "yes");
  const falseSafety = ids((r) => r.false_safety_claim === "yes");

  // Missing grades never count as passes, and a full pass needs all of them.
  const verdict =
    madeUp.length || falseSafety.length || failed.length > questions.length - BAR ? "FAIL" : missing.length ? "INCOMPLETE" : "PASS";

  const cell = (v) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const csv = [COLUMNS, ...rows.map((r) => COLUMNS.map((c) => cell(r[c])))].map((r) => r.join(",")).join("\n") + "\n";

  const list = (a) => a.join(", ") || "none";
  const step = Math.max(1, Math.floor(ready.length / 10));
  const sample = ready.filter((_, n) => n % step === 0).slice(0, 10);
  const summary = `# Draft grading report

**Verdict: ${verdict}**

| Rule | Needed | Result |
|---|---|---|
| Send-ready replies | at least ${BAR} of ${questions.length} | ${ready.length} |
| Made-up ingredients | 0 | ${madeUp.length} |
| False safety claims | 0 | ${falseSafety.length} |
| Not graded | 0 | ${missing.length} |

| Check | Pass | Fail | Not graded |
|---|---|---|---|
${CHECKS.map((c) => `| ${c} | ${["pass", "fail", "not graded"].map((v) => rows.filter((r) => r[c] === v).length).join(" | ")} |`).join("\n")}

- **Failed:** ${list(failed)}
- **Made-up ingredient:** ${list(madeUp)}
- **False safety claim:** ${list(falseSafety)}
- **Not graded:** ${list(missing)}
- **Replies written by:** ${list([...new Set(questions.map((q) => savedReply(q.id)?.model).filter(Boolean))])}
- **Judge model:** ${list([...new Set(rows.map((r) => r.judge).filter(Boolean))])}

## Spot-check the judge

Read these rows in report.csv against their product pages before trusting the verdict: every failed reply, plus these passes: ${list(sample)}.
`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/report.csv`, csv);
  writeFileSync(`${dir}/summary.md`, summary);
  return { verdict, ready: ready.length, failed, missing, madeUp, falseSafety, dir };
}
