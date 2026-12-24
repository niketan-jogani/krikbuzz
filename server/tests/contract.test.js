import assert from "node:assert/strict";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://localhost:8080";
const WS_BASE = BASE_URL.replace(/^http/, "ws");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@krikbuzz.live";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@Krikbuzz2026";

async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, headers: res.headers };
}

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on("message", (raw) => {
      try {
        messages.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });
    ws.once("open", () => resolve({ ws, messages }));
    ws.once("error", reject);
  });
}

async function waitFor(predicate, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

async function run() {
  console.log(`\nRunning Krikbuzz Live contract suite against ${BASE_URL}\n`);

  // 1. Health
  const health = await api("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.status, "ok");
  console.log("✔ GET /api/health -> ok", `(instance: ${health.json.instanceId || "?"})`);

  // 2. Auth signup + role escalation guard + login
  const uniq = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const fanEmail = `fan-${uniq}@test.local`;
  const signup = await api("/api/auth/signup", {
    method: "POST",
    body: { email: fanEmail, password: "Password123!", name: "Test Fan", role: "admin" },
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.json.token);
  assert.equal(signup.json.user.role, "fan", "Public signup MUST force role=fan");
  const fanToken = signup.json.token;

  const login = await api("/api/auth/login", {
    method: "POST",
    body: { email: fanEmail, password: "Password123!" },
  });
  assert.equal(login.status, 200);
  assert.ok(login.json.token);

  const adminLogin = await api("/api/auth/login", {
    method: "POST",
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.json.user.role, "admin");
  const adminToken = adminLogin.json.token;
  console.log("✔ Auth signup, login, and server-side role enforcement passed");

  // 3. Simulate authorization check (401 unauth, 403 fan, 200 admin)
  const simUnauth = await api("/api/matches/demo/simulate", { method: "POST" });
  assert.equal(simUnauth.status, 401);
  const simFan = await api("/api/matches/demo/simulate", { method: "POST", token: fanToken });
  assert.equal(simFan.status, 403);
  const simAdmin = await api("/api/matches/demo/simulate", {
    method: "POST",
    token: adminToken,
    body: { action: "next_ball", outcome: "4" },
  });
  assert.equal(simAdmin.status, 200);
  const anchorSeq = simAdmin.json.ball.seq;
  console.log(`✔ Admin-only /simulate enforced (401 / 403 / 200, seq=${anchorSeq})`);

  // 4. GET /api/matches and /balls?since=<seq>
  const matches = await api("/api/matches");
  assert.equal(matches.status, 200);
  assert.ok(matches.json.matches.some((m) => m.id === "demo"));

  const prevSeq = Math.max(0, anchorSeq - 1);
  const ballsResp = await api(`/api/matches/demo/balls?since=${prevSeq}`);
  assert.equal(ballsResp.status, 200);
  assert.ok(Array.isArray(ballsResp.json.balls));
  assert.ok(ballsResp.json.balls.some((b) => b.seq === anchorSeq));
  for (let i = 1; i < ballsResp.json.balls.length; i += 1) {
    assert.ok(ballsResp.json.balls[i].seq > ballsResp.json.balls[i - 1].seq);
  }
  console.log(`✔ GET /api/matches and /balls?since=${prevSeq} ordered ascending`);

  // 5. WebSocket replay + live ball test
  const replaySince = Math.max(0, anchorSeq - 1);
  const { ws, messages } = await openWs(`${WS_BASE}/ws?matchId=demo&since=${replaySince}`);

  const gotReplay = await waitFor(() =>
    messages.some((m) => m.type === "ball" && m.seq === anchorSeq)
  );
  assert.ok(gotReplay, "WS should replay missed ball after since");

  const liveSim = await api("/api/matches/demo/simulate", {
    method: "POST",
    token: adminToken,
    body: { action: "next_ball", outcome: "6" },
  });
  const liveSeq = liveSim.json.ball.seq;

  const gotLive = await waitFor(() =>
    messages.some((m) => m.type === "ball" && m.seq === liveSeq)
  );
  assert.ok(gotLive, "WS should stream subsequent live ball");

  const ballMsgs = messages.filter((m) => m.type === "ball");
  for (let i = 1; i < ballMsgs.length; i += 1) {
    assert.ok(
      ballMsgs[i].seq > ballMsgs[i - 1].seq,
      `Expected strictly increasing seq, got ${ballMsgs[i - 1].seq} -> ${ballMsgs[i].seq}`
    );
  }
  ws.close();
  console.log("✔ WS /ws?matchId=demo&since=<seq> replayed in order before live balls");

  // 6. Predictions: open prediction, duplicate rejection, locked over rejection, leaderboard
  const demoMatch = (await api("/api/matches")).json.matches.find((m) => m.id === "demo");
  if (demoMatch.openPrediction) {
    const target = demoMatch.openPrediction;
    const p1 = await api("/api/matches/demo/predictions", {
      method: "POST",
      token: fanToken,
      body: { innings: target.innings, over: target.over, bucket: "6-10" },
    });
    assert.equal(p1.status, 201);

    const pDup = await api("/api/matches/demo/predictions", {
      method: "POST",
      token: fanToken,
      body: { innings: target.innings, over: target.over, bucket: "0-5" },
    });
    assert.equal(pDup.status, 409, "Duplicate prediction must return 409");
    console.log(`✔ Predictions accepted for (${target.innings}.${target.over}) and duplicate blocked (409)`);
  } else {
    console.log("ℹ Skipped open prediction submit (final over already started)");
  }

  // Test locked over (over 1 of innings 1 already has balls after anchorSeq)
  const pLocked = await api("/api/matches/demo/predictions", {
    method: "POST",
    token: fanToken,
    body: { innings: 1, over: 1, bucket: "0-5" },
  });
  assert.equal(pLocked.status, 409, "Started over prediction must be locked (409)");

  const lb = await api("/api/matches/demo/leaderboard");
  assert.equal(lb.status, 200);
  assert.ok(Array.isArray(lb.json.leaderboard));
  console.log("✔ Locked over rejected (409) & GET /leaderboard ok");

  // 7. Chat moderation (422) + rate limit (5 per 10s -> 429)
  const chatAbuse = await api("/api/matches/demo/chat", {
    method: "POST",
    token: fanToken,
    body: { text: "fuck you idiot" },
  });
  assert.equal(chatAbuse.status, 422, "Abusive message must return HTTP 422");

  // Note: abuse message still counts in rate limit bucket (1/5 used). Use a fresh fan for clean 5+1 test.
  const rlEmail = `rl-${uniq}@test.local`;
  const rlSignup = await api("/api/auth/signup", {
    method: "POST",
    body: { email: rlEmail, password: "Password123!", name: "Speed Fan" },
  });
  const rlToken = rlSignup.json.token;

  for (let i = 1; i <= 5; i += 1) {
    const okMsg = await api("/api/matches/demo/chat", {
      method: "POST",
      token: rlToken,
      body: { text: `Great shot number ${i}!` },
    });
    assert.equal(okMsg.status, 201, `Expected message ${i} to succeed`);
  }
  const sixthMsg = await api("/api/matches/demo/chat", {
    method: "POST",
    token: rlToken,
    body: { text: "Sixth message too fast" },
  });
  assert.equal(sixthMsg.status, 429, "6th message within 10s must return HTTP 429");
  console.log("✔ Chat AI moderation (422) and rate limit (5/10s -> 429) passed");

  // 8. Ask the match (grounded stat + refusal)
  const askOk = await api("/api/matches/demo/ask", {
    method: "POST",
    body: { question: "Who is the top scorer?" },
  });
  assert.equal(askOk.status, 200);
  assert.ok(typeof askOk.json.answer === "string" && askOk.json.answer.length > 5);

  const askRefuse = await api("/api/matches/demo/ask", {
    method: "POST",
    body: { question: "Who won the 2011 World Cup?" },
  });
  assert.equal(askRefuse.status, 200);
  assert.equal(askRefuse.json.refused, true, "Out-of-scope question must be refused");
  console.log("✔ POST /api/matches/demo/ask grounded + out-of-scope refusal passed");

  console.log("\n🎉 ALL CONTRACT CHECKS PASSED!\n");
}

run().catch((err) => {
  console.error("\n❌ CONTRACT TEST FAILED:", err);
  process.exit(1);
});
