import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export function AuthModal({ open, onClose, onLogin, onSignup }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        await onLogin({ email, password });
      } else {
        await onSignup({ name, email, password });
      }
      setName("");
      setEmail("");
      setPassword("");
      onClose();
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-lg border border-[#262626] bg-[#111111] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-sm font-semibold tracking-tight text-white">
            {mode === "login" ? "Sign in" : "Create account"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded p-1 text-[#737373] transition hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 flex border-b border-[#1f1f1f]">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`-mb-px flex-1 border-b-2 pb-2 text-xs font-medium transition ${
              mode === "login" ? "border-white text-white" : "border-transparent text-[#737373]"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            className={`-mb-px flex-1 border-b-2 pb-2 text-xs font-medium transition ${
              mode === "signup" ? "border-white text-white" : "border-transparent text-[#737373]"
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-[11px] font-medium text-[#a3a3a3]">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-2 text-xs text-white placeholder-[#525252] focus:border-[#737373] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-[11px] font-medium text-[#a3a3a3]">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-2 text-xs text-white placeholder-[#525252] focus:border-[#737373] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-[11px] font-medium text-[#a3a3a3]">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === "signup" ? 6 : 1}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-2 text-xs text-white placeholder-[#525252] focus:border-[#737373] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-[#dc2626]/40 bg-[#1a0e0e] px-3 py-2 text-xs text-[#fca5a5]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-white py-2 text-xs font-semibold text-[#0a0a0a] transition hover:bg-[#e5e5e5] disabled:opacity-40"
          >
            {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <p className="mt-4 border-t border-[#1f1f1f] pt-3 font-mono text-[10px] leading-relaxed text-[#525252]">
          Public signups are assigned role=fan on the server. Admin controls require admin@krikbuzz.live.
        </p>
      </div>
    </div>
  );
}
