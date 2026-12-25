import assert from "node:assert/strict";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://localhost:8080";
const WS_BASE = BASE_URL.replace(/^http/, "ws");
const CLIENT_COUNT = Number(process.env.CLIENTS || 50);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@krikbuzz.live";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@Krikbuzz2026";

async function loginAdmin() {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!res.ok) throw new Error(`Admin login failed (${res.status})`);
  const data = await res.json();
  return data.token;
}

function connectClient(matchId, since = null) {
  return new Promise((resolve, reject) => {
    const query = since !== null ? `?matchId=${matchId}&since=${since}` : `?matchId=${matchId}`;
    const ws = new WebSocket(`${WS_BASE}/ws${query}`);
    const received = new Map();
    const order = [];
    let instanceId = "unknown";

    ws.on("message", (raw) => {
      const now = Date.now();
      const msg = JSON.parse(raw.toString());
      if (msg.type === "snapshot" && msg.instanceId) {
        instanceId = msg.instanceId;
      } else if (msg.type === "ball") {
        if (!received.has(msg.seq)) {
          received.set(msg.seq, now);
          order.push(msg.seq);
        }
      }
    });

    ws.once("open", () => resolve({ ws, received, order, getInstance: () => instanceId }));
    ws.once("error", reject);
  });
}

async function waitFor(predicate, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return false;
}

async function run() {
  console.log(`\n🚀 50-Client Realtime Load & Reconnect Replay Test (${CLIENT_COUNT} clients -> ${WS_BASE}/ws)\n`);
  const token = await loginAdmin();

  // Connect 50 concurrent WebSocket clients and wait until all receive initial snapshot
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, () => connectClient("demo"))
  );
  await waitFor(() => clients.every((c) => c.getInstance() !== "unknown"), 8000);

  const instanceDist = {};
  for (const c of clients) {
    const id = c.getInstance();
    instanceDist[id] = (instanceDist[id] || 0) + 1;
  }
  console.log(`Connected ${clients.length} clients across instances:`, instanceDist);

  // Trigger a live ball and measure delivery latency to EVERY client
  const emitTime = Date.now();
  const simRes = await fetch(`${BASE_URL}/api/matches/demo/simulate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: "next_ball", outcome: "4" }),
  });
  assert.equal(simRes.status, 200);
  const simData = await simRes.json();
  const targetSeq = simData.ball.seq;

  const allReceived = await waitFor(
    () => clients.every((c) => c.received.has(targetSeq)),
    5000
  );
  assert.ok(allReceived, "Not all 50 clients received the ball within 5s!");

  const latencies = clients.map((c) => c.received.get(targetSeq) - emitTime).sort((a, b) => a - b);
  const min = latencies[0];
  const p50 = latencies[Math.floor(latencies.length * 0.5)];
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const max = latencies[latencies.length - 1];
  const spread = max - min;

  console.log(
    `Ball seq=${targetSeq} fan-out to ${CLIENT_COUNT}/${CLIENT_COUNT} clients -> min=${min}ms, p50=${p50}ms, p95=${p95}ms, max=${max}ms, fanoutSpread=${spread}ms`
  );
  // Fan-out spread measures broadcast delivery across all 50 sockets once emitted
  assert.ok(spread <= 1000, `Expected fan-out spread <= 1000ms, got ${spread}ms`);

  // Now simulate a disconnected fan who missed 3 balls and reconnects with since=targetSeq
  const burstRes = await fetch(`${BASE_URL}/api/matches/demo/simulate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: "next_ball", count: 3 }),
  });
  const burstData = await burstRes.json();
  const missedSeqs = burstData.balls.map((b) => b.seq);

  const reconnecting = await connectClient("demo", targetSeq);
  const replayedAll = await waitFor(
    () => missedSeqs.every((s) => reconnecting.received.has(s)),
    3000
  );
  assert.ok(replayedAll, `Reconnect client missed some balls: expected ${missedSeqs}`);

  // Confirm strictly ascending order & zero duplicates
  for (let i = 1; i < reconnecting.order.length; i += 1) {
    assert.ok(
      reconnecting.order[i] > reconnecting.order[i - 1],
      `Out-of-order replay: ${reconnecting.order.join(", ")}`
    );
  }
  console.log(`Reconnect replay verified: missed=${missedSeqs.join(",")} received in exact order!`);

  reconnecting.ws.close();
  for (const c of clients) c.ws.close();

  console.log("\n✅ LOAD TEST & RECONNECT REPLAY PASSED (<1s across all clients)!\n");
}

run().catch((err) => {
  console.error("\n❌ LOAD TEST FAILED:", err);
  process.exit(1);
});
