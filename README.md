# Krikbuzz Live 🏏

A real-time, mobile-first AI cricket match centre built with **MERN (MongoDB, Express, React, Node.js)**, **native WebSockets (`ws`)**, **Redis pub/sub** (dual-instance scaling), and **Gemini (`@google/genai` Interactions API)**.

Built for the **AccioJob India AI Open — Round 2**.

---

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design doc, replay sequence diagram, anti-hallucination layers, security model, and 100k-fan scaling breakdown.

```mermaid
flowchart LR
  C["React PWA Client\n(Mobile-First + Voice + Push)"] -->|"HTTP /api/* & WS /ws"| N["Nginx LB (:8080)"]
  N --> A1["API + WS Hub\napi-1"]
  N --> A2["API + WS Hub\napi-2"]
  A1 <-->|"Pub/Sub & Sim Leader Lease\n& Sliding Rate Limit"| R["Redis 7"]
  A2 <-->|"Pub/Sub & Sim Leader Lease\n& Sliding Rate Limit"| R
  A1 --> M["MongoDB 8\n(unique indexes & seq)"]
  A2 --> M
  A1 -.->|"Async Non-Blocking"| G["Gemini API\n(commentary, Q&A, mod, summary)"]
  A2 -.->|"Async Non-Blocking"| G
```

### Features Covered
- **Mandatory (M1–M7):** JWT auth + server-enforced `fan`/`admin` roles, monotonic `seq` ball storage + legal-ball-only scorecard, `< 1s` native WebSocket fan-out with race-free reconnect replay, locked over-by-over predictions (`10` exact / `3` adjacent) + live leaderboard, rate-limited (`5 msg / 10s` → `429`) & AI-moderated chat (`422`), non-blocking ball commentary + grounded "Ask the match" with numeric verification & refusal guardrails, responsive accessible mobile-first UI.
- **Good to Have (G1–G2):** 2-instance WS hub horizontally scaled with Redis pub/sub + distributed simulator leader election (`api-1` & `api-2` behind Nginx), AI innings summary with 3 highlights at innings end.
- **Bonus (+30):** Web Push wicket notifications (VAPID), Offline PWA scorecard (Workbox SW + `localStorage` snapshot cache), Voice "Ask the match" (Web Speech API input + spoken replies).

---

## Quick Start (Docker — Full G1 Dual-Instance Stack)

1. Copy `.env.example` to `.env` and optionally add your free **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey):
   ```bash
   cp .env.example .env
   ```
   *(Works out of the box without a key using transparent deterministic fallbacks; switches automatically to Gemini once `GEMINI_API_KEY` is set.)*

2. Launch MongoDB, Redis, `api-1`, `api-2`, React PWA `web`, and Nginx LB:
   ```bash
   docker compose up --build
   ```

3. Open **http://localhost:8080** (single origin serving `/`, `/api/*`, and `/ws`).

Default seeded admin credentials (override via `.env`):
- **Email:** `admin@krikbuzz.live`
- **Password:** `Admin@Krikbuzz2026`

---

## Local Development (Without Building Docker Images)

Start MongoDB & Redis (e.g., `docker compose up mongo redis`), then:

```bash
npm run install:all
npm run dev:server   # API + WS hub at http://localhost:4000
npm run dev:client   # Vite PWA dev server at http://localhost:5173
```

---

## Required API & WebSocket Contract

| Method / Path | Auth | Behavior |
|---|---|---|
| `GET /api/health` | Public | `{ "status": "ok", instanceId, redis, gemini, wsClients }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (forces `role: "fan"`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET /api/matches` | Public | Lists matches including always-live `demo` |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly after `seq`, ascending |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Sends `snapshot`, replays missed `type: "ball"` messages in ascending `seq` order, then streams live balls |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); `409` if locked or duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`; `429` if > 5 msg / 10s, `422` if abusive |
| `POST /api/matches/:id/ask` | Public | `{ question }` → `{ answer, grounded, refused, source }` |
| `POST /api/matches/:id/simulate` | Admin only | `401` unauth, `403` fan, `200` admin (optional `{ action, outcome, count }`) |

---

## Verification & Load Testing

```bash
# 1. Pure unit tests (cricket engine, legal overs, predictions, AI guardrails, moderation)
npm run test:unit

# 2. Full API + WebSocket contract suite against live stack
BASE_URL=http://localhost:8080 npm run test:contract

# 3. 50-concurrent-WS-client <1s fan-out + reconnect replay test
BASE_URL=http://localhost:8080 npm run test:load
```

---

## Walkthrough Prep Cheat Sheet

### 1. How does a reconnecting fan get every missed ball without gaps or duplicates?
In [`server/src/ws/hub.js`](server/src/ws/hub.js), the server follows the **subscribe-and-buffer** pattern:
1. As soon as `/ws?matchId=demo&since=<seq>` connects, the socket is registered in the match room in `state = "buffering"` *before* querying MongoDB.
2. Live balls arriving from Redis pub/sub during the DB query are queued in `client.buffer`.
3. MongoDB returns missed balls using the unique compound index `{ matchId: 1, seq: 1 }` with `{ seq: { $gt: since } }` sorted ascending.
4. Those missed balls are sent in order while advancing `client.lastSentSeq`.
5. `client.buffer` is flushed, skipping any ball with `seq <= lastSentSeq` (deduplication), and the socket flips to `state = "live"`.
6. Even when the `demo` match loops to a new `round`, `match.lastSeq` increments monotonically forever via atomic `$inc`.

### 2. How do you stop the AI from inventing stats?
Three-layer defense in [`server/src/engine/cricket.js`](server/src/engine/cricket.js) and [`server/src/services/aiService.js`](server/src/services/aiService.js):
1. **Deterministic code aggregation:** Totals, run rates, strike rates, bowling economies, top scorer, extras, and fall of wickets are computed in code — Gemini never does math on raw deliveries.
2. **Strict grounding & refusal prompt:** Structured JSON context (`MATCH_DATA`) + out-of-scope pre-filter refuses historical, weather, career, or prediction queries.
3. **Post-generation numeric verifier (`verifyAnswerGrounding`):** Every numeric claim in Gemini's reply is checked against numbers actually present in `MATCH_DATA`. Any ungrounded number is blocked and replaced with a verified deterministic response.

### 3. What breaks first at 100,000 fans?
- **Single-process WS memory/CPU & FD limits** → Solved horizontally via Redis pub/sub (`G1`) + stateless WS gateway pods behind Nginx/Envoy, plus pre-serialized JSON payloads (one `JSON.stringify` per ball, fanned out across 100k sockets).
- **Thundering-herd reconnect storms hitting MongoDB** → Client uses exponential backoff + jitter; next step is serving recent replay windows (`last 200 balls`) from a Redis Stream / ring buffer so reconnecting fans never hit the primary DB.
- **Per-user AI calls & chat broadcast O(N²)** → Ball commentary and innings summaries run **once per event** asynchronously and fan out to all 100k fans. Chat can move to sampled/slow-mode shards or dedicated pub/sub topics under peak load.
- **Database contention** → Route reads (`GET /matches`, `GET /balls`) to read replicas and cache hot scorecards/leaderboards in Redis.
