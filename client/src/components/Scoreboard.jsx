import React from "react";
import { WifiOff } from "lucide-react";

export function BallChip({ tag, isWicket, size = "md" }) {
  const t = String(tag || "0");
  let style = "bg-[#f1f0eb] text-[#3d3c39]";

  if (isWicket || t === "W") {
    style = "bg-[#b91c1c] text-white font-semibold";
  } else if (t === "6") {
    style = "bg-[#141413] text-white font-semibold";
  } else if (t === "4") {
    style = "bg-[#e2e1da] text-[#141413] font-semibold ring-1 ring-inset ring-[#141413]/15";
  } else if (t.includes("WD") || t.includes("NB") || t.includes("B")) {
    style = "bg-white text-[#666560] ring-1 ring-inset ring-[#d6d4cc]";
  } else if (t === "0") {
    style = "bg-[#f7f6f2] text-[#8a8982]";
  }

  const sizeCls =
    size === "lg"
      ? "h-8 min-w-[2.25rem] px-2 text-xs"
      : size === "sm"
        ? "h-6 min-w-[1.5rem] px-1 text-[11px]"
        : "h-7 min-w-[1.75rem] px-1.5 text-xs";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full tabular-nums ${sizeCls} ${style}`}
    >
      {t === "0" ? "·" : t}
    </span>
  );
}

export function Scoreboard({ scorecard, isOfflineCached, cachedAt, statusBanner }) {
  if (!scorecard) {
    return (
      <section className="surface-card rounded-2xl p-6 sm:p-7" aria-busy="true">
        <div className="h-4 w-44 animate-pulse rounded bg-[#eeede8]" />
        <div className="mt-5 h-12 w-48 animate-pulse rounded bg-[#eeede8]" />
        <div className="mt-7 grid grid-cols-3 gap-4 border-t border-[#eeede8] pt-5">
          <div className="h-9 animate-pulse rounded bg-[#f4f3ee]" />
          <div className="h-9 animate-pulse rounded bg-[#f4f3ee]" />
          <div className="h-9 animate-pulse rounded bg-[#f4f3ee]" />
        </div>
      </section>
    );
  }

  const active = scorecard.activeInnings === 1 ? scorecard.innings1 : scorecard.innings2;
  const battingTeam = scorecard.activeInnings === 1 ? scorecard.teams.a : scorecard.teams.b;
  const bowlingTeam = scorecard.activeInnings === 1 ? scorecard.teams.b : scorecard.teams.a;
  const { striker, nonStriker, bowler, partnership } = scorecard.currentCrease;

  const isCompleted = scorecard.status === "completed";
  const isBreak = scorecard.status === "innings_break";
  const thisOverRuns =
    active.overSummaries.find((o) => o.over === active.currentOver)?.runs ?? 0;

  return (
    <section
      className="surface-card overflow-hidden rounded-2xl"
      aria-label="Live match scoreboard"
    >
      {isOfflineCached && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-[#e8e6e0] bg-[#f4f3ee] px-6 py-2.5 text-xs text-[#575652]"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            You&apos;re offline. Showing the saved scorecard
            {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}.
          </span>
        </div>
      )}

      <div className="px-5 py-6 sm:px-7 sm:py-7" aria-live="polite">
        {/* Subtle venue + format context */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#666560]">
          <p>
            <span className="font-medium text-[#141413]">{scorecard.teams.a.name}</span>
            <span className="mx-1.5 text-[#a1a099]">vs</span>
            <span className="font-medium text-[#141413]">{scorecard.teams.b.name}</span>
            <span className="mx-2 text-[#d6d4cc]">·</span>
            <span>{scorecard.format}</span>
          </p>
          <p className="text-xs text-[#8a8982]">{scorecard.venue}</p>
        </div>

        {/* Hero Score */}
        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#666560]">
              {battingTeam.name}
              {isCompleted
                ? " · Final"
                : isBreak
                  ? " · Innings break"
                  : ` · ${scorecard.activeInnings === 1 ? "1st" : "2nd"} innings`}
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-5xl font-semibold tracking-[-0.04em] text-[#141413] tabular-nums sm:text-[58px] sm:leading-none">
                {active.runs}/{active.wickets}
              </span>
              <span className="text-lg font-medium text-[#7c7b74] tabular-nums">
                {active.overs} ov
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#666560] tabular-nums">
              <span>Run rate {active.runRate.toFixed(2)}</span>
              {scorecard.target !== null && (
                <>
                  <span>Target {scorecard.target}</span>
                  {active.requiredRunRate !== null && !isCompleted && (
                    <span>Required {active.requiredRunRate.toFixed(2)}</span>
                  )}
                </>
              )}
              {scorecard.activeInnings === 2 && (
                <span className="text-[#8a8982]">
                  {scorecard.teams.a.code} {scorecard.innings1.runs}/{scorecard.innings1.wickets} ({scorecard.innings1.overs})
                </span>
              )}
            </div>
          </div>

          {/* Current over */}
          <div className="flex flex-col gap-2 sm:items-end">
            <span className="text-xs text-[#7c7b74] tabular-nums">
              Over {active.currentOver}
              {active.currentOverBalls.length > 0 ? ` · ${thisOverRuns} runs` : ""}
            </span>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="This over">
              {active.currentOverBalls.length === 0 ? (
                <span className="text-xs text-[#9c9b94]">About to start</span>
              ) : (
                active.currentOverBalls.map((b) => (
                  <BallChip key={b.seq} tag={b.tag} isWicket={b.isWicket} />
                ))
              )}
            </div>
          </div>
        </div>

        {(scorecard.resultText || statusBanner || (scorecard.activeInnings === 2 && !isCompleted)) && (
          <p className="mt-5 rounded-xl bg-[#f4f3ee] px-4 py-2.5 text-[13px] font-medium text-[#2d2c29]">
            {isCompleted
              ? `${scorecard.resultText}${statusBanner ? " Next match begins shortly." : ""}`
              : scorecard.activeInnings === 2 && active.runsNeeded !== null
                ? `${battingTeam.name} need ${active.runsNeeded} run${active.runsNeeded === 1 ? "" : "s"} from ${active.remainingBalls} ball${active.remainingBalls === 1 ? "" : "s"}.`
                : statusBanner}
          </p>
        )}
      </div>

      {/* Calm Crease Summary */}
      <div className="grid grid-cols-1 divide-y divide-[#eeede8] border-t border-[#eeede8] bg-[#fbfbf9] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex items-center justify-between px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[#141413]">
              {striker.name} <span className="text-[#8a8982]">*</span>
            </p>
            <p className="text-xs text-[#8a8982] tabular-nums">
              {striker.fours} fours · {striker.sixes} sixes
            </p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-sm font-semibold text-[#141413]">
              {striker.runs} <span className="text-xs font-normal text-[#8a8982]">({striker.balls})</span>
            </p>
            <p className="text-[11px] text-[#8a8982]">SR {striker.strikeRate}</p>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[#3d3c39]">{nonStriker.name}</p>
            <p className="text-xs text-[#8a8982] tabular-nums">
              Partnership {partnership.runs} ({partnership.balls})
            </p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-sm font-medium text-[#3d3c39]">
              {nonStriker.runs} <span className="text-xs font-normal text-[#8a8982]">({nonStriker.balls})</span>
            </p>
            <p className="text-[11px] text-[#8a8982]">SR {nonStriker.strikeRate}</p>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[#141413]">{bowler.name}</p>
            <p className="text-xs text-[#8a8982] tabular-nums">
              Bowling · Econ {bowler.economy}
            </p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-sm font-semibold text-[#141413]">
              {bowler.wickets}–{bowler.runs}
            </p>
            <p className="text-[11px] text-[#8a8982]">{bowler.overs} ov</p>
          </div>
        </div>
      </div>
    </section>
  );
}
