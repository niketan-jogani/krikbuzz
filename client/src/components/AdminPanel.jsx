import React, { useState } from "react";

const OUTCOMES = [
  { id: "dot", label: "Dot" },
  { id: "1", label: "1 run" },
  { id: "2", label: "2 runs" },
  { id: "4", label: "Four" },
  { id: "6", label: "Six" },
  { id: "wicket", label: "Wicket" },
  { id: "wide", label: "Wide" },
  { id: "noball", label: "No-ball" },
];

export function AdminPanel({ paused, onSimulate }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function trigger(payload, label) {
    setBusy(true);
    setStatus("");
    try {
      await onSimulate(payload);
      setStatus(`Done — ${label}`);
    } catch (err) {
      setStatus(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eeede8] pb-4">
        <div>
          <h3 className="text-sm font-semibold text-[#141413]">Match controls</h3>
          <p className="mt-0.5 text-xs text-[#7c7b74]">
            Admin-only simulation controls for the live demo match.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              trigger({ action: paused ? "resume" : "pause" }, paused ? "resumed" : "paused")
            }
            className="rounded-full border border-[#dedcd5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#141413] disabled:opacity-40"
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", count: 6 }, "bowled 6 balls")}
            className="rounded-full border border-[#dedcd5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#141413] disabled:opacity-40"
          >
            Bowl 6 balls
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "reset_round" }, "started new round")}
            className="rounded-full border border-[#dedcd5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#575652] transition hover:border-[#141413] hover:text-[#141413] disabled:opacity-40"
          >
            New round
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OUTCOMES.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", outcome: o.id }, o.label.toLowerCase())}
            className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition disabled:opacity-40 ${
              o.id === "wicket"
                ? "border-[#fecaca] bg-[#fef2f2] text-[#991b1b] hover:border-[#b91c1c]"
                : o.id === "6"
                  ? "border-[#141413] bg-[#141413] text-white hover:bg-[#2b2a27]"
                  : "border-[#e6e4dd] bg-[#fafaf8] text-[#141413] hover:border-[#b5b4ad] hover:bg-white"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {status && (
        <p role="status" className="mt-3 text-xs text-[#666560]">
          {status}
        </p>
      )}
    </div>
  );
}
