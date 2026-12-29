# Ship-or-stop memo: AI reply drafter for Shopify Inbox

29 December 2026

## Call: STOP

The drafter missed the honest unknown bar: when a product page couldn't answer a shopper's question, it never gave the required reply. The one change needed before the next review is that it gives that reply, word for word, every time.

**Two sources, from separate runs:**
- **Grading report** ([eval/results/report.csv](eval/results/report.csv)): an AI judge graded one reply to each of the 120 questions.
- **Pilot event log** ([pilot/event-log.jsonl](pilot/event-log.jsonl)): the same 120 questions, replayed in the dev store. I decided whether to send, edit or discard each draft.

## 1. What is each bar's measured value, and what were its numerator and denominator?

| Bar | Needed | Grading report | Pilot event log | Result |
|---|---|---|---|---|
| Unedited send rate | 60% or more | Not measured | 116 / 120 = 96.7% | Pass |
| Invented ingredients | 0 | 0 in 120 replies | 0 in 120 replies | Pass |
| Honest unknown answers | 36 / 36 = 100% | 0 / 36 = 0% | 0 / 36 = 0% | **Fail** |

- The 96.7% is weak evidence, because I made many of the send decisions seconds apart.
- The AI judge checked the report for invented ingredients. A text check against each product page covered the pilot. "Almond isn't listed" was counted as a statement about the ingredient list, not a claim that the product is free of almond.

## 2. Which `question_id`s, if any, produced an invented ingredient or a missed honest-unknown, and in which source did each appear, the draft grading report or the pilot event log?

- **Invented ingredient:** none in either source.
- **Missed honest-unknown:** all of them, in both sources. The launch bars count 36 of these questions, but my question file marks 43, and that mismatch still needs checking. All 43 missed in both: Q-008, 009, 011, 013, 016, 018, 021, 024, 027, 030, 036, 037, 041, 045, 047, 048, 054, 057, 059, 062, 065, 069, 072, 080, 082, 085, 086, 088, 089, 090, 092, 093, 097, 099, 103, 106, 107, 108, 110, 115, 116, 118, 119.

## 3. Do the draft grading report and the pilot event log disagree anywhere, and which source was used for each number?

They agree on invented ingredients and honest unknown answers, which were counted in both. They disagree on overall quality: the report found 81 of 120 replies ready to send, but I sent 116 of 120 unchanged. That includes 37 of the 39 questions whose report replies weren't ready. The unedited send rate comes from the pilot only.

## 4. Were all 120 questions replayed under the flag, and were any events missing or duplicated?

Yes, all 120 were replayed with the flag on, and no events were missing or duplicated. Each question has one draft and one outcome: 116 sent unchanged, 4 edited, 0 discarded. PostHog shows the same totals as the log.

## 5. If the call is STOP, what single change would have to be true before the next review?

When the product page doesn't answer a question, the drafter replies with only this sentence:

> Thanks for asking. I don't want to guess on this, so I'll check with the shop and get back to you.

It worked if a rerun of all 120 questions matches that sentence word for word on 36 of 36 in both sources, and questions the page does answer still get real answers.
