import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart2,
  MessageSquare,
  Search,
  Target,
} from "lucide-react";
import {
  apiRequest,
  getStoredToken,
  getStoredUser,
  loadCachedSnapshot,
  saveCachedSnapshot,
  setStoredAuth,
} from "./lib/api.js";
import { MatchWebSocketClient } from "./lib/wsClient.js";
import {
  checkPushSubscribed,
  subscribeToWicketAlerts,
  unsubscribeWicketAlerts,
} from "./lib/push.js";
import { Header } from "./components/Header.jsx";
import { Scoreboard } from "./components/Scoreboard.jsx";
import { BallFeed } from "./components/BallFeed.jsx";
import { ScorecardTab } from "./components/ScorecardTab.jsx";
import { PredictionsPanel } from "./components/PredictionsPanel.jsx";
import { ChatPanel } from "./components/ChatPanel.jsx";
import { AskMatchPanel } from "./components/AskMatchPanel.jsx";
import { AdminPanel } from "./components/AdminPanel.jsx";
import { AuthModal } from "./components/AuthModal.jsx";

export default function App() {
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState("demo");
  const [matchMeta, setMatchMeta] = useState(null);
  const [scorecard, setScorecard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [lastResolvedOver, setLastResolvedOver] = useState(null);
  const [statusBanner, setStatusBanner] = useState("");
  const [loadError, setLoadError] = useState("");

  const [wsStatus, setWsStatus] = useState(navigator.onLine ? "connecting" : "offline");
  const [instanceId, setInstanceId] = useState("");
  const [isOfflineCached, setIsOfflineCached] = useState(false);
  const [cachedAt, setCachedAt] = useState(null);

  const [user, setUser] = useState(() => getStoredUser());
  const [authOpen, setAuthOpen] = useState(false);
  const [wicketToast, setWicketToast] = useState(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState("");

  const [mainTab, setMainTab] = useState("feed");
  const [sideTab, setSideTab] = useState("predict");
  const [mobileTab, setMobileTab] = useState("feed");

  const wsClientRef = useRef(null);
  const roundRef = useRef(1);
  const wicketTimerRef = useRef(null);
  const latestStateRef = useRef({ balls: [], summaries: [], leaderboard: [], chatMessages: [] });

  useEffect(() => {
    latestStateRef.current = { balls, summaries, leaderboard, chatMessages };
  }, [balls, summaries, leaderboard, chatMessages]);

  const showWicketToast = useCallback((ball) => {
    clearTimeout(wicketTimerRef.current);
    setWicketToast({
      title: `Wicket · ${ball.dismissedBatter || ball.batter}`,
      body: `${ball.wicketType?.replace("_", " ") || "out"} b ${ball.bowler} (${ball.ballInOverLabel})`,
    });
    wicketTimerRef.current = setTimeout(() => setWicketToast(null), 5000);
  }, []);

  useEffect(() => {
    if (!getStoredToken()) return;
    apiRequest("/api/auth/me")
      .then(({ data }) => {
        setUser(data.user);
        setStoredAuth(getStoredToken(), data.user);
      })
      .catch(() => {
        setUser(null);
        setStoredAuth("", null);
      });
  }, []);

  useEffect(() => {
    checkPushSubscribed().then(setPushEnabled);
  }, []);

  const fetchMyPredictions = useCallback(async (matchId) => {
    if (!getStoredToken()) {
      setMyPredictions([]);
      return;
    }
    try {
      const { data } = await apiRequest(`/api/matches/${matchId}/predictions/me`);
      setMyPredictions(data.predictions || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (user) void fetchMyPredictions(selectedMatchId);
    else setMyPredictions([]);
  }, [user, selectedMatchId, fetchMyPredictions]);

  const applySnapshot = useCallback((snap, matchId) => {
    if (!snap?.scorecard) return;
    roundRef.current = snap.match?.round || snap.scorecard.round || 1;
    setMatchMeta(snap.match || null);
    setScorecard(snap.scorecard);
    setBalls(snap.recentBalls || []);
    setSummaries(snap.summaries || []);
    setLeaderboard(snap.leaderboard || []);
    setChatMessages(snap.recentChat || []);
    saveCachedSnapshot(matchId, snap);
    setIsOfflineCached(false);
    setCachedAt(Date.now());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");

    async function load() {
      try {
        const [{ data: listData }, { data: snapData, instanceId: inst }] =
          await Promise.all([
            apiRequest("/api/matches"),
            apiRequest(`/api/matches/${selectedMatchId}`),
          ]);
        if (cancelled) return;
        setMatches(listData.matches || []);
        if (inst) setInstanceId(inst);
        applySnapshot(snapData, selectedMatchId);
      } catch (err) {
        if (cancelled) return;
        const cached = loadCachedSnapshot(selectedMatchId);
        if (cached?.snapshot) {
          applySnapshot(cached.snapshot, selectedMatchId);
          setIsOfflineCached(true);
          setCachedAt(cached.savedAt);
        } else {
          setLoadError(err.message || "Unable to reach the match server.");
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedMatchId, applySnapshot]);

  useEffect(() => {
    const client = new MatchWebSocketClient({
      matchId: selectedMatchId,
      initialSeq: null,
      onStatus: (status) => {
        setWsStatus(status);
        if (status === "live") setIsOfflineCached(false);
      },
      onEvent: (msg) => {
        switch (msg.type) {
          case "snapshot": {
            if (msg.instanceId) setInstanceId(msg.instanceId);
            applySnapshot(msg, selectedMatchId);
            break;
          }
          case "ball": {
            if (msg.scorecard) {
              setScorecard(msg.scorecard);
              setMatchMeta((prev) =>
                prev
                  ? {
                      ...prev,
                      round: msg.scorecard.round,
                      lastSeq: msg.scorecard.lastSeq,
                      status: msg.scorecard.status,
                      resultText: msg.scorecard.resultText,
                      openPrediction: msg.scorecard.openPrediction,
                    }
                  : prev
              );
              saveCachedSnapshot(selectedMatchId, {
                match: {
                  id: selectedMatchId,
                  round: msg.scorecard.round,
                  lastSeq: msg.scorecard.lastSeq,
                  status: msg.scorecard.status,
                  resultText: msg.scorecard.resultText,
                  openPrediction: msg.scorecard.openPrediction,
                },
                scorecard: msg.scorecard,
                recentBalls: latestStateRef.current.balls.slice(-30),
                summaries: latestStateRef.current.summaries,
                leaderboard: latestStateRef.current.leaderboard,
                recentChat: latestStateRef.current.chatMessages.slice(-30),
              });
            }

            if (msg.ball) {
              setBalls((prev) => {
                if (msg.ball.round > roundRef.current) {
                  roundRef.current = msg.ball.round;
                  setSummaries([]);
                  setStatusBanner("");
                  return [msg.ball];
                }
                if (msg.ball.round < roundRef.current) return prev;
                if (prev.some((b) => b.seq === msg.ball.seq)) return prev;
                return [...prev, msg.ball].slice(-120);
              });
              if (!msg.replayed && msg.ball.isWicket) {
                showWicketToast(msg.ball);
              }
            }
            break;
          }
          case "commentary": {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === msg.seq
                  ? {
                      ...b,
                      commentary: msg.commentary,
                      commentarySource: msg.commentarySource,
                    }
                  : b
              )
            );
            break;
          }
          case "chat": {
            if (!msg.message) break;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev, msg.message].slice(-100);
            });
            break;
          }
          case "leaderboard": {
            if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard);
            if (msg.resolvedOver) setLastResolvedOver(msg.resolvedOver);
            void fetchMyPredictions(selectedMatchId);
            break;
          }
          case "innings_summary": {
            setSummaries((prev) => {
              if (prev.some((s) => s.innings === msg.innings && s.scoreText === msg.scoreText)) {
                return prev;
              }
              return [
                ...prev,
                {
                  innings: msg.innings,
                  battingTeam: msg.battingTeam,
                  scoreText: msg.scoreText,
                  summary: msg.summary,
                  highlights: msg.highlights,
                  source: msg.source,
                },
              ];
            });
            break;
          }
          case "match_status": {
            setStatusBanner(msg.message || "");
            if (msg.scorecard) setScorecard(msg.scorecard);
            if (msg.round && msg.round > roundRef.current) {
              roundRef.current = msg.round;
              setBalls([]);
              setSummaries([]);
            }
            if (msg.openPrediction !== undefined) {
              setMatchMeta((prev) =>
                prev ? { ...prev, openPrediction: msg.openPrediction, status: msg.status } : prev
              );
            }
            break;
          }
          case "simulator_state": {
            setMatchMeta((prev) => (prev ? { ...prev, simulatorPaused: msg.paused } : prev));
            break;
          }
          default:
            break;
        }
      },
    });

    wsClientRef.current = client;
    client.connect();

    const handleOnline = () => {
      setIsOfflineCached(false);
      client.reconnectNow();
    };
    const handleOffline = () => {
      setWsStatus("offline");
      setIsOfflineCached(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      client.destroy();
    };
  }, [selectedMatchId, applySnapshot, fetchMyPredictions, showWicketToast]);

  async function handleLogin({ email, password }) {
    const { data } = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setStoredAuth(data.token, data.user);
    setUser(data.user);
  }

  async function handleSignup({ name, email, password }) {
    const { data } = await apiRequest("/api/auth/signup", {
      method: "POST",
      body: { name, email, password },
    });
    setStoredAuth(data.token, data.user);
    setUser(data.user);
  }

  function handleLogout() {
    setStoredAuth("", null);
    setUser(null);
    if (mainTab === "admin") setMainTab("feed");
  }

  async function handleSubmitPrediction({ innings, over, bucket }) {
    const { data } = await apiRequest(`/api/matches/${selectedMatchId}/predictions`, {
      method: "POST",
      body: { innings, over, bucket },
    });
    setMyPredictions((prev) => [data.prediction, ...prev]);
  }

  async function handleSendChat(text) {
    await apiRequest(`/api/matches/${selectedMatchId}/chat`, {
      method: "POST",
      body: { text },
    });
  }

  async function handleAsk(question) {
    const { data } = await apiRequest(`/api/matches/${selectedMatchId}/ask`, {
      method: "POST",
      body: { question },
    });
    return data;
  }

  async function handleSimulate(payload) {
    await apiRequest(`/api/matches/${selectedMatchId}/simulate`, {
      method: "POST",
      body: payload,
    });
  }

  async function handleTogglePush() {
    setPushBusy(true);
    setPushNotice("");
    try {
      if (pushEnabled) {
        await unsubscribeWicketAlerts();
        setPushEnabled(false);
        setPushNotice("Wicket alerts turned off.");
      } else {
        await subscribeToWicketAlerts();
        setPushEnabled(true);
        setPushNotice("Wicket alerts turned on.");
      }
    } catch (err) {
      setPushNotice(err.message || "Couldn't update notifications.");
    } finally {
      setPushBusy(false);
      setTimeout(() => setPushNotice(""), 3500);
    }
  }

  const openPrediction = scorecard?.openPrediction ?? matchMeta?.openPrediction ?? null;

  return (
    <div className="min-h-screen bg-[#f7f6f2] pb-24 text-[#141413] lg:pb-12">
      <Header
        matches={matches}
        selectedMatchId={selectedMatchId}
        onSelectMatch={(id) => {
          setSelectedMatchId(id);
          setBalls([]);
          setSummaries([]);
        }}
        wsStatus={wsStatus}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        pushEnabled={pushEnabled}
        pushBusy={pushBusy}
        onTogglePush={handleTogglePush}
      />

      {wicketToast && (
        <div
          role="alert"
          aria-live="assertive"
          className="surface-card fixed right-4 top-18 z-40 max-w-xs rounded-2xl border-l-4 border-l-[#b91c1c] px-4 py-3"
        >
          <p className="text-[13px] font-semibold text-[#141413]">{wicketToast.title}</p>
          <p className="mt-0.5 text-xs text-[#666560]">{wicketToast.body}</p>
        </div>
      )}

      {pushNotice && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[#141413] px-4 py-2 text-xs font-medium text-white shadow-lg lg:bottom-6"
        >
          {pushNotice}
        </div>
      )}

      <main id="main-content" className="mx-auto max-w-6xl px-4 pt-6 sm:px-8 sm:pt-8">
        {loadError && !scorecard && (
          <div
            role="alert"
            className="mb-6 rounded-2xl bg-[#fef2f2] px-5 py-4 text-sm text-[#991b1b]"
          >
            <p className="font-medium">Couldn&apos;t load the live match</p>
            <p className="mt-1 text-xs opacity-80">{loadError}</p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Primary Column */}
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            <Scoreboard
              scorecard={scorecard}
              isOfflineCached={isOfflineCached}
              cachedAt={cachedAt}
              statusBanner={statusBanner}
            />

            {/* Desktop Underline Tabs */}
            <div
              className="hidden items-center gap-6 border-b border-[#e5e3dc] lg:flex"
              role="tablist"
              aria-label="Match sections"
            >
              {[
                { id: "feed", label: "Commentary" },
                { id: "scorecard", label: "Scorecard" },
                ...(user?.role === "admin" ? [{ id: "admin", label: "Controls" }] : []),
              ].map((tab) => {
                const active = mainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMainTab(tab.id)}
                    className={`-mb-px border-b-2 pb-3 text-sm font-medium transition ${
                      active
                        ? "border-[#141413] text-[#141413]"
                        : "border-transparent text-[#7c7b74] hover:text-[#141413]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:block">
              {mainTab === "feed" && <BallFeed balls={balls} summaries={summaries} />}
              {mainTab === "scorecard" && <ScorecardTab scorecard={scorecard} />}
              {mainTab === "admin" && user?.role === "admin" && (
                <AdminPanel
                  paused={Boolean(matchMeta?.simulatorPaused)}
                  onSimulate={handleSimulate}
                />
              )}
            </div>

            {/* Mobile View */}
            <div className="space-y-5 lg:hidden">
              {mobileTab === "feed" && (
                <>
                  {user?.role === "admin" && (
                    <AdminPanel
                      paused={Boolean(matchMeta?.simulatorPaused)}
                      onSimulate={handleSimulate}
                    />
                  )}
                  <BallFeed balls={balls} summaries={summaries} />
                </>
              )}
              {mobileTab === "scorecard" && <ScorecardTab scorecard={scorecard} />}
              {mobileTab === "predict" && (
                <div className="surface-card overflow-hidden rounded-2xl">
                  <PredictionsPanel
                    openPrediction={openPrediction}
                    round={scorecard?.round || 1}
                    user={user}
                    onOpenAuth={() => setAuthOpen(true)}
                    myPredictions={myPredictions}
                    leaderboard={leaderboard}
                    lastResolvedOver={lastResolvedOver}
                    onSubmitPrediction={handleSubmitPrediction}
                  />
                </div>
              )}
              {mobileTab === "chat" && (
                <div className="surface-card overflow-hidden rounded-2xl">
                  <ChatPanel
                    messages={chatMessages}
                    user={user}
                    onOpenAuth={() => setAuthOpen(true)}
                    onSendMessage={handleSendChat}
                  />
                </div>
              )}
              {mobileTab === "ask" && (
                <div className="surface-card overflow-hidden rounded-2xl">
                  <AskMatchPanel onAsk={handleAsk} />
                </div>
              )}
            </div>
          </div>

          {/* Right Panel (Desktop) */}
          <aside className="hidden lg:col-span-5 lg:block xl:col-span-4">
            <div className="surface-card sticky top-20 overflow-hidden rounded-2xl">
              <div
                className="grid grid-cols-3 border-b border-[#eeede8]"
                role="tablist"
                aria-label="Interactive panel"
              >
                {[
                  { id: "predict", label: "Predict" },
                  { id: "chat", label: "Chat" },
                  { id: "ask", label: "Ask" },
                ].map((tab) => {
                  const active = sideTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSideTab(tab.id)}
                      className={`-mb-px border-b-2 py-3.5 text-[13px] font-medium transition ${
                        active
                          ? "border-[#141413] text-[#141413]"
                          : "border-transparent text-[#8a8982] hover:text-[#141413]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {sideTab === "predict" && (
                <PredictionsPanel
                  openPrediction={openPrediction}
                  round={scorecard?.round || 1}
                  user={user}
                  onOpenAuth={() => setAuthOpen(true)}
                  myPredictions={myPredictions}
                  leaderboard={leaderboard}
                  lastResolvedOver={lastResolvedOver}
                  onSubmitPrediction={handleSubmitPrediction}
                />
              )}
              {sideTab === "chat" && (
                <ChatPanel
                  messages={chatMessages}
                  user={user}
                  onOpenAuth={() => setAuthOpen(true)}
                  onSendMessage={handleSendChat}
                />
              )}
              {sideTab === "ask" && <AskMatchPanel onAsk={handleAsk} />}
            </div>
          </aside>
        </div>

        {/* Whisper-quiet technical footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e6e0] pt-5 text-[11px] text-[#9c9b94]">
          <span>Krikbuzz Live</span>
          <span className="tabular-nums">
            {instanceId ? `Connected via ${instanceId}` : "Connecting"}
            {scorecard ? ` · Ball ${scorecard.lastSeq} · Round ${scorecard.round}` : ""}
          </span>
        </footer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e5e3dc] bg-[#f7f6f2]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { id: "feed", label: "Feed", icon: Activity },
            { id: "scorecard", label: "Card", icon: BarChart2 },
            { id: "predict", label: "Predict", icon: Target },
            { id: "chat", label: "Chat", icon: MessageSquare },
            { id: "ask", label: "Ask", icon: Search },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition ${
                  active ? "text-[#141413]" : "text-[#8a8982]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={active ? 2 : 1.5} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onLogin={handleLogin}
        onSignup={handleSignup}
      />
    </div>
  );
}
