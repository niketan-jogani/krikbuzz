import React, { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

export function ChatPanel({ messages, user, onOpenAuth, onSendMessage }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorType, setErrorType] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || busy || cooldown > 0) return;

    setBusy(true);
    setError("");
    setErrorType("");
    try {
      await onSendMessage(trimmed);
      setText("");
    } catch (err) {
      setError(err.message || "Could not send message");
      if (err.status === 422) {
        setErrorType("422");
      } else if (err.status === 429) {
        setErrorType("429");
        setCooldown(5);
      } else {
        setErrorType("generic");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[460px] flex-col">
      <div className="flex items-center justify-between border-b border-[#1f1f1f] px-4 py-2.5">
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#a3a3a3]">
          Fan Chat
        </span>
        <span className="font-mono text-[10px] text-[#525252]">MOD · 5/10s</span>
      </div>

      <div
        className="slim-scroll flex-1 divide-y divide-[#171717] overflow-y-auto px-4"
        aria-live="polite"
        aria-label="Live fan chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-xs font-medium text-[#a3a3a3]">No messages yet</p>
            <p className="mt-1 text-[11px] text-[#525252]">
              Cricket banter allowed. Abuse blocked (422).
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="py-2.5 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-white">
                  {m.userName}
                  {m.userRole === "admin" && (
                    <span className="rounded border border-[#333333] px-1 py-0.5 font-mono text-[8px] uppercase text-[#a3a3a3]">
                      admin
                    </span>
                  )}
                </span>
                <span className="font-mono text-[10px] text-[#525252] tabular-nums">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 break-words leading-relaxed text-[#a3a3a3]">{m.text}</p>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {error && (
        <div
          role="alert"
          className={`mx-4 mb-2 rounded-md border px-3 py-2 text-xs ${
            errorType === "422"
              ? "border-[#dc2626]/40 bg-[#1a0e0e] text-[#fca5a5]"
              : "border-[#333333] bg-[#161616] text-[#d4d4d4]"
          }`}
        >
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider">
            {errorType === "422"
              ? "HTTP 422 · Blocked by moderation"
              : errorType === "429"
                ? "HTTP 429 · Rate limit"
                : "Error"}
          </p>
          <p className="mt-0.5 text-[11px] opacity-90">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-[#1f1f1f] p-3">
        {user ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Write a message…"
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-2 text-xs text-white placeholder-[#525252] focus:border-[#737373] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || cooldown > 0 || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-[#0a0a0a] transition hover:bg-[#e5e5e5] disabled:opacity-30"
            >
              {cooldown > 0 ? (
                <span className="font-mono text-[11px] font-semibold">{cooldown}</span>
              ) : (
                <ArrowUp className="h-4 w-4" strokeWidth={2} />
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-md border border-[#333333] py-2 text-xs font-medium text-[#e5e5e5] transition hover:border-white hover:text-white"
          >
            Sign in to chat
          </button>
        )}
      </form>
    </div>
  );
}
