"use client";

import { useRef, useState } from "react";
import type { Product, Question } from "@/lib/types";
import { Icon } from "./icons";
import ProductPanel from "./ProductPanel";
import Thread, { formatDate, type Chat } from "./Thread";

export type Item = { question: Question; product: Product; warnings: string[]; flagged: string[]; safety: boolean };

const EMPTY: Chat = { turns: [] };
const FILTERS = { all: "All", safety: "Allergy & safety", drafted: "Drafted" };
type Filter = keyof typeof FILTERS;

export default function Drafter({ items }: { items: Item[] }) {
  const [selectedId, setSelectedId] = useState(items[0].question.id);
  const [chats, setChats] = useState<Record<string, Chat>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [threadOpen, setThreadOpen] = useState(false); // small screens
  const [productOpen, setProductOpen] = useState(false); // small and medium screens
  const requests = useRef<Record<string, AbortController>>({});

  const item = items.find((i) => i.question.id === selectedId)!;
  const chat = chats[selectedId] ?? EMPTY;
  const patch = (id: string, change: (c: Chat) => Chat) => setChats((all) => ({ ...all, [id]: change(all[id] ?? EMPTY) }));
  const lastDraft = (c?: Chat) => c?.turns.findLast((t) => t.kind === "draft");

  const term = search.trim().toLowerCase();
  const visible = items.filter((i) => {
    if (filter === "safety" && !i.safety) return false;
    if (filter === "drafted" && !lastDraft(chats[i.question.id])) return false;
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
        : e instanceof Error && !(e instanceof TypeError) && e.message
          ? e.message
          : "Couldn't reach the app's server. Check that it's running, then try again.";
      patch(id, (c) => ({ ...c, pending: false, error }));
    }
  }

  const changeDraft = (change: { text?: string; copied?: boolean }) =>
    patch(selectedId, (c) => {
      const at = c.turns.findLastIndex((t) => t.kind === "draft");
      return { ...c, turns: c.turns.map((t, n) => (n === at && t.kind === "draft" ? { ...t, ...change } : t)) };
    });

  async function copy() {
    try {
      await navigator.clipboard.writeText(lastDraft(chat)!.text);
      changeDraft({ copied: true });
    } catch {
      patch(selectedId, (c) => ({ ...c, error: "Your browser blocked copying. Select the reply text and copy it instead." }));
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
                    {c?.pending ? <span className="badge working">Drafting</span> : draft && <span className="badge answered">{draft.copied ? "Copied" : "Drafted"}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!visible.length && (
          <p className="none">{term ? `No conversations match “${search}”.` : "No drafts yet. Open a conversation and draft a reply."}</p>
        )}
      </nav>

      <Thread
        key={selectedId}
        item={item}
        chat={chat}
        onSend={(instruction) => send(instruction)}
        onRetry={() => send(chat.lastRequest, true)}
        onStop={() => requests.current[selectedId]?.abort()}
        onEdit={(text) => changeDraft({ text, copied: false })}
        onCopy={copy}
        onRestore={(n) => patch(selectedId, (c) => {
          const turn = c.turns[n];
          return turn.kind === "draft" ? { ...c, turns: [...c.turns, { ...turn, copied: false }] } : c;
        })}
        onBack={() => setThreadOpen(false)}
        onShowProduct={() => setProductOpen(true)}
      />

      {productOpen && <button type="button" className="scrim" aria-label="Close product page" onClick={() => setProductOpen(false)} />}
      <ProductPanel product={item.product} flagged={item.flagged} open={productOpen} onClose={() => setProductOpen(false)} />
    </div>
  );
}
