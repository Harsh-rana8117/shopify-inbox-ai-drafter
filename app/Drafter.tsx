"use client";

import { useRef, useState } from "react";
import type { Outcome, Product, Question, SavedDraft, Suggestion } from "@/lib/types";
import { Icon } from "./icons";
import ProductPanel from "./ProductPanel";
import Thread, { formatDate, OUTCOME, type Chat } from "./Thread";

export type Item = { question: Question; product: Product; warnings: string[]; flagged: string[]; safety: boolean };

const EMPTY: Chat = { turns: [] };
const FILTERS = { all: "All", safety: "Allergy & safety", review: "To review" };
type Filter = keyof typeof FILTERS;

const fromSaved = (saved: Record<string, SavedDraft>): Record<string, Chat> =>
  Object.fromEntries(
    Object.entries(saved)
      .filter(([, d]) => d.logged)
      .map(([id, d]) => [id, { turns: [{ kind: "draft", result: d.result, text: d.sentText ?? d.result.reply, outcome: d.outcome }] }]),
  );

export default function Drafter({ items, live, pilotOn, saved, suggestions }: {
  items: Item[];
  live: boolean; // the public demo, where nothing is sent or logged
  pilotOn: boolean;
  saved: Record<string, SavedDraft>;
  suggestions: Record<string, Suggestion>;
}) {
  const [selectedId, setSelectedId] = useState(items[0].question.id);
  const [chats, setChats] = useState(() => fromSaved(saved));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [threadOpen, setThreadOpen] = useState(false); // small screens
  const [productOpen, setProductOpen] = useState(false); // small and medium screens
  const requests = useRef<Record<string, AbortController>>({});

  const item = items.find((i) => i.question.id === selectedId)!;
  const chat = chats[selectedId] ?? EMPTY;
  const patch = (id: string, change: (c: Chat) => Chat) => setChats((all) => ({ ...all, [id]: change(all[id] ?? EMPTY) }));
  const lastDraft = (c?: Chat) => c?.turns.findLast((t) => t.kind === "draft");

  const toReview = (i: Item) => {
    const draft = lastDraft(chats[i.question.id]);
    return !!draft && !draft.outcome;
  };
  const at = items.indexOf(item);
  const next = [...items.slice(at + 1), ...items.slice(0, at)].find(toReview);

  const term = search.trim().toLowerCase();
  const visible = items.filter((i) => {
    if (filter === "safety" && !i.safety) return false;
    if (filter === "review" && !toReview(i)) return false;
    return `${i.question.id} ${i.question.text} ${i.product.title}`.toLowerCase().includes(term);
  });

  async function send(instruction?: string, retry = false) {
    const id = selectedId;
    const currentReply = lastDraft(chat)?.text;
    const controller = new AbortController();
    requests.current[id] = controller;
    patch(id, (c) => ({
      turns: instruction && !retry ? [...c.turns, { kind: "request", text: instruction }] : c.turns,
      pending: true,
      lastRequest: instruction,
    }));
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: id, instruction, currentReply }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      patch(id, (c) => ({ turns: [...c.turns, { kind: "draft", result: data, text: data.reply }] }));
    } catch (e) {
      const error = controller.signal.aborted
        ? "Stopped. No new draft was made."
        : message(e);
      patch(id, (c) => ({ ...c, pending: false, error }));
    }
  }

  const changeDraft = (id: string, change: { text?: string; outcome?: Outcome }) =>
    patch(id, (c) => {
      const at = c.turns.findLastIndex((t) => t.kind === "draft");
      return { ...c, turns: c.turns.map((t, n) => (n === at && t.kind === "draft" ? { ...t, ...change } : t)) };
    });

  /** Logs the merchant's decision. The server works out whether the text was edited. */
  async function decide(action: "send" | "discard") {
    const id = selectedId;
    if (live) {
      const draft = lastDraft(chat)!;
      const sent = draft.text === draft.result.reply ? "ai_draft_sent_unchanged" : "ai_draft_sent_edited";
      return changeDraft(id, { outcome: action === "discard" ? "ai_draft_discarded" : sent });
    }
    patch(id, (c) => ({ ...c, saving: true, saveError: undefined }));
    try {
      const res = await fetch("/api/outcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: id, action, text: lastDraft(chat)!.text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      changeDraft(id, { outcome: data.outcome });
      patch(id, (c) => ({ ...c, saving: false }));
    } catch (e) {
      patch(id, (c) => ({ ...c, saving: false, saveError: message(e) }));
    }
  }

  function select(id: string) {
    setSelectedId(id);
    setThreadOpen(true);
    setProductOpen(false);
  }

  return (
    <div className={`app ${threadOpen ? "thread-open" : ""}`}>
      <header className="topbar">
        <strong>Shopper Reply Drafter</strong>
        <label className="search">
          <Icon name="search" />
          <input type="search" aria-label="Search conversations" placeholder="Search" value={search}
            onChange={(e) => { setSearch(e.target.value); setThreadOpen(false); }} />
        </label>
        {live && <span className="demo">Demo store. Nothing is sent to shoppers.</span>}
      </header>

      <nav className="list" aria-label="Conversations">
        <div className="filters">
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{FILTERS[f]}</button>
          ))}
        </div>
        <ul>
          {visible.map(({ question, product, safety }) => {
            const c = chats[question.id];
            const draft = lastDraft(c);
            return (
              <li key={question.id}>
                <button type="button" aria-current={question.id === selectedId} onClick={() => select(question.id)}>
                  <span className="row-top"><b>{product.title}</b><time dateTime={question.receivedAt}>{formatDate(question.receivedAt)}</time></span>
                  <span className="snippet">{question.text}</span>
                  <span className="row-tags">
                    <span className="muted">{question.id}</span>
                    {safety && <span className="badge safety">Allergy or safety</span>}
                    {c?.pending ? <span className="badge working">Drafting</span> : draft && (
                      draft.outcome ? <span className={`badge ${draft.outcome}`}>{OUTCOME[draft.outcome]}</span> : <span className="badge">To review</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!visible.length && (
          <p className="none">{term ? `No conversations match “${search}”.` : "No drafts are waiting for review."}</p>
        )}
      </nav>

      <Thread
        key={selectedId}
        item={item}
        chat={chat}
        live={live}
        pilotOn={pilotOn}
        suggestion={suggestions[selectedId]}
        onSend={(instruction) => send(instruction)}
        onRetry={() => send(chat.lastRequest, true)}
        onStop={() => requests.current[selectedId]?.abort()}
        onEdit={(text) => changeDraft(selectedId, { text })}
        onDecide={decide}
        onNext={next && (() => select(next.question.id))}
        onRestore={(n) => patch(selectedId, (c) => {
          const turn = c.turns[n];
          return turn.kind === "draft" ? { ...c, turns: [...c.turns, turn] } : c;
        })}
        onBack={() => setThreadOpen(false)}
        onShowProduct={() => setProductOpen(true)}
      />

      {productOpen && <button type="button" className="scrim" aria-label="Close product page" onClick={() => setProductOpen(false)} />}
      <ProductPanel product={item.product} flagged={item.flagged} open={productOpen} onClose={() => setProductOpen(false)} />
    </div>
  );
}

function message(e: unknown) {
  return e instanceof Error && !(e instanceof TypeError) && e.message
    ? e.message
    : "Couldn't reach the app's server. Check that it's running, then try again.";
}
