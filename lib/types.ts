export type Product = {
  id: string;
  title: string;
  type: string;
  price: string;
  size: string;
  description: string;
  ingredients: string;
  allergens: string;
  usage: string;
};

export type Question = { id: string; productId: string; receivedAt: string; text: string };

/** What the code works out from the page before any AI is involved. */
export type Analysis = {
  /** Plain statements given to the model as verified findings. */
  findings: string[];
  /** Things to show the merchant next to the draft. */
  warnings: string[];
  /** Topics the product page has no field for (shipping, restock, ...). */
  notOnPage: string[];
  /** Ingredients to highlight on the product label. */
  flagged: string[];
  /** Each group must be mentioned in the reply (any pattern in it counts). */
  mustMention: { label: string; pattern: string }[];
  productMismatch: boolean;
  safety: boolean;
  /** The page lists, warns about or makes a claim on something the shopper asked about. */
  settled: boolean;
  /** The page answers none of the question, so only the fixed "I'll check" reply is allowed. */
  pageSilent: boolean;
};

export type Status = "answered" | "partly_answered" | "needs_merchant";

export type DraftResult = {
  /** Which AI model wrote the reply. */
  model: string;
  status: Status;
  reply: string;
  factsUsed: { field: string; quote: string }[];
  toConfirm: string[];
  warnings: string[];
};

export type Outcome = "ai_draft_sent_unchanged" | "ai_draft_sent_edited" | "ai_draft_discarded";

/** One pilot event, exactly as the tracking plan spells it. */
export type PilotEvent = {
  event: "ai_draft_created" | Outcome;
  question_id: string;
  product_id: string;
  timestamp: string;
  draft_text: string;
  sent_text: string | null;
  model_id: string;
  "$feature/inbox-ai-reply-drafter": true;
};

/** Claude's suggested decision, shown to the merchant as a guide. It never logs anything. */
export type Suggestion = { edited: boolean; text: string; reason?: string };

export type SavedDraft = { result: DraftResult; logged: boolean; outcome?: Outcome; sentText: string | null };
