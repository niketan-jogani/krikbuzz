import { ChatMessage } from "../models/ChatMessage.js";
import { getKvClient } from "../redis.js";
import { moderateChatMessage } from "./aiService.js";

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

// In-memory sliding window fallback when Redis isn't connected
const memoryWindows = new Map();

/**
 * Sliding window rate limiter: strictly 5 messages per 10 seconds per user.
 * Shared across instances via Redis sorted sets when Redis is connected.
 */
export async function checkChatRateLimit(userId) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const kv = getKvClient();

  if (kv) {
    const key = `krikbuzz:rl:chat:${userId}`;
    const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
    const multi = kv.multi();
    multi.zremrangebyscore(key, 0, windowStart);
    multi.zcard(key);
    const results = await multi.exec();
    const count = Number(results?.[1]?.[1] || 0);

    if (count >= RATE_LIMIT_MAX) {
      const oldest = await kv.zrange(key, 0, 0, "WITHSCORES");
      const oldestTs = Number(oldest?.[1] || now);
      const retryAfterMs = Math.max(500, oldestTs + RATE_LIMIT_WINDOW_MS - now);
      return { allowed: false, retryAfterMs, remaining: 0 };
    }

    await kv
      .multi()
      .zadd(key, now, member)
      .pexpire(key, RATE_LIMIT_WINDOW_MS + 1000)
      .exec();

    return { allowed: true, retryAfterMs: 0, remaining: RATE_LIMIT_MAX - count - 1 };
  }

  // Fallback in-memory sliding window
  const timestamps = (memoryWindows.get(userId) || []).filter((t) => t > windowStart);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    const retryAfterMs = Math.max(500, timestamps[0] + RATE_LIMIT_WINDOW_MS - now);
    memoryWindows.set(userId, timestamps);
    return { allowed: false, retryAfterMs, remaining: 0 };
  }
  timestamps.push(now);
  memoryWindows.set(userId, timestamps);
  return {
    allowed: true,
    retryAfterMs: 0,
    remaining: RATE_LIMIT_MAX - timestamps.length,
  };
}

export async function postChatMessage({ user, matchId, text }) {
  // 1. Check rate limit BEFORE calling Gemini moderation so spam can't burn LLM quota!
  const rate = await checkChatRateLimit(user.id);
  if (!rate.allowed) {
    const err = new Error(
      `Rate limit exceeded: max ${RATE_LIMIT_MAX} messages per 10 seconds. Try again in ${Math.ceil(rate.retryAfterMs / 1000)}s.`
    );
    err.status = 429;
    err.retryAfterSeconds = Math.ceil(rate.retryAfterMs / 1000);
    throw err;
  }

  // 2. AI Moderation check (HTTP 422 on abuse; never saved or broadcast)
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    const err = new Error(moderation.reason || "Message blocked by moderation.");
    err.status = 422;
    err.moderationSource = moderation.source;
    throw err;
  }

  // 3. Persist message
  const doc = await ChatMessage.create({
    matchId,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    text: text.trim(),
    moderationSource: moderation.source,
  });

  return {
    id: doc._id.toString(),
    matchId: doc.matchId,
    userId: doc.userId.toString(),
    userName: doc.userName,
    userRole: doc.userRole,
    text: doc.text,
    moderationSource: doc.moderationSource,
    createdAt: doc.createdAt,
  };
}

export async function getRecentChat(matchId, limit = 50) {
  const docs = await ChatMessage.find({ matchId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return docs.reverse().map((d) => ({
    id: d._id.toString(),
    matchId: d.matchId,
    userId: d.userId.toString(),
    userName: d.userName,
    userRole: d.userRole,
    text: d.text,
    moderationSource: d.moderationSource,
    createdAt: d.createdAt,
  }));
}
