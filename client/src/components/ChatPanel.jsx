import React, { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, ShieldAlert, ShieldCheck, Timer } from "lucide-react";

export function ChatPanel({ messages, user, onOpenAuth, onSendMessage }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorType, setErrorType] = useState(""); // "422" | "429" | "generic"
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
    <div className="flex h-[460px] flex-col rounded-2xl border border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-white">Fan Chat</h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          AI Moderated · 5/10s
        </span>
      </div>

      {/* Messages */}
      <div
        className="slim-scroll flex-1 space-y-2 overflow-y-auto p-3"
        aria-live="polite"
        aria-label="Live fan chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
            <MessageSquare className="mb-2 h-7 w-7 text-slate-600" aria-hidden="true" />
            <p className="font-medium text-slate-300">Stadium chat is quiet</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Start the banter! Cricket slang is welcome — abuse is blocked by AI.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  mine
                    ? "ml-6 border-emerald-500/30 bg-emerald-500/10"
                    : "mr-4 border-slate-800/80 bg-slate-900/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    {m.userName}
                    {m.userRole === "admin" && (
                      <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[8px] font-bold uppercase text-amber-300">
                        ADMIN
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words leading-relaxed text-slate-300">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Inline Moderation / Rate Limit Alerts */}
      {error && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            errorType === "422"
              ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
              : "border-amber-500/40 bg-amber-500/15 text-amber-200"
          }`}
        >
          {errorType === "429" ? (
            <Timer className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <div>
            <p className="font-bold">
              {errorType === "422"
                ? "Blocked by AI Moderation (HTTP 422)"
                : errorType === "429"
                  ? "Slow down! Rate limit hit (HTTP 429)"
                  : "Message failed"}
            </p>
            <p className="text-[11px] opacity-90">{error}</p>
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="border-t border-slate-800 p-2.5">
        {user ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Say something about the match…"
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || cooldown > 0 || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              {cooldown > 0 ? (
                <span className="font-mono text-xs font-bold">{cooldown}</span>
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            Sign in to join fan chat
          </button>
        )}
      </form>
    </div>
  );
}
