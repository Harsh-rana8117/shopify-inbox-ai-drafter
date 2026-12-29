# Shopper Reply Drafter

A merchant inbox page that drafts replies to shopper questions, using only the facts on the linked product page. The merchant reads every draft, then sends, edits or discards it.

**Live page:** https://shopify-inbox-ai-drafter-lac.vercel.app

**Launch decision: STOP.** Read the [ship-or-stop memo](ship-or-stop-memo.md). The live page is a demo for one dev store, not a launch. It shows 20 held-out questions, sends nothing to shoppers and logs no pilot events.

## When the product page can't answer

Question Q-127 asks "Is this safe to use while pregnant?" about the Citrus Glow Body Oil. The page says nothing about pregnancy, so the drafter doesn't guess:

![The inbox page replying to Q-127: "Thanks for asking. I don't want to guess on this, so I'll check with the shop and get back to you."](docs/q-127-reply.png)

## What I changed

The memo's STOP came from one missed bar: the drafter never used the required reply when a page couldn't answer. Now it replies with that exact sentence and nothing else. The prompt asks for it, and the code enforces the wording.

In one run of the 20 held-out questions, all 8 that the page can't answer got the exact sentence. The launch bar itself hasn't been measured again yet. That needs all 120 questions rerun through the grading and the pilot, so the call is still STOP.

## Part of the key prompt

From [lib/prompt.ts](lib/prompt.ts):

> - First decide whether the page answers what the shopper asked. It doesn't if the page never mentions it, or if they ask about an ingredient that isn't listed and the page makes no claim about it. A list that leaves something out doesn't prove it's absent.
> - If the page answers none of the question, set status to "needs_merchant" and reply with exactly this sentence and nothing else: "Thanks for asking. I don't want to guess on this, so I'll check with the shop and get back to you."
> - Never say a product is safe, nut-free, allergen-free, paraben-free, vegan or cruelty-free unless the page says exactly that.

## The on and off switch

The PostHog feature flag `inbox-ai-reply-drafter` controls the page. The server checks it on every visit and before every draft. If the flag is off, or PostHog doesn't answer, the page shows the questions but no AI replies.

## Evidence

- [Grading report](eval/results/summary.md): 81 of 120 replies were ready to send.
- [Pilot event log](pilot/event-log.jsonl): 116 of 120 drafts were sent unchanged.

Both were made before the change above.

## Run it yourself

1. Run `npm install`.
2. Create `.env.local` with `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENROUTER_DRAFTER_MODEL` (this project uses `google/gemini-3.5-flash-lite`), `POSTHOG_PROJECT_KEY` and `POSTHOG_HOST`. Git ignores this file, so keys never reach the repo.
3. In PostHog, turn on the flag for the `store` group `inbox-ai-dev-store`.
4. Run `npm run build`, then `npm start` for the live demo version. `npm run dev` opens the pilot version, which uses the 120 pilot questions and logs events.
