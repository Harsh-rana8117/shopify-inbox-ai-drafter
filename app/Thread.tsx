"use client";

import { useEffect, useRef, useState } from "react";
import type { DraftResult, Outcome, Status, Suggestion } from "@/lib/types";
import type { Item } from "./Drafter";
import { Icon } from "./icons";

export type Turn =
  | { kind: "request"; text: string }
  | { kind: "draft"; result: DraftResult; text: string; outcome?: Outcome };
export type Chat = { turns: Turn[]; pending?: boolean; error?: string; lastRequest?: string; saving?: boolean; saveError?: string };

const STATUS: Record<Status, string> = {
  answered: "Answered by the page",
  partly_answered: "Partly answered",
  needs_merchant: "Needs the merchant",
};
export const OUTCOME: Record<Outcome, string> = {
  ai_draft_sent_unchanged: "Sent unchanged",
  ai_draft_sent_edited: "Sent with edits",
  ai_draft_discarded: "Discarded",
};
// The pilot's tracking plan allows one draft per question, so asking for another version is off.
const REVISIONS = false;
const SUGGESTIONS = ["Make it shorter", "Warmer tone", "Use simpler words"];

type Props = {
  item: Item;
  chat: Chat;
  live: boolean;
  pilotOn: boolean;
  suggestion?: Suggestion;
  onSend: (instruction?: string) => void;
  onRetry: () => void;
  onStop: () => void;
  onEdit: (text: string) => void;
  onDecide: (action: "send" | "discard") => void;
  onNext?: () => void;
  onRestore: (turn: number) => void;
  onBack: () => void;
  onShowProduct: () => void;
};

export default function Thread({ item, chat, live, pilotOn, suggestion, onSend, onRetry, onStop, onEdit, onDecide, onNext, onRestore, onBack, onShowProduct }: Props) {
  const { question, product, warnings } = item;
  const [message, setMessage] = useState("");
  const latest = useRef<HTMLDivElement>(null);
  const lastDraft = chat.turns.findLastIndex((t) => t.kind === "draft");
  const hasDraft = lastDraft >= 0;
  const active = chat.turns.length > 0 || chat.pending || !!chat.error;

  // Follow the conversation as new messages arrive.
  useEffect(() => {
    if (!active) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    latest.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [active, chat.turns.length, chat.pending, chat.error]);

  function submit() {
    const text = message.trim();
    if (chat.pending || (hasDraft && !text)) return;
    onSend(text || undefined);
    setMessage("");
  }

  return (
    <main className="thread">
      <header className="thread-head">
        <button type="button" className="icon-button back" onClick={onBack} aria-label="Back to conversations">
          <Icon name="back" />
        </button>
        <div>
          <h1>{question.id}</h1>
          <p className="muted">Asked on the {product.title} page</p>
        </div>
        <button type="button" className="button show-product" onClick={onShowProduct}>
          <Icon name="tag" /> Product
        </button>
      </header>

      <div className="messages">
        <div className="column">
          <div className="message shopper">
            <p className="who">Shopper, {formatDate(question.receivedAt)}</p>
            <p className="bubble">{question.text}</p>
          </div>

          {warnings.length > 0 && (
            <div className="notice">
              <Icon name="alert" />
              <div>
                <h2>Before you reply</h2>
                <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            </div>
          )}

          {chat.turns.map((turn, n) => {
            const last = n === chat.turns.length - 1 && !chat.pending && !chat.error;
            return (
              <div key={n} ref={last ? latest : undefined} className={`message ${turn.kind}`}>
                {turn.kind === "request" ? (
                  <p className="bubble">{turn.text}</p>
                ) : n === lastDraft ? (
                  <DraftCard turn={turn} busy={!!chat.pending || !!chat.saving} error={chat.saveError} suggestion={suggestion} onEdit={onEdit} onDecide={onDecide} onNext={onNext} />
                ) : (
                  <div className="earlier">
                    <p>{turn.text}</p>
                    <button type="button" className="link" disabled={chat.pending} onClick={() => onRestore(n)}>Use this version</button>
                  </div>
                )}
              </div>
            );
          })}

          {chat.pending && <div ref={latest}><Typing title={product.title} revising={hasDraft} /></div>}

          {chat.error && (
            <div ref={latest} className="notice critical" role="alert">
              <Icon name="alert" />
              <div>
                <p>{chat.error}</p>
                <button type="button" className="button" onClick={onRetry}>Try again</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!pilotOn && <p className="off muted">The reply drafter is off for this store.</p>}
      {pilotOn && (REVISIONS || !hasDraft) && <form className="composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="column">
          {hasDraft && (
            <div className="chips">
              {SUGGESTIONS.map((s) => (
                <button type="button" key={s} disabled={chat.pending} onClick={() => onSend(s)}>{s}</button>
              ))}
            </div>
          )}
          <div className="field">
            {live ? <p className="field-note muted">The draft uses only this product page.</p> : <textarea
              rows={1}
              maxLength={300}
              value={message}
              aria-label={hasDraft ? "Ask for a change" : "Instruction for the draft, optional"}
              placeholder={hasDraft ? "Ask for a change, like “mention the size”" : "Add an instruction (optional)"}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />}
            {chat.pending ? (
              <button type="button" className="button" onClick={onStop}>Stop</button>
            ) : hasDraft ? (
              <button type="submit" className="send" disabled={!message.trim()} aria-label="Send request"><Icon name="send" /></button>
            ) : (
              <button type="submit" className="button primary">Draft reply</button>
            )}
          </div>
        </div>
      </form>}
    </main>
  );
}

function DraftCard({ turn, busy, error, suggestion, onEdit, onDecide, onNext }: {
  turn: Extract<Turn, { kind: "draft" }>;
  busy: boolean;
  error?: string;
  suggestion?: Suggestion;
  onEdit: (text: string) => void;
  onDecide: (action: "send" | "discard") => void;
  onNext?: () => void;
}) {
  const { result, text, outcome } = turn;
  return (
    <section className={`draft-card ${busy ? "busy" : ""}`} aria-label="Draft reply">
      <div className="draft-head">
        <h2>Draft reply</h2>
        <span className={`badge ${result.status}`}>{STATUS[result.status]}</span>
      </div>
      <textarea
        className="draft-text"
        aria-label="Edit the draft reply"
        value={text}
        readOnly={busy || !!outcome}
        rows={Math.ceil(text.length / 70) + 1}
        onChange={(e) => onEdit(e.target.value)}
      />
      {result.warnings.length > 0 && (
        <ul className="draft-warnings">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}
      {result.toConfirm.length > 0 && (
        <details open>
          <summary>To confirm <span>{result.toConfirm.length}</span></summary>
          <ul>{result.toConfirm.map((c, n) => <li key={n}>{c}</li>)}</ul>
        </details>
      )}
      {result.factsUsed.length > 0 && (
        <details>
          <summary>Facts used <span>{result.factsUsed.length}</span></summary>
          <ul>{result.factsUsed.map((f, n) => <li key={n}><b>{f.field}:</b> {f.quote}</li>)}</ul>
        </details>
      )}
      {suggestion && !outcome && (
        <div className="suggestion">
          <h3>Claude suggests: {suggestion.edited ? "send with edits" : "send unchanged"}</h3>
          {suggestion.edited && (
            <>
              <p>{suggestion.reason}</p>
              <blockquote>{suggestion.text}</blockquote>
              <button type="button" className="button" disabled={busy || text === suggestion.text} onClick={() => onEdit(suggestion.text)}>
                {text === suggestion.text ? "Wording copied" : "Use this wording"}
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="draft-warnings" role="alert">{error}</p>}
      <div className="draft-foot">
        {outcome ? (
          <>
            <span className={`badge ${outcome}`} role="status">{OUTCOME[outcome]}</span>
            {onNext && <button type="button" className="button primary" onClick={onNext}>Next draft</button>}
          </>
        ) : (
          <>
            <p className="muted">Click the text to edit it.</p>
            <button type="button" className="button" disabled={busy}
              onClick={() => window.confirm("Discard this draft? You can't undo this.") && onDecide("discard")}>
              Discard
            </button>
            <button type="button" className="button primary" disabled={busy || !text.trim()} onClick={() => onDecide("send")}>
              {text === result.reply ? "Send unchanged" : "Send with edits"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function Typing({ title, revising }: { title: string; revising: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="typing" role="status">
      <span className="dots" aria-hidden="true"><i /><i /><i /></span>
      {slow ? "Still working. Free models can take up to a minute." : revising ? "Revising the draft" : `Checking the ${title} page and drafting`}
    </div>
  );
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
