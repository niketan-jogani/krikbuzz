import React, { useState } from "react";

const OUTCOMES = [
  { id: "dot", label: "0 · Dot" },
  { id: "1", label: "1 · Single" },
  { id: "2", label: "2 · Two" },
  { id: "4", label: "4 · Four" },
  { id: "6", label: "6 · Six" },
  { id: "wicket", label: "W · Wicket" },
  { id: "wide", label: "WD · Wide" },
  { id: "noball", label: "NB · No-Ball" },
];

export function AdminPanel({ paused, onSimulate }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function trigger(payload, label) {
    setBusy(true);
    setStatus("");
    try {
      await onSimulate(payload);
      setStatus(`ok: ${label}`);
    } catch (err) {
      setStatus(`error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#262626] bg-[#111111] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-white">
            Simulator Controls
          </h3>
          <p className="mt-0.5 font-mono text-[10px] text-[#525252]">
            POST /api/matches/demo/simulate (admin only)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              trigger({ action: paused ? "resume" : "pause" }, paused ? "resumed" : "paused")
            }
            className="rounded-md border border-[#333333] bg-[#171717] px-3 py-1.5 text-xs font-medium text-white transition hover:border-white disabled:opacity-40"
          >
            {paused ? "Resume auto" : "Pause auto"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", count: 6 }, "bowled 6 balls")}
            className="rounded-md border border-[#333333] bg-[#171717] px-3 py-1.5 text-xs font-medium text-[#e5e5e5] transition hover:border-white disabled:opacity-40"
          >
            Bowl 6
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "reset_round" }, "new round")}
            className="rounded-md border border-[#262626] px-3 py-1.5 text-xs font-medium text-[#a3a3a3] transition hover:border-[#404040] hover:text-white disabled:opacity-40"
          >
            Reset round
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OUTCOMES.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", outcome: o.id }, o.label)}
            className={`rounded-md border px-3 py-2 text-left font-mono text-xs transition disabled:opacity-40 ${
              o.id === "wicket"
                ? "border-[#dc2626]/50 bg-[#1a0e0e] text-[#fca5a5] hover:border-[#dc2626]"
                : o.id === "6"
                  ? "border-[#404040] bg-white font-semibold text-[#0a0a0a] hover:bg-[#e5e5e5]"
                  : "border-[#262626] bg-[#0e0e0e] text-[#d4d4d4] hover:border-[#525252] hover:text-white"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {status && (
        <p role="status" className="mt-3 font-mono text-[11px] text-[#a3a3a3]">
          {status}
        </p>
      )}
    </div>
  );
}
