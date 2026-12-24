import React from "react";
import { Bell, BellOff, LogOut, WifiOff } from "lucide-react";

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
      dot: "bg-[#dc2626]",
      pulse: true,
      text: "text-[#fafafa]",
      icon: null,
    },
    connecting: {
      label: "CONNECTING",
      dot: "bg-[#737373]",
      pulse: true,
      text: "text-[#a3a3a3]",
      icon: null,
    },
    reconnecting: {
      label: "SYNCING",
      dot: "bg-[#d4d4d4]",
      pulse: true,
      text: "text-[#d4d4d4]",
      icon: null,
    },
    offline: {
      label: "OFFLINE",
      dot: "bg-[#525252]",
      pulse: false,
      text: "text-[#737373]",
      icon: <WifiOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />,
    },
  }[wsStatus] || {
    label: "CONNECTING",
    dot: "bg-[#737373]",
    pulse: false,
    text: "text-[#a3a3a3]",
    icon: null,
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1f1f1f] bg-[#0a0a0a]">
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Wordmark + Connection */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-white" aria-hidden="true" />
            <h1 className="font-semibold tracking-[-0.03em] text-white text-[15px]">
              KRIKBUZZ
            </h1>
            <span className="hidden text-[11px] font-medium text-[#525252] sm:inline">/</span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-medium tracking-[0.12em] ${statusMeta.text}`}
              aria-live="polite"
              aria-label={`Connection status: ${statusMeta.label}`}
            >
              {statusMeta.icon || (
                <span className="relative flex h-1.5 w-1.5">
                  {statusMeta.pulse && (
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${statusMeta.dot}`}
                    />
                  )}
                  <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                </span>
              )}
              {statusMeta.label}
            </span>
          </div>

          {instanceId && (
            <span
              className="hidden border-l border-[#1f1f1f] pl-4 font-mono text-[11px] text-[#525252] md:inline"
              title="Backend WebSocket instance serving this session"
            >
              node:{instanceId}
            </span>
          )}
        </div>

        {/* Right: Minimal controls */}
        <div className="flex shrink-0 items-center gap-2">
          {matches.length > 1 && (
            <select
              aria-label="Select match"
              value={selectedMatchId}
              onChange={(e) => onSelectMatch(e.target.value)}
              className="hidden h-8 rounded-md border border-[#262626] bg-[#111111] px-2 text-xs text-[#e5e5e5] md:block"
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
            aria-label={pushEnabled ? "Disable wicket alerts" : "Enable wicket alerts"}
            title={pushEnabled ? "Wicket alerts on" : "Enable wicket alerts"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition ${
              pushEnabled
                ? "border-white bg-white text-[#0a0a0a]"
                : "border-[#262626] bg-transparent text-[#a3a3a3] hover:border-[#404040] hover:text-white"
            }`}
          >
            {pushEnabled ? (
              <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <BellOff className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 border-l border-[#1f1f1f] pl-3 sm:flex">
                <span className="max-w-[120px] truncate text-xs font-medium text-[#e5e5e5]">
                  {user.name}
                </span>
                {user.role === "admin" && (
                  <span className="rounded border border-[#404040] bg-[#1a1a1a] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider text-white">
                    admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] px-2.5 text-xs font-medium text-[#a3a3a3] transition hover:border-[#404040] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-8 items-center rounded-md bg-white px-3 text-xs font-semibold text-[#0a0a0a] transition hover:bg-[#e5e5e5]"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
