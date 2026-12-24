import React, { useState } from "react";
import { Check, Lock } from "lucide-react";

const BUCKETS = [
  { id: "0-5", label: "0–5 runs" },
  { id: "6-10", label: "6–10 runs" },
  { id: "11+", label: "11+ runs" },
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
      setSuccess(`Saved for over ${openPrediction.over}.`);
    } catch (err) {
      setError(err.message || "Could not save prediction.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-[#eeede8]">
      <div className="p-5">
        <h3 className="text-sm font-semibold text-[#141413]">Predict the next over</h3>
        <p className="mt-1 text-xs text-[#7c7b74]">
          10 pts for the exact range, 3 pts for the neighboring range.
        </p>

        {!openPrediction ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#f7f6f2] px-3.5 py-3 text-xs text-[#666560]">
            <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Final over underway. The next match opens shortly.</span>
          </div>
        ) : existingForOpen ? (
          <div className="mt-4 rounded-xl bg-[#f4f3ee] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#141413]">
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                Locked for innings {openPrediction.innings}, over {openPrediction.over}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#666560]">
              Your pick is <strong>{existingForOpen.bucket} runs</strong>. Points appear when the over ends.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-xs font-medium text-[#3d3c39]">
              Innings {openPrediction.innings}, Over {openPrediction.over}
            </p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Runs range">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBucket(b.id)}
                    className={`rounded-xl border px-2 py-2.5 text-center text-xs font-medium transition ${
                      active
                        ? "border-[#141413] bg-[#141413] text-white"
                        : "border-[#e3e1da] bg-white text-[#3d3c39] hover:border-[#b5b4ad]"
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#b91c1c]">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="text-xs text-[#3d3c39]">
                {success}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy}
              className="w-full rounded-full bg-[#141413] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#2b2a27] disabled:opacity-40"
            >
              {user
                ? busy
                  ? "Saving…"
                  : `Confirm ${selectedBucket} runs`
                : "Sign in to predict"}
            </button>
          </div>
        )}

        {lastResolvedOver && (
          <p className="mt-3 text-xs text-[#8a8982] tabular-nums">
            Last over ({lastResolvedOver.innings}.{lastResolvedOver.over}):{" "}
            {lastResolvedOver.actualRuns} runs ({lastResolvedOver.actualBucket})
          </p>
        )}
      </div>

      {/* Leaderboard */}
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#141413]">Leaderboard</h3>
          <span className="text-xs text-[#8a8982]">Points</span>
        </div>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#8a8982]">
            Scores appear once an over completes.
          </p>
        ) : (
          <ol className="divide-y divide-[#f1f0eb]">
            {leaderboard.map((row) => (
              <li
                key={row.userId}
                className="flex items-center justify-between py-2.5 text-[13px]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 shrink-0 text-xs text-[#8a8982] tabular-nums">
                    {row.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#141413]">
                      {row.name}
                      {user?.id === row.userId && (
                        <span className="ml-1.5 text-xs font-normal text-[#8a8982]">(you)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#8a8982] tabular-nums">
                      {row.exactHits} exact · {row.closeHits} close
                    </p>
                  </div>
                </div>
                <span className="font-semibold text-[#141413] tabular-nums">{row.points}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {user && myPredictions.length > 0 && (
        <div className="p-5">
          <h4 className="mb-2 text-xs font-medium text-[#7c7b74]">Your picks</h4>
          <ul className="slim-scroll max-h-36 divide-y divide-[#f1f0eb] overflow-y-auto">
            {myPredictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between py-1.5 text-xs tabular-nums"
              >
                <span className="text-[#575652]">
                  Inn {p.innings}, Ov {p.over} · <strong className="text-[#141413]">{p.bucket}</strong>
                </span>
                {p.resolvedAt ? (
                  <span className={p.pointsAwarded > 0 ? "font-medium text-[#141413]" : "text-[#8a8982]"}>
                    +{p.pointsAwarded} pts
                  </span>
                ) : (
                  <span className="text-[#8a8982]">Pending</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
