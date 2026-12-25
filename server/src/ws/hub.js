import { WebSocket, WebSocketServer } from "ws";
import { config } from "../config.js";
import { Ball } from "../models/Ball.js";
import { Match } from "../models/Match.js";
import { publishChannel, subscribeChannel } from "../redis.js";

// Map<matchId, Set<ClientEntry>>
const matchRooms = new Map();
const subscribedMatchIds = new Set();
const matchExistsCache = new Map(); // Avoid 50 concurrent Match.exists() DB RTTs on bursts

let wss = null;
let snapshotProvider = null;

async function isValidMatchId(matchId) {
  const now = Date.now();
  const cached = matchExistsCache.get(matchId);
  if (cached && now - cached.ts < 30_000) return cached.exists;
  const exists = Boolean(await Match.exists({ _id: matchId }));
  matchExistsCache.set(matchId, { ts: now, exists });
  return exists;
}

function eventChannel(matchId) {
  return `krikbuzz:events:${matchId}`;
}

export function setSnapshotProvider(fn) {
  snapshotProvider = fn;
}

export function getConnectedClientCount(matchId = null) {
  if (matchId) return matchRooms.get(matchId)?.size || 0;
  let total = 0;
  for (const room of matchRooms.values()) total += room.size;
  return total;
}

async function ensureSubscribed(matchId) {
  if (subscribedMatchIds.has(matchId)) return;
  subscribedMatchIds.add(matchId);

  await subscribeChannel(eventChannel(matchId), (raw) => {
    const room = matchRooms.get(matchId);
    if (!room || room.size === 0) return;

    let meta = null;
    try {
      const parsed = JSON.parse(raw);
      meta = { type: parsed.type, seq: parsed.seq };
    } catch {
      return;
    }

    // Fan-out pre-serialized JSON string to every socket in this match room
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.state === "buffering") {
        // Hold live events until DB replay completes (eliminates missed-ball race condition)
        client.buffer.push({ raw, meta });
        continue;
      }

      if (meta.type === "ball" && Number.isInteger(meta.seq)) {
        if (meta.seq <= client.lastSentSeq) continue; // Dedup guard
        client.lastSentSeq = meta.seq;
      }

      try {
        client.ws.send(raw);
      } catch {
        // Ignore write error; heartbeat/close cleanup removes socket
      }
    }
  });
}

export async function publishMatchEvent(matchId, eventObj) {
  await ensureSubscribed(matchId);
  await publishChannel(eventChannel(matchId), eventObj);
}

function serializeBallDoc(doc) {
  return {
    id: doc._id?.toString?.() || undefined,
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

export function attachWebSocketHub(httpServer) {
  wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (url.pathname !== "/ws") {
        socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on("connection", async (ws, _req, url) => {
    const matchId = (url.searchParams.get("matchId") || "demo").trim() || "demo";
    const sinceParam = url.searchParams.get("since");
    const hasSince = sinceParam !== null && sinceParam !== "";
    const sinceSeq = hasSince ? Number.parseInt(sinceParam, 10) : null;

    if (hasSince && (Number.isNaN(sinceSeq) || sinceSeq < 0)) {
      ws.send(JSON.stringify({ type: "error", message: "Invalid 'since' query parameter" }));
      ws.close(1008, "Invalid since");
      return;
    }

    // 1. Validate match exists (cached 30s to avoid DB stampede on 50+ simultaneous connects)
    const exists = await isValidMatchId(matchId);
    if (!exists) {
      ws.send(JSON.stringify({ type: "error", message: `Match '${matchId}' not found` }));
      ws.close(1008, "Match not found");
      return;
    }

    await ensureSubscribed(matchId);

    // 2. SUBSCRIBE & BUFFER FIRST (before querying MongoDB) to eliminate reconnect race conditions
    const client = {
      ws,
      matchId,
      state: "buffering",
      buffer: [],
      lastSentSeq: hasSince ? sinceSeq : 0,
      isAlive: true,
    };

    let room = matchRooms.get(matchId);
    if (!room) {
      room = new Set();
      matchRooms.set(matchId, room);
    }
    room.add(client);

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("close", () => {
      room.delete(client);
      if (room.size === 0) matchRooms.delete(matchId);
    });

    ws.on("error", () => {
      room.delete(client);
      if (room.size === 0) matchRooms.delete(matchId);
    });

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === "ping" && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "pong", ts: Date.now(), instanceId: config.instanceId }));
        }
      } catch {
        // ignore malformed client messages
      }
    });

    try {
      // 3. Send initial snapshot so UI renders immediately
      if (snapshotProvider) {
        const snapshot = await snapshotProvider(matchId);
        if (ws.readyState === WebSocket.OPEN && snapshot) {
          if (!hasSince) {
            client.lastSentSeq = snapshot.match?.lastSeq || 0;
          }
          ws.send(
            JSON.stringify({
              type: "snapshot",
              matchId,
              instanceId: config.instanceId,
              ...snapshot,
            })
          );
        }
      }

      // 4. Replay every missed ball strictly after `since`, ordered ascending by `seq`
      if (hasSince && ws.readyState === WebSocket.OPEN) {
        const missedBalls = await Ball.find({
          matchId,
          seq: { $gt: sinceSeq },
        })
          .sort({ seq: 1 })
          .limit(500)
          .lean();

        for (const ballDoc of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          const ball = serializeBallDoc(ballDoc);
          ws.send(
            JSON.stringify({
              type: "ball",
              matchId,
              round: ball.round,
              seq: ball.seq,
              replayed: true,
              ball,
            })
          );
          if (ball.seq > client.lastSentSeq) {
            client.lastSentSeq = ball.seq;
          }
        }
      }

      // 5. Flush live events buffered during replay, deduplicating any ball with seq <= lastSentSeq
      for (const queued of client.buffer) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (queued.meta.type === "ball" && Number.isInteger(queued.meta.seq)) {
          if (queued.meta.seq <= client.lastSentSeq) continue;
          client.lastSentSeq = queued.meta.seq;
        }
        ws.send(queued.raw);
      }

      client.buffer = [];
      client.state = "live";
    } catch (err) {
      console.error("[ws] Replay setup error:", err);
      client.buffer = [];
      client.state = "live";
    }
  });

  // Heartbeat every 30s to clean up half-open mobile connections
  const heartbeat = setInterval(() => {
    for (const room of matchRooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          room.delete(client);
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          room.delete(client);
        }
      }
    }
  }, 30_000);
  heartbeat.unref();

  console.log(`[ws] Hub attached at /ws (instance ${config.instanceId})`);
  return wss;
}

export async function closeWebSocketHub() {
  if (!wss) return;
  for (const room of matchRooms.values()) {
    for (const client of room) {
      try {
        client.ws.close(1001, "Server shutting down");
      } catch {
        // ignore
      }
    }
    room.clear();
  }
  matchRooms.clear();
  await new Promise((resolve) => wss.close(() => resolve()));
}
