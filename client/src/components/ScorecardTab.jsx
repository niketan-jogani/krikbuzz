import React, { useState } from "react";

export function ScorecardTab({ scorecard }) {
  const [selectedInnings, setSelectedInnings] = useState(scorecard?.activeInnings || 1);

  if (!scorecard) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center text-sm text-[#7c7b74]">
        Loading scorecard…
      </div>
    );
  }

  const inn = selectedInnings === 2 ? scorecard.innings2 : scorecard.innings1;

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-full bg-[#edebe4] p-1" role="tablist" aria-label="Innings">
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
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition tabular-nums ${
                active
                  ? "bg-white text-[#141413] shadow-sm"
                  : "text-[#666560] hover:text-[#141413]"
              }`}
            >
              {data.battingTeam} {data.runs}/{data.wickets} ({data.overs})
            </button>
          );
        })}
      </div>

      {/* Batting */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="px-5 py-3.5 text-sm font-semibold text-[#141413]">
          {inn.battingTeam} batting
        </div>
        {inn.battingCard.length === 0 ? (
          <p className="border-t border-[#eeede8] px-5 py-8 text-center text-xs text-[#8a8982]">
            Innings hasn&apos;t started yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-y border-[#eeede8] bg-[#fbfbf9] text-xs font-medium text-[#7c7b74]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Batter</th>
                  <th className="px-3 py-2.5 text-right font-medium">R</th>
                  <th className="px-3 py-2.5 text-right font-medium">B</th>
                  <th className="px-3 py-2.5 text-right font-medium">4s</th>
                  <th className="px-3 py-2.5 text-right font-medium">6s</th>
                  <th className="px-5 py-2.5 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f0eb]">
                {inn.battingCard.map((b) => (
                  <tr key={b.name}>
                    <td className="px-5 py-3">
                      <p className={`font-medium ${b.isOut ? "text-[#4f4e49]" : "text-[#141413]"}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-0.5 text-[#8a8982]">*</span>}
                      </p>
                      <p className="text-xs text-[#8a8982]">{b.dismissal}</p>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[#141413] tabular-nums">
                      {b.runs}
                    </td>
                    <td className="px-3 py-3 text-right text-[#7c7b74] tabular-nums">{b.balls}</td>
                    <td className="px-3 py-3 text-right text-[#7c7b74] tabular-nums">{b.fours}</td>
                    <td className="px-3 py-3 text-right text-[#7c7b74] tabular-nums">{b.sixes}</td>
                    <td className="px-5 py-3 text-right text-[#575652] tabular-nums">
                      {b.strikeRate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eeede8] bg-[#fbfbf9] px-5 py-3 text-xs text-[#666560] tabular-nums">
          <span>
            Extras {inn.extras.total} (wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye})
          </span>
          <span className="font-medium text-[#141413]">
            Total {inn.runs}/{inn.wickets} ({inn.overs} ov, RR {inn.runRate})
          </span>
        </div>
      </div>

      {/* Bowling */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="px-5 py-3.5 text-sm font-semibold text-[#141413]">
          {inn.bowlingTeam} bowling
        </div>
        {inn.bowlingCard.length === 0 ? (
          <p className="border-t border-[#eeede8] px-5 py-8 text-center text-xs text-[#8a8982]">
            No overs bowled yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-y border-[#eeede8] bg-[#fbfbf9] text-xs font-medium text-[#7c7b74]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Bowler</th>
                  <th className="px-3 py-2.5 text-right font-medium">O</th>
                  <th className="px-3 py-2.5 text-right font-medium">R</th>
                  <th className="px-3 py-2.5 text-right font-medium">W</th>
                  <th className="px-3 py-2.5 text-right font-medium">WD</th>
                  <th className="px-5 py-2.5 text-right font-medium">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f0eb]">
                {inn.bowlingCard.map((bw) => (
                  <tr key={bw.name}>
                    <td className="px-5 py-3 font-medium text-[#141413]">{bw.name}</td>
                    <td className="px-3 py-3 text-right text-[#575652] tabular-nums">{bw.overs}</td>
                    <td className="px-3 py-3 text-right text-[#575652] tabular-nums">{bw.runs}</td>
                    <td className="px-3 py-3 text-right font-semibold text-[#141413] tabular-nums">
                      {bw.wickets}
                    </td>
                    <td className="px-3 py-3 text-right text-[#8a8982] tabular-nums">{bw.wides}</td>
                    <td className="px-5 py-3 text-right text-[#575652] tabular-nums">
                      {bw.economy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Over breakdown */}
      {inn.overSummaries.length > 0 && (
        <div className="surface-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#141413]">Runs by over</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {inn.overSummaries.map((ov) => (
              <div
                key={ov.over}
                className="rounded-xl bg-[#f7f6f2] px-3 py-2.5 text-center tabular-nums"
              >
                <p className="text-[11px] text-[#7c7b74]">Over {ov.over}</p>
                <p className="mt-0.5 text-base font-semibold text-[#141413]">
                  {ov.runs}
                  {ov.wickets > 0 && (
                    <span className="ml-1 text-xs font-medium text-[#b91c1c]">
                      ({ov.wickets}w)
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-[#8a8982]">{ov.bucket}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {inn.fallOfWickets.length > 0 && (
        <div className="surface-card rounded-2xl p-5">
          <h3 className="mb-2.5 text-sm font-semibold text-[#141413]">Fall of wickets</h3>
          <p className="text-[13px] leading-relaxed text-[#575652] tabular-nums">
            {inn.fallOfWickets
              .map((f) => `${f.runs}/${f.wicket} (${f.batter.split(" ").pop()}, ${f.overs})`)
              .join(" · ")}
          </p>
        </div>
      )}
    </div>
  );
}
