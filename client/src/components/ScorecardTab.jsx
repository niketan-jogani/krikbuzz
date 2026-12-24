import React, { useState } from "react";

export function ScorecardTab({ scorecard }) {
  const [selectedInnings, setSelectedInnings] = useState(scorecard?.activeInnings || 1);

  if (!scorecard) {
    return (
      <div className="rounded-lg border border-[#262626] bg-[#111111] p-8 text-center text-xs text-[#737373]">
        Loading scorecard…
      </div>
    );
  }

  const inn = selectedInnings === 2 ? scorecard.innings2 : scorecard.innings1;

  return (
    <div className="space-y-4">
      <div className="flex border-b border-[#1f1f1f]" role="tablist" aria-label="Select innings scorecard">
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
              className={`-mb-px border-b-2 px-4 py-2.5 text-left transition ${
                active
                  ? "border-white text-white"
                  : "border-transparent text-[#737373] hover:text-[#d4d4d4]"
              }`}
            >
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] opacity-70">
                Innings {num}
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {data.battingTeam} {data.runs}/{data.wickets} ({data.overs})
              </span>
            </button>
          );
        })}
      </div>

      {/* Batting */}
      <div className="overflow-hidden rounded-lg border border-[#262626] bg-[#111111]">
        <div className="border-b border-[#1f1f1f] px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#737373]">
          Batting · {inn.battingTeam}
        </div>
        {inn.battingCard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[#525252]">Innings has not started.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1f1f1f] font-mono text-[10px] uppercase tracking-wider text-[#525252]">
                <tr>
                  <th className="px-4 py-2 font-medium">Batter</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">B</th>
                  <th className="px-2 py-2 text-right font-medium">4s</th>
                  <th className="px-2 py-2 text-right font-medium">6s</th>
                  <th className="px-4 py-2 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a]">
                {inn.battingCard.map((b) => (
                  <tr key={b.name} className="hover:bg-[#151515]">
                    <td className="px-4 py-2.5">
                      <p className={`font-medium ${b.isOut ? "text-[#a3a3a3]" : "text-white"}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-1 text-[#737373]">*</span>}
                      </p>
                      <p className="text-[11px] text-[#525252]">{b.dismissal}</p>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                      {b.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#737373] tabular-nums">
                      {b.balls}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
                      {b.fours}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
                      {b.sixes}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
                      {b.strikeRate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1f1f1f] bg-[#0e0e0e] px-4 py-2.5 font-mono text-[11px] text-[#737373]">
          <span>
            EXTRAS {inn.extras.total} (wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye})
          </span>
          <span className="text-[#e5e5e5] tabular-nums">
            {inn.runs}/{inn.wickets} ({inn.overs} ov · RR {inn.runRate})
          </span>
        </div>
      </div>

      {/* Bowling */}
      <div className="overflow-hidden rounded-lg border border-[#262626] bg-[#111111]">
        <div className="border-b border-[#1f1f1f] px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#737373]">
          Bowling · {inn.bowlingTeam}
        </div>
        {inn.bowlingCard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[#525252]">No overs bowled yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1f1f1f] font-mono text-[10px] uppercase tracking-wider text-[#525252]">
                <tr>
                  <th className="px-4 py-2 font-medium">Bowler</th>
                  <th className="px-2 py-2 text-right font-medium">O</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">W</th>
                  <th className="px-2 py-2 text-right font-medium">WD</th>
                  <th className="px-4 py-2 text-right font-medium">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a]">
                {inn.bowlingCard.map((bw) => (
                  <tr key={bw.name} className="hover:bg-[#151515]">
                    <td className="px-4 py-2.5 font-medium text-[#e5e5e5]">{bw.name}</td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
                      {bw.overs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
                      {bw.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                      {bw.wickets}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#525252] tabular-nums">
                      {bw.wides}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#a3a3a3] tabular-nums">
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
        <div className="rounded-lg border border-[#262626] bg-[#111111] p-4">
          <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.12em] text-[#737373]">
            Over Breakdown
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {inn.overSummaries.map((ov) => (
              <div
                key={ov.over}
                className="rounded-md border border-[#1f1f1f] bg-[#0e0e0e] px-3 py-2 text-center"
              >
                <p className="font-mono text-[10px] uppercase text-[#525252]">Ov {ov.over}</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                  {ov.runs}
                  {ov.wickets > 0 && (
                    <span className="ml-1 text-[11px] font-normal text-[#dc2626]">
                      -{ov.wickets}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-[#737373]">{ov.bucket}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {inn.fallOfWickets.length > 0 && (
        <div className="rounded-lg border border-[#262626] bg-[#111111] p-4">
          <p className="mb-2.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#737373]">
            Fall of Wickets
          </p>
          <div className="flex flex-wrap gap-2">
            {inn.fallOfWickets.map((fow) => (
              <span
                key={fow.wicket}
                className="rounded border border-[#262626] bg-[#0e0e0e] px-2 py-1 font-mono text-[11px] text-[#d4d4d4] tabular-nums"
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
