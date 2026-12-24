import { EventEmitter } from "node:events";
import Redis from "ioredis";
import { config } from "./config.js";

const localBus = new EventEmitter();
localBus.setMaxListeners(100);

let pubClient = null;
let subClient = null;
let kvClient = null;
let redisReady = false;

const subscribedChannels = new Set();
const channelHandlers = new Map();

export function isRedisEnabled() {
  return redisReady && Boolean(kvClient);
}

export async function initRedis() {
  if (!config.redisUrl) {
    console.log("[redis] REDIS_URL not set — using in-memory pub/sub and rate limiter");
    return false;
  }

  try {
    const commonOpts = {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      retryStrategy(times) {
        if (times > 5) return null;
        return Math.min(times * 250, 2000);
      },
    };

    pubClient = new Redis(config.redisUrl, commonOpts);
    subClient = new Redis(config.redisUrl, commonOpts);
    kvClient = new Redis(config.redisUrl, commonOpts);

    for (const [name, c] of [
      ["pub", pubClient],
      ["sub", subClient],
      ["kv", kvClient],
    ]) {
      c.on("error", (err) => {
        if (redisReady) {
          console.warn(`[redis:${name}] error:`, err.message);
        }
      });
    }

    await Promise.all([pubClient.connect(), subClient.connect(), kvClient.connect()]);

    subClient.on("message", (channel, raw) => {
      const handlers = channelHandlers.get(channel);
      if (!handlers) return;
      for (const handler of handlers) {
        handler(raw);
      }
    });

    redisReady = true;
    console.log(`[redis] Connected (${config.redisUrl}) for instance ${config.instanceId}`);
    return true;
  } catch (err) {
    console.warn(`[redis] Connection failed (${err.message}) — falling back to in-memory bus`);
    pubClient?.disconnect();
    subClient?.disconnect();
    kvClient?.disconnect();
    pubClient = null;
    subClient = null;
    kvClient = null;
    redisReady = false;
    return false;
  }
}

export async function subscribeChannel(channel, handler) {
  let set = channelHandlers.get(channel);
  if (!set) {
    set = new Set();
    channelHandlers.set(channel, set);
  }
  set.add(handler);

  if (redisReady && subClient) {
    if (!subscribedChannels.has(channel)) {
      subscribedChannels.add(channel);
      await subClient.subscribe(channel);
    }
  } else {
    localBus.on(channel, handler);
  }
}

export async function publishChannel(channel, payloadObject) {
  const serialized =
    typeof payloadObject === "string" ? payloadObject : JSON.stringify(payloadObject);

  if (redisReady && pubClient) {
    await pubClient.publish(channel, serialized);
  } else {
    localBus.emit(channel, serialized);
  }
}

/**
 * Distributed leader lease (Redis SET NX PX + Lua renew).
 * Ensures only one API instance ticks the demo simulator at a time when scaled out (G1).
 */
export async function acquireOrRenewLease(key, ownerId, ttlMs = 6000) {
  if (!redisReady || !kvClient) {
    return true; // Single-instance mode is always the leader.
  }

  const lua = `
    local current = redis.call('GET', KEYS[1])
    if not current then
      redis.call('SET', KEYS[1], ARGV[1], 'PX', tonumber(ARGV[2]))
      return 1
    elseif current == ARGV[1] then
      redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
      return 1
    else
      return 0
    end
  `;

  try {
    const res = await kvClient.eval(lua, 1, key, ownerId, String(ttlMs));
    return Number(res) === 1;
  } catch {
    return false;
  }
}

export async function releaseLease(key, ownerId) {
  if (!redisReady || !kvClient) return;
  const lua = `
    if redis.call('GET', KEYS[1]) == ARGV[1] then
      return redis.call('DEL', KEYS[1])
    end
    return 0
  `;
  try {
    await kvClient.eval(lua, 1, key, ownerId);
  } catch {
    // ignore shutdown error
  }
}

export function getKvClient() {
  return redisReady ? kvClient : null;
}

export async function closeRedis() {
  redisReady = false;
  await Promise.allSettled([
    pubClient?.quit(),
    subClient?.quit(),
    kvClient?.quit(),
  ]);
}
