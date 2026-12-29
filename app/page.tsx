import { analyse } from "@/lib/analyse";
import { findQuestion, questions } from "@/lib/catalog";
import Drafter, { type Item } from "./Drafter";

export default function Page() {
  const items: Item[] = questions.flatMap((q) => {
    const found = findQuestion(q.id);
    if (!found) return [];
    const { warnings, flagged, safety } = analyse(q, found.product);
    return [{ question: q, product: found.product, warnings, flagged, safety }];
  });
  return <Drafter items={items} />;
}
