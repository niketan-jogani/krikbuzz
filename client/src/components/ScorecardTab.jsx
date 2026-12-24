import React, { useState } from "react";

export function ScorecardTab({ scorecard }) {
  const [selectedInnings, setSelectedInnings] = useState(scorecard?.activeInnings || 1);

  if (!scorecard) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
        Loading full scorecard…
      </div>
    );
  }

  const inn = selectedInnings === 2 ? scorecard.innings2 : scorecard.innings1;

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist" aria-label="Select innings scorecard">
        {[1, 2].map((num) => {
          const data = num === 1 ? scorecard.innings1 : scorecard.innings2;
          const active = selectedInnings === num;
          return (
            <button
              key={num}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedInnings(num)}
              className={`flex-1 rounded-xl border px-3 py-2 text-left transition ${
                active
                  ? "border-emerald-500/50 bg-emerald-500/15 text-white"
                  : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                Innings {num}
              </span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {data.battingTeam} {data.runs}/{data.wickets} ({data.overs})
              </span>
            </button>
          );
        })}
      </div>

      {/* Batting Table */}
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="border-b border-slate-800 px-4 py-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Batting · {inn.battingTeam}
          </h3>
        </div>
        {inn.battingCard.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            Innings hasn&apos;t started yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Batter</th>
                  <th className="px-2 py-2 text-right">R</th>
                  <th className="px-2 py-2 text-right">B</th>
                  <th className="px-2 py-2 text-right">4s</th>
                  <th className="px-2 py-2 text-right">6s</th>
                  <th className="px-4 py-2 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {inn.battingCard.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <p className={`font-semibold ${b.isOut ? "text-slate-300" : "text-white"}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-1 text-emerald-400">*</span>}
                      </p>
                      <p className="text-[10px] text-slate-500">{b.dismissal}</p>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-bold text-white tabular-nums">
                      {b.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-400 tabular-nums">
                      {b.balls}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-emerald-300 tabular-nums">
                      {b.fours}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-amber-300 tabular-nums">
                      {b.sixes}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                      {b.strikeRate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/40 px-4 py-2.5 text-xs text-slate-400">
          <span>
            Extras: <strong className="font-mono text-slate-200">{inn.extras.total}</strong>{" "}
            <span className="font-mono text-[11px]">
              (wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye})
            </span>
          </span>
          <span className="font-mono text-slate-200 tabular-nums">
            Total: <strong>{inn.runs}/{inn.wickets}</strong> ({inn.overs} ov, RR {inn.runRate})
          </span>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="border-b border-slate-800 px-4 py-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Bowling · {inn.bowlingTeam}
          </h3>
        </div>
        {inn.bowlingCard.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            No overs bowled yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Bowler</th>
                  <th className="px-2 py-2 text-right">O</th>
                  <th className="px-2 py-2 text-right">R</th>
                  <th className="px-2 py-2 text-right">W</th>
                  <th className="px-2 py-2 text-right">WD</th>
                  <th className="px-4 py-2 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {inn.bowlingCard.map((bw) => (
                  <tr key={bw.name} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-semibold text-slate-200">{bw.name}</td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                      {bw.overs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                      {bw.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-bold text-rose-400 tabular-nums">
                      {bw.wickets}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-500 tabular-nums">
                      {bw.wides}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-300 tabular-nums">
                      {bw.economy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Over-by-over summary */}
      {inn.overSummaries.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-sky-400">
            Over-by-Over Runs Buckets
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {inn.overSummaries.map((ov) => (
              <div
                key={ov.over}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center"
              >
                <p className="text-[10px] font-bold uppercase text-slate-500">Over {ov.over}</p>
                <p className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {ov.runs}
                  {ov.wickets > 0 && (
                    <span className="ml-1 text-xs text-rose-400">({ov.wickets}w)</span>
                  )}
                </p>
                <span className="mt-1 inline-block rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  {ov.bucket}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fall of wickets */}
      {inn.fallOfWickets.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-400">
            Fall of Wickets
          </h3>
          <div className="flex flex-wrap gap-2">
            {inn.fallOfWickets.map((fow) => (
              <span
                key={fow.wicket}
                className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] text-rose-200 tabular-nums"
              >
                {fow.runs}-{fow.wicket} ({fow.batter.split(" ").pop()}, {fow.overs})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
