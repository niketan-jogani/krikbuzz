import React from "react";
import { Bell, BellOff, LogIn, LogOut, Radio, Server, Shield, WifiOff } from "lucide-react";

export function Header({
  matches,
  selectedMatchId,
  onSelectMatch,
  wsStatus,
  instanceId,
  user,
  onOpenAuth,
  onLogout,
  pushEnabled,
  pushBusy,
  onTogglePush,
}) {
  const statusMeta = {
    live: {
      label: "LIVE",
      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      dot: "bg-emerald-400 animate-pulse",
      icon: null,
    },
    connecting: {
      label: "CONNECTING",
      cls: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      dot: "bg-sky-400 animate-pulse",
      icon: null,
    },
    reconnecting: {
      label: "REPLAYING…",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      dot: "bg-amber-400 animate-ping",
      icon: null,
    },
    offline: {
      label: "OFFLINE",
      cls: "bg-rose-500/15 text-rose-300 border-rose-500/30",
      dot: "bg-rose-400",
      icon: <WifiOff className="h-3 w-3" aria-hidden="true" />,
    },
  }[wsStatus] || {
    label: "CONNECTING",
    cls: "bg-slate-700/40 text-slate-300 border-slate-600/40",
    dot: "bg-slate-400",
    icon: null,
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b12]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-red-600 to-rose-700 shadow-lg shadow-red-900/30 ring-1 ring-white/10">
            <Radio className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-['Space_Grotesk'] text-base font-bold tracking-tight text-white sm:text-lg">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </h1>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${statusMeta.cls}`}
                aria-live="polite"
                aria-label={`Connection status: ${statusMeta.label}`}
              >
                {statusMeta.icon || <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />}
                {statusMeta.label}
              </span>
            </div>
            <div className="hidden items-center gap-2 text-[11px] text-slate-400 sm:flex">
              <span>AI Match Centre</span>
              {instanceId && (
                <span
                  className="inline-flex items-center gap-1 rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                  title="Backend WebSocket instance handling your connection (Redis pub/sub hub)"
                >
                  <Server className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                  {instanceId}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {matches.length > 1 && (
            <select
              aria-label="Select match"
              value={selectedMatchId}
              onChange={(e) => onSelectMatch(e.target.value)}
              className="hidden rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 md:block"
            >
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onTogglePush}
            disabled={pushBusy}
            aria-label={pushEnabled ? "Disable wicket push alerts" : "Enable wicket push alerts"}
            title={pushEnabled ? "Wicket push alerts ON" : "Enable wicket push alerts"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              pushEnabled
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                : "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:text-white"
            }`}
          >
            {pushEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5">
              <div className="hidden items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 sm:flex">
                {user.role === "admin" && (
                  <Shield className="h-3.5 w-3.5 text-amber-400" aria-label="Admin role" />
                )}
                <span className="max-w-[110px] truncate text-xs font-medium text-slate-200">
                  {user.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    user.role === "admin"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-sky-500/15 text-sky-300"
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/80 text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300 focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
