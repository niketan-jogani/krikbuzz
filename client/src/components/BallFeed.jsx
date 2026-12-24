import React from "react";
import { BallChip } from "./Scoreboard.jsx";

export function BallFeed({ balls, summaries }) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-5">
      {/* Innings Summaries */}
      {summaries.length > 0 && (
        <div className="space-y-4" aria-label="Innings summaries">
          {[...summaries].reverse().map((s) => (
            <article
              key={`${s.innings}-${s.scoreText}`}
              className="surface-card rounded-2xl p-5 sm:p-6"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-['Source_Serif_4'] text-lg font-medium text-[#141413]">
                  {s.battingTeam} finished at {s.scoreText}
                </h3>
                <span className="text-xs text-[#8a8982]">
                  {s.innings === 1 ? "1st" : "2nd"} innings recap
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#4f4e49]">{s.summary}</p>
              <ul className="mt-4 space-y-2 border-t border-[#eeede8] pt-3.5">
                {s.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[#3d3c39]">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#141413]" aria-hidden="true" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      {/* Clean open-canvas commentary list */}
      <div>
        {ordered.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#141413]">Waiting for the next ball</p>
            <p className="mt-1 text-xs text-[#7c7b74]">
              Updates arrive live every few seconds with ball-by-ball commentary.
            </p>
          </div>
        ) : (
          <ul
            className="divide-y divide-[#e8e6e0] border-t border-[#e8e6e0]"
            aria-label="Ball by ball commentary"
          >
            {ordered.map((ball) => {
              const isOverEnd = ball.isLegal && ball.legalBallInOver === 6;
              return (
                <li
                  key={ball.seq}
                  className="animate-gentle-in py-4 transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                      <span className="text-xs font-medium text-[#7c7b74] tabular-nums">
                        {ball.ballInOverLabel}
                      </span>
                      <BallChip tag={ball.eventTag} isWicket={ball.isWicket} size="sm" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[#141413]">
                        {ball.bowler} to {ball.batter}
                      </p>
                      <p className="mt-1 text-[14px] leading-[1.6] text-[#4f4e49]">
                        {ball.commentary ? (
                          ball.commentary
                        ) : (
                          <span className="text-xs text-[#9c9b94]">Adding commentary…</span>
                        )}
                      </p>
                      {isOverEnd && (
                        <p className="mt-2.5 text-xs font-medium text-[#7c7b74]">
                          End of over {ball.over}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
