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
