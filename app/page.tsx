import { connection } from "next/server";
import { analyse } from "@/lib/analyse";
import { findQuestion, LIVE, questions } from "@/lib/catalog";
import { pilotOn, savedDrafts, suggestions } from "@/lib/pilot";
import Drafter, { type Item } from "./Drafter";

export default async function Page() {
  await connection(); // check the flag on every visit, not once at build time
  const on = await pilotOn();
  const items: Item[] = questions.flatMap((q) => {
    const found = findQuestion(q.id);
    if (!found) return [];
    const { warnings, flagged, safety } = analyse(q, found.product);
    return [{ question: q, product: found.product, warnings, flagged, safety }];
  });
  const pilot = on && !LIVE;
  return <Drafter items={items} live={LIVE} pilotOn={on} saved={pilot ? savedDrafts() : {}} suggestions={pilot ? suggestions() : {}} />;
}
