import React from "react";
import { BallChip } from "./Scoreboard.jsx";

export function BallFeed({ balls, summaries }) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-4">
      {/* G2: Innings Summaries */}
      {summaries.length > 0 && (
        <div className="space-y-3" aria-label="Innings summaries">
          {[...summaries].reverse().map((s) => (
            <article
              key={`${s.innings}-${s.scoreText}`}
              className="rounded-lg border border-[#333333] bg-[#111111] p-4 sm:p-5"
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-[#1f1f1f] pb-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-white">
                  Innings {s.innings} Summary · {s.battingTeam} {s.scoreText}
                </h3>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#737373]">
                  {s.source === "gemini" ? "Gemini" : "Stats"}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#d4d4d4]">{s.summary}</p>
              <ol className="mt-3 divide-y divide-[#1f1f1f] border-t border-[#1f1f1f]">
                {s.highlights.map((h, i) => (
                  <li key={i} className="flex items-baseline gap-3 py-2 text-xs text-[#a3a3a3]">
                    <span className="font-mono text-[10px] text-[#525252]">0{i + 1}</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      )}

      {/* Ball-by-ball clean editorial table list */}
      <div className="overflow-hidden rounded-lg border border-[#262626] bg-[#111111]">
        <div className="flex items-center justify-between border-b border-[#1f1f1f] px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#737373] sm:px-5">
          <span>Commentary Feed</span>
          <span className="font-mono">{ordered.length} balls</span>
        </div>

        {ordered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-xs font-medium text-[#d4d4d4]">Waiting for the next delivery</p>
            <p className="mt-1 text-[11px] text-[#525252]">
              Live balls stream automatically with asynchronous commentary.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#1f1f1f]" aria-label="Ball by ball commentary feed">
            {ordered.map((ball) => {
              const isOverEnd = ball.isLegal && ball.legalBallInOver === 6;
              return (
                <li
                  key={ball.seq}
                  className={`animate-row-enter px-4 py-3.5 transition hover:bg-[#151515] sm:px-5 ${
                    ball.isWicket ? "border-l-2 border-l-[#dc2626]" : ""
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                      <BallChip tag={ball.eventTag} isWicket={ball.isWicket} />
                      <span className="font-mono text-[10px] text-[#737373] tabular-nums">
                        {ball.ballInOverLabel}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-medium text-white">
                          <span className="text-[#a3a3a3]">{ball.bowler}</span>
                          <span className="mx-1 text-[#525252]">to</span>
                          <span>{ball.batter}</span>
                        </p>
                        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[#525252] tabular-nums">
                          {ball.commentarySource === "gemini" && (
                            <span className="uppercase tracking-wider text-[#737373]">AI</span>
                          )}
                          <span>#{ball.seq}</span>
                        </div>
                      </div>

                      <p className="mt-1 text-[13px] leading-relaxed text-[#a3a3a3]">
                        {ball.commentary ? (
                          ball.commentary
                        ) : (
                          <span className="text-xs text-[#525252]">Writing commentary…</span>
                        )}
                      </p>

                      {isOverEnd && (
                        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#737373]">
                          End of Over {ball.over} · Innings {ball.innings}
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
