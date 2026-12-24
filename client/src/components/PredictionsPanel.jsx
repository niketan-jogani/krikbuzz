import React, { useState } from "react";
import { Check, Lock } from "lucide-react";

const BUCKETS = [
  { id: "0-5", label: "0–5", desc: "Low" },
  { id: "6-10", label: "6–10", desc: "Mid" },
  { id: "11+", label: "11+", desc: "High" },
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
        `Locked "${selectedBucket}" for Inn ${openPrediction.innings}, Over ${openPrediction.over}.`
      );
    } catch (err) {
      setError(err.message || "Could not submit prediction");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-[#1f1f1f]">
      {/* Predictor */}
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#a3a3a3]">
            Next Over Runs
          </h3>
          <span className="font-mono text-[10px] text-[#525252]">10 EXACT · 3 CLOSE</span>
        </div>

        {!openPrediction ? (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-[#1f1f1f] bg-[#0e0e0e] px-3 py-2.5 text-xs text-[#737373]">
            <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Final over in progress. Next round opens shortly.</span>
          </div>
        ) : existingForOpen ? (
          <div className="mt-3 rounded-md border border-[#333333] bg-[#161616] px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                Locked for Inn {openPrediction.innings}, Over {openPrediction.over}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#737373]">
              Pick: <strong className="font-mono text-[#e5e5e5]">{existingForOpen.bucket} runs</strong>. Scored automatically at over end.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-[#a3a3a3]">
              Innings <strong className="text-white">{openPrediction.innings}</strong>, Over{" "}
              <strong className="text-white">{openPrediction.over}</strong>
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
                    className={`rounded-md border px-2 py-2.5 text-center transition ${
                      active
                        ? "border-white bg-white text-[#0a0a0a]"
                        : "border-[#262626] bg-[#0e0e0e] text-[#d4d4d4] hover:border-[#404040]"
                    }`}
                  >
                    <span className="block font-mono text-sm font-semibold">{b.label}</span>
                    <span
                      className={`mt-0.5 block text-[10px] ${
                        active ? "text-[#525252]" : "text-[#525252]"
                      }`}
                    >
                      {b.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-[#dc2626]/40 bg-[#1a0e0e] px-2.5 py-2 text-xs text-[#fca5a5]">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="rounded-md border border-[#333333] bg-[#161616] px-2.5 py-2 text-xs text-[#e5e5e5]">
                {success}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy}
              className="w-full rounded-md bg-white px-4 py-2 text-xs font-semibold text-[#0a0a0a] transition hover:bg-[#e5e5e5] disabled:opacity-40"
            >
              {user
                ? busy
                  ? "Locking…"
                  : `Lock prediction (${selectedBucket})`
                : "Sign in to predict"}
            </button>
          </div>
        )}

        {lastResolvedOver && (
          <p className="mt-3 font-mono text-[10px] text-[#737373] tabular-nums">
            Last scored · {lastResolvedOver.innings}.{lastResolvedOver.over}:{" "}
            <span className="text-[#e5e5e5]">
              {lastResolvedOver.actualRuns} runs ({lastResolvedOver.actualBucket})
            </span>
          </p>
        )}
      </div>

      {/* Leaderboard */}
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#a3a3a3]">
            Leaderboard
          </h3>
          <span className="font-mono text-[10px] text-[#525252]">PTS</span>
        </div>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#525252]">
            No scored predictions yet.
          </p>
        ) : (
          <ol className="divide-y divide-[#1a1a1a]">
            {leaderboard.map((row) => (
              <li
                key={row.userId}
                className={`flex items-center justify-between py-2.5 text-xs ${
                  user?.id === row.userId ? "text-white" : "text-[#d4d4d4]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 shrink-0 font-mono text-[11px] text-[#525252] tabular-nums">
                    {String(row.rank).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {row.name}
                      {user?.id === row.userId && (
                        <span className="ml-1.5 font-mono text-[9px] uppercase text-[#737373]">
                          you
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[10px] text-[#525252] tabular-nums">
                      {row.exactHits} exact · {row.closeHits} close · {row.predictions} picks
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-white tabular-nums">
                  {row.points}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* My History */}
      {user && myPredictions.length > 0 && (
        <div className="p-4">
          <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[#525252]">
            Your Picks
          </p>
          <ul className="slim-scroll max-h-36 divide-y divide-[#1a1a1a] overflow-y-auto">
            {myPredictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between py-1.5 font-mono text-[11px]"
              >
                <span className="text-[#737373]">
                  R{p.round} {p.innings}.{p.over} → <span className="text-[#e5e5e5]">{p.bucket}</span>
                </span>
                {p.resolvedAt ? (
                  <span className={p.pointsAwarded > 0 ? "font-semibold text-white" : "text-[#525252]"}>
                    +{p.pointsAwarded} ({p.actualRuns}r)
                  </span>
                ) : (
                  <span className="text-[#525252]">open</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
