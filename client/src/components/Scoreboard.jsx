import React from "react";
import { Flame, MapPin, RotateCw, ShieldAlert, Trophy, WifiOff } from "lucide-react";

export function BallChip({ tag, isWicket, size = "md" }) {
  const t = String(tag || "0");
  let color = "bg-slate-800/90 text-slate-200 border-slate-700/80";
  if (isWicket || t === "W") {
    color = "bg-rose-600 text-white border-rose-400/70 shadow-sm shadow-rose-600/40";
  } else if (t === "6") {
    color = "bg-amber-500 text-slate-950 border-amber-300/80 shadow-sm shadow-amber-500/40";
  } else if (t === "4") {
    color = "bg-emerald-500 text-slate-950 border-emerald-300/80 shadow-sm shadow-emerald-500/40";
  } else if (t.includes("WD") || t.includes("NB") || t.includes("B")) {
    color = "bg-violet-500/20 text-violet-200 border-violet-400/40";
  } else if (t === "0") {
    color = "bg-slate-900/90 text-slate-400 border-slate-700/60";
  } else {
    color = "bg-sky-500/15 text-sky-200 border-sky-400/30";
  }

  const sizeCls =
    size === "lg"
      ? "h-10 min-w-[2.5rem] px-2 text-sm font-extrabold"
      : size === "sm"
        ? "h-7 min-w-[1.75rem] px-1.5 text-[11px] font-bold"
        : "h-8 min-w-[2rem] px-2 text-xs font-extrabold";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-mono tabular-nums ${sizeCls} ${color}`}
    >
      {t}
    </span>
  );
}

export function Scoreboard({ scorecard, isOfflineCached, cachedAt, statusBanner }) {
  if (!scorecard) {
    return (
      <section className="glass-card animate-pulse rounded-2xl p-5" aria-busy="true">
        <div className="h-4 w-40 rounded bg-slate-800" />
        <div className="mt-4 flex items-end justify-between">
          <div className="space-y-2">
            <div className="h-10 w-44 rounded bg-slate-800" />
            <div className="h-4 w-28 rounded bg-slate-800" />
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-8 w-8 rounded-full bg-slate-800" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  const active = scorecard.activeInnings === 1 ? scorecard.innings1 : scorecard.innings2;
  const battingTeam =
    scorecard.activeInnings === 1 ? scorecard.teams.a : scorecard.teams.b;
  const bowlingTeam =
    scorecard.activeInnings === 1 ? scorecard.teams.b : scorecard.teams.a;
  const { striker, nonStriker, bowler, partnership } = scorecard.currentCrease;

  const isCompleted = scorecard.status === "completed";
  const isBreak = scorecard.status === "innings_break";

  return (
    <section
      className="glass-card relative overflow-hidden rounded-2xl shadow-2xl shadow-black/40"
      aria-label="Live Match Scoreboard"
    >
      {/* Team accent top strip */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${scorecard.teams.a.color}, #10b981, ${scorecard.teams.b.color})`,
        }}
      />

      <div className="p-4 sm:p-5">
        {/* Offline cached warning */}
        {isOfflineCached && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              Offline PWA mode — showing cached scorecard
              {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString()}` : ""}. Live feed resumes automatically on reconnect.
            </span>
          </div>
        )}

        {/* Match metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-200">{scorecard.series}</span>
            <span className="text-slate-600">•</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              {scorecard.venue}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-slate-300">
              <RotateCw className="h-2.5 w-2.5 text-sky-400" aria-hidden="true" />
              R{scorecard.round}
            </span>
            <span className="rounded-md border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-emerald-300">
              seq #{scorecard.lastSeq}
            </span>
          </div>
        </div>

        {/* Main Score Display */}
        <div
          className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
          aria-live="polite"
        >
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black text-white shadow-inner"
                style={{ backgroundColor: battingTeam.color }}
              >
                {battingTeam.code}
              </span>
              <div>
                <p className="font-['Space_Grotesk'] text-sm font-bold text-slate-200">
                  {battingTeam.name}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    vs {bowlingTeam.code} · {scorecard.format}
                  </span>
                </p>
                <p className="text-[11px] uppercase tracking-wider text-emerald-400/90">
                  {isCompleted
                    ? "Match Complete"
                    : isBreak
                      ? "Innings Break"
                      : `Innings ${scorecard.activeInnings} · Batting`}
                </p>
              </div>
            </div>

            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono text-4xl font-bold tracking-tight text-white tabular-nums sm:text-5xl">
                {active.runs}
                <span className="text-slate-500">/</span>
                <span className="text-rose-400">{active.wickets}</span>
              </span>
              <span className="font-mono text-lg font-semibold text-slate-300 tabular-nums sm:text-xl">
                ({active.overs}
                <span className="text-sm text-slate-500">/{scorecard.oversPerInnings}</span>)
              </span>
            </div>

            {/* Key Rates & Innings 1 recap */}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-mono text-slate-300 tabular-nums">
                CRR <strong className="text-white">{active.runRate.toFixed(2)}</strong>
              </span>
              {scorecard.target !== null && (
                <>
                  <span className="font-mono text-amber-300 tabular-nums">
                    Target <strong>{scorecard.target}</strong>
                  </span>
                  {active.requiredRunRate !== null && !isCompleted && (
                    <span className="font-mono text-emerald-300 tabular-nums">
                      RRR <strong>{active.requiredRunRate.toFixed(2)}</strong>
                    </span>
                  )}
                </>
              )}
              {scorecard.activeInnings === 2 && (
                <span className="font-mono text-slate-400 tabular-nums">
                  {scorecard.teams.a.code}: {scorecard.innings1.runs}/{scorecard.innings1.wickets} ({scorecard.innings1.overs})
                </span>
              )}
            </div>
          </div>

          {/* This Over Pills */}
          <div className="flex flex-col gap-1.5 sm:items-end">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {active.currentOverBalls.length > 0
                ? `Over ${active.currentOver} · ${active.overSummaries.find((o) => o.over === active.currentOver)?.runs ?? 0} runs`
                : `Over ${active.currentOver} starting`}
            </span>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Current over deliveries">
              {active.currentOverBalls.length === 0 ? (
                <span className="text-xs italic text-slate-500">Waiting for first ball…</span>
              ) : (
                active.currentOverBalls.map((b) => (
                  <BallChip key={b.seq} tag={b.tag} isWicket={b.isWicket} />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Status / Chase / Result Callout */}
        {(scorecard.resultText || statusBanner || (scorecard.activeInnings === 2 && !isCompleted)) && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              isCompleted
                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                : isBreak
                  ? "border-sky-500/40 bg-sky-500/10 text-sky-200"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            {isCompleted ? (
              <Trophy className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            ) : isBreak ? (
              <ShieldAlert className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            ) : (
              <Flame className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
            <span>
              {isCompleted
                ? `${scorecard.resultText}${statusBanner ? ` · Next match round starting shortly` : ""}`
                : scorecard.activeInnings === 2 && active.runsNeeded !== null
                  ? `${battingTeam.name} need ${active.runsNeeded} run${active.runsNeeded === 1 ? "" : "s"} in ${active.remainingBalls} ball${active.remainingBalls === 1 ? "" : "s"}`
                  : statusBanner}
            </span>
          </div>
        )}

        {/* Active Batters & Bowler Strip */}
        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-3.5 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl bg-slate-900/60 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {striker.name} <span className="text-emerald-400">*</span>
              </p>
              <p className="text-[10px] text-slate-400">
                Striker · {striker.fours}×4 {striker.sixes}×6
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-sm font-bold text-white">
                {striker.runs}
                <span className="text-xs font-normal text-slate-400">({striker.balls})</span>
              </p>
              <p className="text-[10px] text-slate-400">SR {striker.strikeRate}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-900/60 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-200">{nonStriker.name}</p>
              <p className="text-[10px] text-slate-400">
                P&apos;ship {partnership.runs}({partnership.balls})
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-sm font-semibold text-slate-200">
                {nonStriker.runs}
                <span className="text-xs font-normal text-slate-400">({nonStriker.balls})</span>
              </p>
              <p className="text-[10px] text-slate-400">SR {nonStriker.strikeRate}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-900/60 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-amber-200">{bowler.name}</p>
              <p className="text-[10px] text-slate-400">Bowler · Econ {bowler.economy}</p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-sm font-bold text-amber-300">
                {bowler.wickets}/{bowler.runs}
              </p>
              <p className="text-[10px] text-slate-400">{bowler.overs} ov</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
