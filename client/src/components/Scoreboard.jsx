import React from "react";
import { WifiOff } from "lucide-react";

export function BallChip({ tag, isWicket, size = "md" }) {
  const t = String(tag || "0");
  let style = "border-[#262626] bg-[#141414] text-[#d4d4d4]";

  if (isWicket || t === "W") {
    style = "border-[#dc2626] bg-[#dc2626] text-white font-semibold";
  } else if (t === "6") {
    style = "border-white bg-white text-[#0a0a0a] font-bold";
  } else if (t === "4") {
    style = "border-[#737373] bg-[#262626] text-white font-semibold";
  } else if (t.includes("WD") || t.includes("NB") || t.includes("B")) {
    style = "border-dashed border-[#404040] bg-transparent text-[#a3a3a3]";
  } else if (t === "0") {
    style = "border-[#1f1f1f] bg-[#0f0f0f] text-[#525252]";
  }

  const sizeCls =
    size === "lg"
      ? "h-8 min-w-[2.25rem] px-2 text-xs"
      : size === "sm"
        ? "h-6 min-w-[1.5rem] px-1 text-[10px]"
        : "h-7 min-w-[1.75rem] px-1.5 text-[11px]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded border font-mono tabular-nums ${sizeCls} ${style}`}
    >
      {t === "0" ? "•" : t}
    </span>
  );
}

export function Scoreboard({ scorecard, isOfflineCached, cachedAt, statusBanner }) {
  if (!scorecard) {
    return (
      <section className="rounded-lg border border-[#1f1f1f] bg-[#111111] p-5" aria-busy="true">
        <div className="h-3 w-48 animate-pulse rounded bg-[#1f1f1f]" />
        <div className="mt-4 h-12 w-52 animate-pulse rounded bg-[#1f1f1f]" />
        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-[#1f1f1f] pt-4">
          <div className="h-8 animate-pulse rounded bg-[#1a1a1a]" />
          <div className="h-8 animate-pulse rounded bg-[#1a1a1a]" />
          <div className="h-8 animate-pulse rounded bg-[#1a1a1a]" />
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
      className="overflow-hidden rounded-lg border border-[#262626] bg-[#111111]"
      aria-label="Live Match Scoreboard"
    >
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f1f1f] px-4 py-2.5 text-[11px] text-[#737373] sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#d4d4d4]">{scorecard.series}</span>
          <span>·</span>
          <span>{scorecard.format}</span>
          <span>·</span>
          <span className="truncate">{scorecard.venue}</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px] tracking-wider text-[#737373]">
          <span>R{scorecard.round}</span>
          <span>SEQ {scorecard.lastSeq}</span>
        </div>
      </div>

      {isOfflineCached && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-[#262626] bg-[#171717] px-4 py-2 text-xs text-[#d4d4d4] sm:px-5"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#a3a3a3]" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Offline — displaying cached scorecard
            {cachedAt ? ` (${new Date(cachedAt).toLocaleTimeString()})` : ""}. Live updates resume automatically.
          </span>
        </div>
      )}

      {/* Main Score Band */}
      <div className="px-4 py-5 sm:px-5" aria-live="polite">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
                {battingTeam.code}
              </span>
              <span className="text-xs text-[#525252]">vs</span>
              <span className="text-xs font-medium uppercase tracking-[0.14em] text-[#737373]">
                {bowlingTeam.code}
              </span>
              <span className="ml-1 rounded border border-[#262626] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-[#a3a3a3]">
                {isCompleted ? "Final" : isBreak ? "Break" : `Inn ${scorecard.activeInnings}`}
              </span>
            </div>

            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono text-5xl font-semibold tracking-[-0.04em] text-white tabular-nums sm:text-[56px] sm:leading-none">
                {active.runs}
                <span className="font-normal text-[#404040]">/</span>
                {active.wickets}
              </span>
              <span className="font-mono text-lg font-medium text-[#737373] tabular-nums">
                {active.overs}
                <span className="text-sm text-[#404040]">/{scorecard.oversPerInnings}</span>
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums">
              <span className="text-[#737373]">
                CRR <strong className="font-medium text-[#e5e5e5]">{active.runRate.toFixed(2)}</strong>
              </span>
              {scorecard.target !== null && (
                <>
                  <span className="text-[#737373]">
                    TARGET <strong className="font-medium text-white">{scorecard.target}</strong>
                  </span>
                  {active.requiredRunRate !== null && !isCompleted && (
                    <span className="text-[#737373]">
                      RRR <strong className="font-medium text-[#e5e5e5]">{active.requiredRunRate.toFixed(2)}</strong>
                    </span>
                  )}
                </>
              )}
              {scorecard.activeInnings === 2 && (
                <span className="text-[#525252]">
                  {scorecard.teams.a.code} {scorecard.innings1.runs}/{scorecard.innings1.wickets} ({scorecard.innings1.overs})
                </span>
              )}
            </div>
          </div>

          {/* Current Over Timeline */}
          <div className="flex flex-col gap-2 sm:items-end">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#737373]">
              <span>Over {active.currentOver}</span>
              {active.currentOverBalls.length > 0 && (
                <>
                  <span className="text-[#404040]">·</span>
                  <span className="text-[#d4d4d4] tabular-nums">{thisOverRuns} runs</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Current over deliveries">
              {active.currentOverBalls.length === 0 ? (
                <span className="text-xs text-[#525252]">Waiting for first ball</span>
              ) : (
                active.currentOverBalls.map((b) => (
                  <BallChip key={b.seq} tag={b.tag} isWicket={b.isWicket} />
                ))
              )}
            </div>
          </div>
        </div>

        {(scorecard.resultText || statusBanner || (scorecard.activeInnings === 2 && !isCompleted)) && (
          <p className="mt-4 border-t border-[#1f1f1f] pt-3 text-xs font-medium text-[#d4d4d4]">
            {isCompleted
              ? `${scorecard.resultText}${statusBanner ? " — next round starting shortly." : ""}`
              : scorecard.activeInnings === 2 && active.runsNeeded !== null
                ? `${battingTeam.name} need ${active.runsNeeded} run${active.runsNeeded === 1 ? "" : "s"} from ${active.remainingBalls} ball${active.remainingBalls === 1 ? "" : "s"}.`
                : statusBanner}
          </p>
        )}
      </div>

      {/* Crease Table (hairline dividers — zero pill clutter) */}
      <div className="grid grid-cols-1 divide-y divide-[#1f1f1f] border-t border-[#1f1f1f] bg-[#0e0e0e] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex items-center justify-between px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">
              {striker.name}
              <span className="ml-1 text-[#737373]">*</span>
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-[#525252] tabular-nums">
              {striker.fours}×4 · {striker.sixes}×6 · SR {striker.strikeRate}
            </p>
          </div>
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            {striker.runs}
            <span className="ml-0.5 text-[11px] font-normal text-[#737373]">({striker.balls})</span>
          </p>
        </div>

        <div className="flex items-center justify-between px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#a3a3a3]">{nonStriker.name}</p>
            <p className="mt-0.5 font-mono text-[10px] text-[#525252] tabular-nums">
              P&apos;ship {partnership.runs} ({partnership.balls})
            </p>
          </div>
          <p className="font-mono text-sm font-medium text-[#d4d4d4] tabular-nums">
            {nonStriker.runs}
            <span className="ml-0.5 text-[11px] font-normal text-[#737373]">({nonStriker.balls})</span>
          </p>
        </div>

        <div className="flex items-center justify-between px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#d4d4d4]">{bowler.name}</p>
            <p className="mt-0.5 font-mono text-[10px] text-[#525252] tabular-nums">
              Econ {bowler.economy} · {bowler.overs} ov
            </p>
          </div>
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            {bowler.wickets}–{bowler.runs}
          </p>
        </div>
      </div>
    </section>
  );
}
