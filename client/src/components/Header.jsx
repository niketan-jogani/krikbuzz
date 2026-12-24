import React from "react";
import { Bell, BellOff, WifiOff } from "lucide-react";

export function Header({
  matches,
  selectedMatchId,
  onSelectMatch,
  wsStatus,
  user,
  onOpenAuth,
  onLogout,
  pushEnabled,
  pushBusy,
  onTogglePush,
}) {
  const statusLabel = {
    live: "Live",
    connecting: "Connecting",
    reconnecting: "Catching up",
    offline: "Offline",
  }[wsStatus] || "Connecting";

  return (
    <header className="sticky top-0 z-30 border-b border-[#e8e6e0] bg-[#f7f6f2]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <a
            href="#main-content"
            className="font-['Source_Serif_4'] text-[22px] font-semibold tracking-[-0.02em] text-[#141413]"
          >
            Krikbuzz
          </a>

          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666560]"
            aria-live="polite"
            aria-label={`Match status: ${statusLabel}`}
          >
            {wsStatus === "offline" ? (
              <WifiOff className="h-3.5 w-3.5 text-[#8a8982]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  wsStatus === "live"
                    ? "bg-[#c53030]"
                    : wsStatus === "reconnecting"
                      ? "animate-pulse bg-[#7c7b74]"
                      : "bg-[#b5b4ad]"
                }`}
                aria-hidden="true"
              />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {matches.length > 1 && (
            <select
              aria-label="Select match"
              value={selectedMatchId}
              onChange={(e) => onSelectMatch(e.target.value)}
              className="hidden h-9 rounded-lg border border-[#dedcd5] bg-white px-3 text-xs font-medium text-[#141413] md:block"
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
            aria-label={pushEnabled ? "Turn off wicket alerts" : "Turn on wicket alerts"}
            title={pushEnabled ? "Wicket alerts on" : "Notify me on wickets"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
              pushEnabled
                ? "border-[#141413] bg-[#141413] text-white"
                : "border-[#dedcd5] bg-white text-[#575652] hover:border-[#b5b4ad] hover:text-[#141413]"
            }`}
          >
            {pushEnabled ? (
              <Bell className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <BellOff className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2.5">
              <span className="hidden text-[13px] font-medium text-[#141413] sm:inline">
                {user.name}
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-9 items-center rounded-full border border-[#dedcd5] bg-white px-4 text-xs font-medium text-[#3d3c39] transition hover:border-[#b5b4ad] hover:text-[#141413]"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-9 items-center rounded-full bg-[#141413] px-4 text-xs font-medium text-white transition hover:bg-[#2b2a27]"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
