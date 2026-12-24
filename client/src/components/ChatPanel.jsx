import React, { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

export function ChatPanel({ messages, user, onOpenAuth, onSendMessage }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    try {
      await onSendMessage(trimmed);
      setText("");
    } catch (err) {
      if (err.status === 422) {
        setError(err.message || "Your message wasn't posted because it violates community guidelines.");
      } else if (err.status === 429) {
        setError("You're sending messages too quickly. Please wait a few seconds.");
        setCooldown(5);
      } else {
        setError(err.message || "Couldn't send message.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[480px] flex-col">
      <div
        className="slim-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        aria-live="polite"
        aria-label="Fan chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-[#141413]">Start the conversation</p>
            <p className="mt-1 max-w-[210px] text-xs text-[#8a8982]">
              Share your thoughts on the match. Messages are moderated automatically.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="text-[13px]">
              <div className="flex items-baseline gap-2">
                <span className="font-medium text-[#141413]">{m.userName}</span>
                {m.userRole === "admin" && (
                  <span className="text-[11px] text-[#7c7b74]">Host</span>
                )}
                <span className="text-[11px] text-[#a1a099] tabular-nums">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-0.5 break-words leading-relaxed text-[#4f4e49]">{m.text}</p>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {error && (
        <p
          role="alert"
          className="mx-4 mb-2 rounded-xl bg-[#fef2f2] px-3.5 py-2 text-xs text-[#991b1b]"
        >
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="border-t border-[#eeede8] p-3.5">
        {user ? (
          <div className="flex items-center gap-2 rounded-full border border-[#dedcd5] bg-[#fafaf8] py-1 pl-4 pr-1 focus-within:border-[#141413] focus-within:bg-white">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Write a message…"
              aria-label="Chat message"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] text-[#141413] placeholder-[#8a8982] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || cooldown > 0 || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141413] text-white transition hover:bg-[#2b2a27] disabled:bg-[#d6d4cc]"
            >
              {cooldown > 0 ? (
                <span className="text-xs font-medium tabular-nums">{cooldown}</span>
              ) : (
                <ArrowUp className="h-4 w-4" strokeWidth={2} />
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-full border border-[#dedcd5] bg-white py-2.5 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
          >
            Sign in to join chat
          </button>
        )}
      </form>
    </div>
  );
}
