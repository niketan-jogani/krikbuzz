import React, { useState } from "react";
import { FastForward, Pause, Play, RotateCcw, Shield } from "lucide-react";

const OUTCOMES = [
  { id: "dot", label: "Dot (0)", cls: "border-slate-700 bg-slate-800/80 text-slate-200" },
  { id: "1", label: "1 Run", cls: "border-sky-500/30 bg-sky-500/15 text-sky-200" },
  { id: "2", label: "2 Runs", cls: "border-sky-500/30 bg-sky-500/15 text-sky-200" },
  { id: "4", label: "FOUR (4)", cls: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200" },
  { id: "6", label: "SIX (6)", cls: "border-amber-500/40 bg-amber-500/20 text-amber-200" },
  { id: "wicket", label: "WICKET", cls: "border-rose-500/40 bg-rose-500/20 text-rose-200" },
  { id: "wide", label: "Wide (WD)", cls: "border-violet-500/40 bg-violet-500/15 text-violet-200" },
  { id: "noball", label: "No-Ball", cls: "border-violet-500/40 bg-violet-500/15 text-violet-200" },
];

export function AdminPanel({ paused, onSimulate }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function trigger(payload, label) {
    setBusy(true);
    setStatus("");
    try {
      await onSimulate(payload);
      setStatus(`Executed: ${label}`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass-card rounded-2xl border-amber-500/25 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-white">
            Admin Match Simulator Controls
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              trigger({ action: paused ? "resume" : "pause" }, paused ? "Resume simulator" : "Pause simulator")
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 disabled:opacity-50"
          >
            {paused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
            {paused ? "Resume Auto" : "Pause Auto"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", count: 6 }, "Bowl 6 balls")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <FastForward className="h-3.5 w-3.5" />
            Bowl 6
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "reset_round" }, "New round")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Round
          </button>
        </div>
      </div>

      <p className="mt-2 text-xs text-slate-400">
        Force a specific delivery over <code className="font-mono text-slate-300">POST /api/matches/demo/simulate</code> (server enforces admin role):
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OUTCOMES.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: "next_ball", outcome: o.id }, o.label)}
            className={`rounded-xl border px-3 py-2 text-xs font-bold transition hover:brightness-110 disabled:opacity-50 ${o.cls}`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {status && (
        <p role="status" className="mt-2.5 font-mono text-[11px] text-emerald-300">
          {status}
        </p>
      )}
    </div>
  );
}
