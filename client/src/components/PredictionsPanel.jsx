import React, { useState } from "react";
import { CheckCircle2, Lock, Medal, Target, Trophy } from "lucide-react";

const BUCKETS = [
  { id: "0-5", label: "0–5", desc: "Tight over" },
  { id: "6-10", label: "6–10", desc: "Balanced" },
  { id: "11+", label: "11+", desc: "Big over!" },
];

export function PredictionsPanel({
  openPrediction,
  round,
  user,
  onOpenAuth,
  myPredictions,
  leaderboard,
  lastResolvedOver,
  onSubmitPrediction,
}) {
  const [selectedBucket, setSelectedBucket] = useState("6-10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const existingForOpen = openPrediction
    ? myPredictions.find(
        (p) =>
          p.round === round &&
          p.innings === openPrediction.innings &&
          p.over === openPrediction.over
      )
    : null;

  async function handleSubmit() {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!openPrediction) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await onSubmitPrediction({
        innings: openPrediction.innings,
        over: openPrediction.over,
        bucket: selectedBucket,
      });
      setSuccess(
        `Locked in "${selectedBucket}" for Innings ${openPrediction.innings}, Over ${openPrediction.over}!`
      );
    } catch (err) {
      setError(err.message || "Could not submit prediction");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h3 className="font-['Space_Grotesk'] text-sm font-bold text-white">
              Over Runs Predictor
            </h3>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
            10 exact · 3 close
          </span>
        </div>

        {!openPrediction ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-3 text-xs text-slate-400">
            <Lock className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <span>Final over in progress or match ended — next round opens shortly!</span>
          </div>
        ) : existingForOpen ? (
          <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Locked for Innings {openPrediction.innings}, Over {openPrediction.over}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Your pick:{" "}
              <strong className="font-mono text-white">{existingForOpen.bucket} runs</strong>.
              Scored automatically when the over ends.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-slate-400">
              Predict runs in{" "}
              <strong className="text-white">
                Innings {openPrediction.innings}, Over {openPrediction.over}
              </strong>{" "}
              before its first ball is bowled:
            </p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Runs bucket">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBucket(b.id)}
                    className={`rounded-xl border px-2 py-2.5 text-center transition focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      active
                        ? "border-emerald-400 bg-emerald-500/20 text-white shadow-sm shadow-emerald-500/20"
                        : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <span className="block font-mono text-sm font-bold">{b.label}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-400">{b.desc}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300">
                {success}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy}
              className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {user
                ? busy
                  ? "Locking prediction…"
                  : `Lock Prediction (${selectedBucket} runs)`
                : "Sign in to predict"}
            </button>
          </div>
        )}

        {lastResolvedOver && (
          <div className="mt-3 rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
            Last scored: Inn {lastResolvedOver.innings} Over {lastResolvedOver.over} had{" "}
            <strong className="font-mono">{lastResolvedOver.actualRuns} runs</strong> (bucket{" "}
            <strong className="font-mono">{lastResolvedOver.actualBucket}</strong>).
          </div>
        )}
      </div>

      {/* Live Leaderboard */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-white">
            Live Leaderboard
          </h3>
        </div>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No scored predictions yet. Lock an over prediction to claim #1!
          </p>
        ) : (
          <ol className="space-y-1.5">
            {leaderboard.map((row) => (
              <li
                key={row.userId}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                  user?.id === row.userId
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-slate-800/80 bg-slate-900/60"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      row.rank === 1
                        ? "bg-amber-400 text-slate-950"
                        : row.rank === 2
                          ? "bg-slate-300 text-slate-950"
                          : row.rank === 3
                            ? "bg-orange-600/80 text-white"
                            : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {row.rank <= 3 ? <Medal className="h-3.5 w-3.5" aria-hidden="true" /> : row.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{row.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {row.exactHits} exact · {row.closeHits} close · {row.predictions} picks
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  {row.points} <span className="text-[10px] font-normal text-slate-400">pts</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* My Recent Picks */}
      {user && myPredictions.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            My Predictions
          </h4>
          <ul className="max-h-40 space-y-1.5 overflow-y-auto slim-scroll">
            {myPredictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-mono text-slate-300">
                  R{p.round} · {p.innings}.{p.over} → <strong className="text-white">{p.bucket}</strong>
                </span>
                {p.resolvedAt ? (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono font-bold ${
                      p.pointsAwarded === 10
                        ? "bg-emerald-500/20 text-emerald-300"
                        : p.pointsAwarded === 3
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    +{p.pointsAwarded} ({p.actualRuns}r)
                  </span>
                ) : (
                  <span className="text-slate-500">Pending</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
