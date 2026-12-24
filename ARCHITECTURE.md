# Krikbuzz Live — Architecture

Krikbuzz Live is a real-time cricket match centre engineered around three non-negotiable guarantees: **sub-second live fan-out**, **zero missed balls on reconnect**, and **strictly grounded AI outputs**.

---

## 1. System Topology

### Multi-Instance Production / Docker (`G1`)
```mermaid
flowchart LR
  U["React PWA Client\n(Mobile-first, Voice, Web Push)"] -->|"HTTPS /api/* & WSS /ws"| LB["Nginx Load Balancer\n(least_conn + WS Upgrade)"]
  LB --> A1["API + WS Hub\n(api-1)"]
  LB --> A2["API + WS Hub\n(api-2)"]
  A1 <-->|"Pub/Sub · Sim Lease\nRate Limit · VAPID Keys"| R["Redis 7"]
  A2 <-->|"Pub/Sub · Sim Lease\nRate Limit · VAPID Keys"| R
  A1 --> M["MongoDB 8\n(Unique Indexes + Monotonic seq)"]
  A2 --> M
  A1 -.->|"Async Non-Blocking"| G["Gemini API\n(@google/genai Interactions API)"]
  A2 -.->|"Async Non-Blocking"| G
```

- **Single-Origin Deployment:** Both the Docker Compose Nginx setup and the cloud single-container `Dockerfile` serve the React PWA (`/`), REST API (`/api/*`), and native WebSocket hub (`/ws`) from the same origin. This eliminates CORS issues, matches raw WebSocket test clients (`ws://` / `wss://`), and ensures Service Worker caching works cleanly.
- **Zero-Duplicate Scaling (`G1`):** Both `api-1` and `api-2` maintain independent WebSocket rooms and subscribe to Redis channel `krikbuzz:events:<matchId>`. A single distributed Redis lease (`krikbuzz:sim:leader`) ensures only one instance drives the always-live `demo` ball simulator; if that instance exits, the peer takes over automatically.

---

## 2. Data Model & Critical Indexes (MongoDB)

| Collection | Key Fields | Indexes & Guarantees |
|---|---|---|
| `users` | `email`, `passwordHash`, `name`, `role` (`fan` \| `admin`) | Unique `email`. Public signup always hardcodes `role: "fan"`. Admin seed uses race-safe `upsert`. |
| `matches` | `_id` (`"demo"`), `round`, `lastSeq`, `oversPerInnings`, `teams`, `status` | Atomic `$inc: { lastSeq: 1 }` ensures strictly increasing sequence numbers forever, even across match loops. |
| `balls` | `matchId`, `round`, `seq`, `innings`, `over`, `isLegal`, `runs*`, `extraType`, `isWicket`, `commentary` | Unique `{ matchId: 1, seq: 1 }` enables `O(log N + k)` ordered replay. `{ matchId: 1, round: 1, innings: 1, over: 1, seq: 1 }` accelerates scorecard and over checks. |
| `predictions` | `userId`, `matchId`, `round`, `innings`, `over`, `bucket`, `pointsAwarded`, `resolvedAt` | Unique `{ userId: 1, matchId: 1, round: 1, innings: 1, over: 1 }` prevents race-condition double predictions at the database layer. |
| `chatmessages` | `matchId`, `userId`, `userName`, `userRole`, `text`, `moderationSource` | `{ matchId: 1, createdAt: -1 }` for fast room hydration. Blocked messages (`HTTP 422`) are never persisted. |
| `inningssummaries` | `matchId`, `round`, `innings`, `summary`, `highlights[]`, `source` | Unique `{ matchId: 1, round: 1, innings: 1 }` ensures each completed innings generates exactly one `G2` summary. |
| `pushsubscriptions` | `userId`, `endpoint`, `keys` | Unique `endpoint`. Stale `404`/`410` subscriptions are pruned automatically on delivery. |

### Why `demo` Loops Without Breaking `seq`
When Innings 2 concludes, the simulator pauses briefly to display the match result (`DEMO_BREAK_MS`), then increments `match.round` (`1 -> 2 -> 3`). Scorecards, predictions, and innings summaries scope to `round`, while `match.lastSeq` **never resets**. Reconnecting clients requesting `?since=<oldSeq>` always receive a strictly increasing stream.

---

## 3. Realtime Fan-Out & Race-Free Reconnect Replay

A naive reconnect handler queries the database for missed balls *first* and subscribes to live updates *second*, which drops any ball emitted between those two calls. [`server/src/ws/hub.js`](server/src/ws/hub.js) eliminates that race using **subscribe-and-buffer**:

```mermaid
sequenceDiagram
  participant C as Reconnecting Client
  participant WS as WS Hub (/ws?since=10)
  participant R as Redis Pub/Sub
  participant DB as MongoDB

  C->>WS: Connect /ws?matchId=demo&since=10
  WS->>WS: Register in room (state="buffering", lastSentSeq=10)
  WS-->>C: Send initial snapshot
  par Live ball emitted during replay
    R->>WS: ball seq=13
    WS->>WS: Append seq=13 to client.buffer
  and Replay query
    WS->>DB: find({ matchId, seq: { $gt: 10 } }).sort({ seq: 1 })
    DB-->>WS: balls [11, 12, 13]
  end
  WS-->>C: Send replayed balls 11, 12, 13 (lastSentSeq=13)
  WS->>WS: Drain buffer: skip seq=13 (already sent!)
  WS->>WS: Flip state="live"
```

- **Pre-serialized fan-out:** Redis delivers one serialized JSON string per event; the hub writes that exact string to all open sockets in the room without repeated `JSON.stringify` calls.
- **Measured performance:** Local Docker dual-instance load test (`server/tests/loadTest.js`) fanned out live balls to **50/50 clients in 33–43 ms** (target: `< 1,000 ms`).
- **Client resilience:** [`client/src/lib/wsClient.js`](client/src/lib/wsClient.js) tracks `lastSeq`, reconnects with exponential backoff + jitter (preventing thundering herds), and replays automatically on network recovery.

---

## 4. Cricket Scoring Engine

[`server/src/engine/cricket.js`](server/src/engine/cricket.js) is a pure, deterministic module covered by unit tests:
- **Legal balls only for overs:** `formatOvers(5) === "0.5"`, `formatOvers(6) === "1.0"`. Wides and no-balls increment `seq` and runs without incrementing over/bowler legal balls.
- **Extras & wickets:** Byes/leg-byes count as legal balls without charging runs to the bowler. Run-outs do not credit the bowler's wicket tally. Strike rotates on odd runs and at the end of completed legal overs.
- **Predictions (`M4`):** Ordered buckets `["0-5", "6-10", "11+"]`. Exact bucket = **10 pts**, adjacent bucket = **3 pts**, opposite (`0-5` vs `11+`) = **0 pts**. Server locks an over once any ball for `(round, innings, over)` exists (`HTTP 409`).

---

## 5. AI Pipeline & Anti-Hallucination Guardrails

All Gemini calls use the official `@google/genai` SDK (`Interactions API`, `store: false`, structured JSON schemas) in [`server/src/services/aiService.js`](server/src/services/aiService.js):

| Feature | Model | Execution | Grounding / Safety Mechanism |
|---|---|---|---|
| **Ball Commentary (`M6a`)** | `gemini-3.5-flash-lite` | Async after WS broadcast (never blocks feed) | Receives only the single delivery JSON (`overLabel`, `isEndOfOver`, batter, bowler, runs, wicket, score). Patches ball in place via `{ type: "commentary", seq }`. |
| **Chat Moderation (`M5`)** | `gemini-3.5-flash-lite` | Inline *after* `5 msg / 10s` rate limit (`429`) | Explicit cricket-slang policy allows banter (*"destroyed the bowler"*, *"dead ball"*) while blocking slurs/harassment/insults with `HTTP 422`. |
| **Ask the Match (`M6b`)** | `gemini-helium` (`thinking_level: "low"`) | Request/response | **3-layer defense** (see below). |
| **Innings Summary (`G2`)** | `gemini-helium` (`thinking_level: "low"`) | Async on innings completion | Structured JSON schema enforces exactly 3 grounded highlight bullets from computed innings totals. |

### How We Stop the AI from Inventing Stats
1. **Code computes all math:** [`buildGroundedMatchContext`](server/src/engine/cricket.js) deterministically computes scores, run rates, strike rates, bowling economies, top scorer, best bowler, extras, and fall of wickets before Gemini is called.
2. **Pre-filter + strict refusal prompt:** Out-of-scope topics (weather, career averages, World Cup history, future win predictions) are refused both by a pre-filter and by Gemini's instructions when `MATCH_DATA` lacks the answer.
3. **Post-generation numeric verifier (`verifyAnswerGrounding`):** Every numeric claim in Gemini's output is cross-checked against all numbers present in `MATCH_DATA` (with `±0.15` rounding tolerance). Any ungrounded number is blocked and replaced with a deterministic stats answer.

*If `GEMINI_API_KEY` is unset, all four features degrade gracefully to labeled deterministic fallbacks (`source: "fallback"`).*

---

## 6. Security Model

- **Auth:** `bcryptjs` password hashing (cost 10) + signed HS256 JWT Bearer tokens. Every authenticated request reloads the user's current `role` from MongoDB rather than trusting client claims.
- **Role enforcement:** Public signup ignores any `role` field and assigns `"fan"`. `POST /api/matches/:id/simulate` requires `requireAuth` (`401`) + `requireAdmin` (`403`).
- **Rate limit before AI cost:** Chat checks the Redis sorted-set sliding window (`5 messages / 10 seconds` per user) *before* calling Gemini moderation, preventing abusive floods from draining LLM quota.
- **Secrets:** `.env` is `.gitignore`d; production uses environment variables.

---

## 7. What Breaks First at 100,000 Fans (and How to Fix It)

1. **Single-process WS fan-out & memory:** 100k concurrent sockets exhaust one Node process's heap, event loop, and file-descriptor limits.
   - *Fix:* Scale stateless WS gateway pods behind L4/L7 LB using Redis pub/sub (`G1`) — or managed edge fan-out (Ably / NATS JetStream / Kafka + Go/Rust WS nodes). Pre-serialize each ball once per node.
2. **Thundering-herd reconnect storms hitting MongoDB:** If a cell tower drops 20k fans and they reconnect simultaneously with `?since=<seq>`, 20k range queries saturate MongoDB primary.
   - *Fix:* Client exponential backoff + jitter (already implemented), plus serving the last ~200 balls from a **Redis Stream / ring buffer** so replay never touches MongoDB.
3. **Chat broadcast O(N²) & spam amplification:** Broadcasting every fan message to 100k sockets creates 100k writes per message.
   - *Fix:* Shard rooms by match/channel, enforce slow mode at high concurrency, and sample or batch chat frames into 250–500 ms ticks.
4. **LLM rate limits & latency:** Never invoke Gemini per viewer.
   - *Fix:* Commentary and innings summaries already execute **once per ball/innings** and fan out to every connected fan. Cache identical `Ask the Match` questions per `(matchId, round, lastSeq)`.
5. **Read contention on REST endpoints:**
   - *Fix:* Route `GET /api/matches` and `GET /api/matches/:id/leaderboard` to MongoDB read replicas and cache hot snapshots in Redis with 1–2s TTL.
