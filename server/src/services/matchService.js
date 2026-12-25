import { config } from "../config.js";
import { Ball } from "../models/Ball.js";
import { ChatMessage } from "../models/ChatMessage.js";
import { InningsSummary } from "../models/InningsSummary.js";
import { Match } from "../models/Match.js";
import {
  buildGroundedMatchContext,
  computeInningsState,
  computeMatchScorecard,
  getNextDeliveryActors,
} from "../engine/cricket.js";
import { buildSimulatedDelivery } from "../engine/simulator.js";
import { acquireOrRenewLease, releaseLease } from "../redis.js";
import { getConnectedClientCount, publishMatchEvent } from "../ws/hub.js";
import {
  buildFallbackCommentary,
  generateBallCommentary,
  generateInningsSummary,
} from "./aiService.js";
import { getRecentChat } from "./chatService.js";
import { getLeaderboard, scoreCompletedOver } from "./predictionService.js";
import { sendWicketPush } from "./pushService.js";

// Per-match in-process mutex so concurrent simulate requests never interleave sequence/over state
const matchLocks = new Map();
async function withMatchLock(matchId, fn) {
  const prev = matchLocks.get(matchId) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  matchLocks.set(matchId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function formatBallDoc(doc) {
  return {
    id: doc._id?.toString?.(),
    matchId: doc.matchId,
    round: doc.round,
    seq: doc.seq,
    innings: doc.innings,
    over: doc.over,
    legalBallInOver: doc.legalBallInOver,
    ballInOverLabel: doc.ballInOverLabel,
    battingTeam: doc.battingTeam,
    bowlingTeam: doc.bowlingTeam,
    batter: doc.batter,
    nonStriker: doc.nonStriker,
    bowler: doc.bowler,
    runsBatter: doc.runsBatter,
    runsExtras: doc.runsExtras,
    runsTotal: doc.runsTotal,
    extraType: doc.extraType,
    isLegal: doc.isLegal,
    isWicket: doc.isWicket,
    wicketType: doc.wicketType,
    dismissedBatter: doc.dismissedBatter,
    eventTag: doc.eventTag,
    commentary: doc.commentary || "",
    commentarySource: doc.commentarySource || "pending",
    timestamp: doc.timestamp,
  };
}

// Short-TTL snapshot cache + singleflight dedup to eliminate DB stampedes when 50+ clients connect together
const snapshotCache = new Map(); // Map<matchId, { ts: number, data: object }>
const snapshotInFlight = new Map(); // Map<matchId, Promise<object>>
const SNAPSHOT_TTL_MS = 1500;

export function invalidateMatchSnapshotCache(matchId) {
  snapshotCache.delete(matchId);
}

export async function getMatchSnapshot(matchId, { bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache) {
    const cached = snapshotCache.get(matchId);
    if (cached && now - cached.ts < SNAPSHOT_TTL_MS) {
      return cached.data;
    }
    const existing = snapshotInFlight.get(matchId);
    if (existing) return existing;
  }

  const work = (async () => {
    const match = await Match.findById(matchId).lean();
    if (!match) return null;

    const [roundBalls, recentBallsDesc, summaries, leaderboard, recentChat] = await Promise.all([
      Ball.find({ matchId, round: match.round }).sort({ seq: 1 }).lean(),
      Ball.find({ matchId, round: match.round }).sort({ seq: -1 }).limit(30).lean(),
      InningsSummary.find({ matchId, round: match.round }).sort({ innings: 1 }).lean(),
      getLeaderboard(matchId, 25),
      getRecentChat(matchId, 50),
    ]);

    const scorecard = computeMatchScorecard(match, roundBalls);

    const data = {
      match: {
        id: match._id,
        title: match.title,
        venue: match.venue,
        series: match.series,
        format: match.format,
        oversPerInnings: match.oversPerInnings,
        round: match.round,
        lastSeq: match.lastSeq,
        status: scorecard.status,
        simulatorPaused: Boolean(match.simulatorPaused),
        resultText: scorecard.resultText,
        teams: match.teams,
        openPrediction: scorecard.openPrediction,
      },
      scorecard,
      recentBalls: recentBallsDesc.reverse().map(formatBallDoc),
      summaries: summaries.map((s) => ({
        innings: s.innings,
        battingTeam: s.battingTeam,
        scoreText: s.scoreText,
        summary: s.summary,
        highlights: s.highlights,
        source: s.source,
      })),
      leaderboard,
      recentChat,
    };
    snapshotCache.set(matchId, { ts: Date.now(), data });
    return data;
  })();

  if (!bypassCache) {
    snapshotInFlight.set(matchId, work);
  }
  try {
    return await work;
  } finally {
    snapshotInFlight.delete(matchId);
  }
}

export async function getGroundedContextForMatch(matchId) {
  const match = await Match.findById(matchId).lean();
  if (!match) return null;

  const [roundBalls, summaries] = await Promise.all([
    Ball.find({ matchId, round: match.round }).sort({ seq: 1 }).lean(),
    InningsSummary.find({ matchId, round: match.round }).sort({ innings: 1 }).lean(),
  ]);

  return buildGroundedMatchContext(match, roundBalls, summaries);
}

async function pruneOldMatchData(matchId, currentRound, lastSeq) {
  try {
    // Keep last N balls so MongoDB Atlas free tier (512 MB) never fills up while running 24/7 forever.
    // seq remains strictly monotonic; recent reconnect windows stay completely intact.
    const cutoffSeq = lastSeq - config.maxStoredBallsPerMatch;
    if (cutoffSeq > 0) {
      await Ball.deleteMany({
        matchId,
        seq: { $lte: cutoffSeq },
        round: { $lt: currentRound },
      });
    }
    const minRoundToKeep = Math.max(1, currentRound - 15);
    await InningsSummary.deleteMany({
      matchId,
      round: { $lt: minRoundToKeep },
    });
    const staleChats = await ChatMessage.find({ matchId })
      .sort({ createdAt: -1 })
      .skip(500)
      .select("_id")
      .lean();
    if (staleChats.length > 0) {
      await ChatMessage.deleteMany({ _id: { $in: staleChats.map((c) => c._id) } });
    }
  } catch (err) {
    console.warn("[matchService] prune warning:", err.message);
  }
}

async function startNextRound(matchId) {
  const updated = await Match.findOneAndUpdate(
    { _id: matchId },
    {
      $inc: { round: 1 },
      $set: { status: "live", resultText: "", breakEndsAt: null },
    },
    { new: true }
  ).lean();

  if (!updated) return null;
  invalidateMatchSnapshotCache(matchId);
  void pruneOldMatchData(matchId, updated.round, updated.lastSeq);
  const scorecard = computeMatchScorecard(updated, []);

  await publishMatchEvent(matchId, {
    type: "match_status",
    matchId,
    round: updated.round,
    status: "live",
    message: `New match round #${updated.round} started — ${updated.teams.a.code} batting first!`,
    scorecard,
    summaries: [],
    openPrediction: scorecard.openPrediction,
  });

  return updated;
}

async function triggerAsyncCommentary(ball, scoreLine) {
  try {
    // Save Gemini API quota on forever-live deployments when nobody is watching the room.
    const hasViewers = getConnectedClientCount(ball.matchId) > 0;
    const result = hasViewers
      ? await generateBallCommentary(ball, scoreLine)
      : { text: buildFallbackCommentary(ball), source: "fallback" };
    await Ball.updateOne(
      { matchId: ball.matchId, seq: ball.seq },
      { $set: { commentary: result.text, commentarySource: result.source } }
    );
    await publishMatchEvent(ball.matchId, {
      type: "commentary",
      matchId: ball.matchId,
      round: ball.round,
      seq: ball.seq,
      commentary: result.text,
      commentarySource: result.source,
    });
  } catch (err) {
    console.warn("[matchService] commentary async error:", err.message);
  }
}

async function triggerAsyncInningsSummary(matchId, round, inningsNum, inningsState) {
  try {
    const exists = await InningsSummary.exists({ matchId, round, innings: inningsNum });
    if (exists) return;

    const generated = await generateInningsSummary(inningsState, inningsNum);
    await InningsSummary.create({
      matchId,
      round,
      innings: inningsNum,
      battingTeam: inningsState.battingTeam,
      scoreText: inningsState.scoreText,
      summary: generated.summary,
      highlights: generated.highlights,
      source: generated.source,
    });

    await publishMatchEvent(matchId, {
      type: "innings_summary",
      matchId,
      round,
      innings: inningsNum,
      battingTeam: inningsState.battingTeam,
      scoreText: inningsState.scoreText,
      summary: generated.summary,
      highlights: generated.highlights,
      source: generated.source,
    });
  } catch (err) {
    // Ignore duplicate key error when two events finish the same innings
    if (err.code !== 11000) {
      console.warn("[matchService] innings summary error:", err.message);
    }
  }
}

/**
 * Bowls and persists ONE ball, broadcasts it IMMEDIATELY over WS/Redis (<50ms),
 * then asynchronously triggers AI commentary, wicket push, prediction scoring, and G2 summary.
 */
export async function recordNextBall(matchId, { forcedOutcome = null, fromSimulator = false } = {}) {
  return withMatchLock(matchId, async () => {
    let match = await Match.findById(matchId).lean();
    if (!match) {
      const err = new Error("Match not found");
      err.status = 404;
      throw err;
    }

    // Handle break/completed transitions smoothly so `demo` loops forever
    const now = Date.now();
    if (fromSimulator && match.breakEndsAt && new Date(match.breakEndsAt).getTime() > now) {
      return { skipped: true, reason: "break" };
    }

    if (match.status === "completed") {
      match = await startNextRound(matchId);
    } else if (match.status === "innings_break") {
      match = await Match.findByIdAndUpdate(
        matchId,
        { $set: { status: "live", breakEndsAt: null } },
        { new: true }
      ).lean();
    }

    const roundBalls = await Ball.find({ matchId, round: match.round })
      .sort({ seq: 1 })
      .lean();

    const inn1Balls = roundBalls.filter((b) => b.innings === 1);
    const inn1State = computeInningsState(inn1Balls, {
      battingTeam: match.teams.a.code,
      bowlingTeam: match.teams.b.code,
      oversPerInnings: match.oversPerInnings,
      target: null,
    });

    const innings = inn1State.isComplete ? 2 : 1;
    const activeBalls = innings === 1 ? inn1Balls : roundBalls.filter((b) => b.innings === 2);
    const battingTeamObj = innings === 1 ? match.teams.a : match.teams.b;
    const bowlingTeamObj = innings === 1 ? match.teams.b : match.teams.a;

    // Atomic monotonic sequence increment (NEVER resets across loops!)
    const seqDoc = await Match.findOneAndUpdate(
      { _id: matchId },
      { $inc: { lastSeq: 1 } },
      { new: true }
    ).lean();
    const seq = seqDoc.lastSeq;

    const actors = getNextDeliveryActors(activeBalls, battingTeamObj, bowlingTeamObj);

    const draft = buildSimulatedDelivery({
      matchId,
      round: match.round,
      seq,
      innings,
      battingTeam: battingTeamObj.code,
      bowlingTeam: bowlingTeamObj.code,
      batter: actors.striker,
      nonStriker: actors.nonStriker,
      bowler: actors.bowler,
      legalBallsSoFar: actors.legalBallsSoFar,
      forcedOutcome,
    });

    const savedDoc = await Ball.create(draft);
    const ball = formatBallDoc(savedDoc);

    const updatedRoundBalls = [...roundBalls, savedDoc.toObject()];
    const scorecard = computeMatchScorecard(seqDoc, updatedRoundBalls);
    const activeInningsAfter = innings === 1 ? scorecard.innings1 : scorecard.innings2;

    // 1. CRITICAL PATH: broadcast ball immediately over WS/Redis BEFORE any AI call!
    invalidateMatchSnapshotCache(matchId);
    await publishMatchEvent(matchId, {
      type: "ball",
      matchId,
      round: match.round,
      seq: ball.seq,
      ball,
      scorecard,
    });

    // 2. Check if this over finished (6th legal ball or innings ended early)
    const overSummary = activeInningsAfter.overSummaries.find((o) => o.over === ball.over);
    const overCompleted =
      (ball.isLegal && ball.legalBallInOver === 6) || activeInningsAfter.isComplete;

    if (overCompleted && overSummary) {
      const scored = await scoreCompletedOver({
        matchId,
        round: match.round,
        innings,
        over: ball.over,
        actualRuns: overSummary.runs,
      });

      const leaderboard = await getLeaderboard(matchId, 25);
      await publishMatchEvent(matchId, {
        type: "leaderboard",
        matchId,
        round: match.round,
        resolvedOver: {
          innings,
          over: ball.over,
          actualRuns: overSummary.runs,
          actualBucket: overSummary.bucket,
          scoredCount: scored.scoredCount,
        },
        leaderboard,
      });
    }

    // 3. Check innings break / match completion transitions
    if (innings === 1 && scorecard.innings1.isComplete) {
      await Match.updateOne(
        { _id: matchId },
        {
          $set: {
            status: "innings_break",
            breakEndsAt: new Date(Date.now() + config.demoBreakMs),
          },
        }
      );
      await publishMatchEvent(matchId, {
        type: "match_status",
        matchId,
        round: match.round,
        status: "innings_break",
        message: `Innings break! ${match.teams.b.name} needs ${scorecard.target} runs in ${match.oversPerInnings} overs.`,
        scorecard,
        openPrediction: { innings: 2, over: 1 },
      });
      // Fire G2 AI innings summary in the background
      void triggerAsyncInningsSummary(matchId, match.round, 1, scorecard.innings1);
    } else if (innings === 2 && scorecard.innings2.isComplete) {
      await Match.updateOne(
        { _id: matchId },
        {
          $set: {
            status: "completed",
            resultText: scorecard.resultText,
            breakEndsAt: new Date(Date.now() + config.demoBreakMs),
          },
        }
      );
      await publishMatchEvent(matchId, {
        type: "match_status",
        matchId,
        round: match.round,
        status: "completed",
        message: `${scorecard.resultText} — next match round starting shortly!`,
        scorecard,
        openPrediction: null,
      });
      // Fire G2 AI innings summary for innings 2 in the background
      void triggerAsyncInningsSummary(matchId, match.round, 2, scorecard.innings2);
    }

    // 4. Fire non-blocking AI commentary & wicket push notification in the background
    void triggerAsyncCommentary(ball, scorecard.summaryLine);
    if (ball.isWicket) {
      void sendWicketPush({
        matchId,
        title: `WICKET! ${scorecard.summaryLine}`,
        body: `${ball.dismissedBatter || ball.batter} out (${ball.wicketType.replace("_", " ")}) off ${ball.bowler}`,
        url: "/",
      });
    }

    return { skipped: false, ball, scorecard };
  });
}

export async function setSimulatorPaused(matchId, paused) {
  const updated = await Match.findByIdAndUpdate(
    matchId,
    { $set: { simulatorPaused: Boolean(paused) } },
    { new: true }
  ).lean();
  if (!updated) return null;
  await publishMatchEvent(matchId, {
    type: "simulator_state",
    matchId,
    paused: Boolean(paused),
  });
  return updated;
}

export async function forceResetRound(matchId) {
  return withMatchLock(matchId, () => startNextRound(matchId));
}

// ---------- Always-live demo simulator with Redis leader election (G1) ----------
const LEADER_KEY = "krikbuzz:sim:leader";
let simTimer = null;
let ticking = false;
let leaderValidUntil = 0;

export function startDemoSimulator() {
  if (!config.simulatorEnabled) {
    console.log("[sim] Demo simulator disabled via SIMULATOR_ENABLED=false");
    return;
  }

  console.log(
    `[sim] Demo simulator armed on ${config.instanceId} (interval ${config.simulatorIntervalMs}ms)`
  );

  simTimer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      const now = Date.now();
      if (!config.singleInstance && now >= leaderValidUntil) {
        const leaseTtlMs = 20_000;
        const isLeader = await acquireOrRenewLease(
          LEADER_KEY,
          config.instanceId,
          leaseTtlMs
        );
        if (!isLeader) {
          leaderValidUntil = 0;
          return;
        }
        // Renew halfway through TTL to drastically reduce Redis eval commands on free tiers
        leaderValidUntil = now + 9_000;
      }

      const demo = await Match.findById("demo").select("simulatorPaused").lean();
      if (!demo || demo.simulatorPaused) return;

      await recordNextBall("demo", { fromSimulator: true });
    } catch (err) {
      console.error("[sim] Tick error:", err.message);
    } finally {
      ticking = false;
    }
  }, config.simulatorIntervalMs);
}

export async function stopDemoSimulator() {
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
  await releaseLease(LEADER_KEY, config.instanceId);
}
