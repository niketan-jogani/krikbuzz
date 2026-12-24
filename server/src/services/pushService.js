import webpush from "web-push";
import { config } from "../config.js";
import { PushSubscription } from "../models/PushSubscription.js";
import { getKvClient } from "../redis.js";

let vapidPublicKey = config.vapidPublicKey;
let vapidPrivateKey = config.vapidPrivateKey;
let initialized = false;

export async function initPushService() {
  if (initialized) return;
  if (!vapidPublicKey || !vapidPrivateKey) {
    const kv = getKvClient();
    const redisKey = "krikbuzz:vapid:keys";
    if (kv) {
      const existingRaw = await kv.get(redisKey);
      if (existingRaw) {
        const parsed = JSON.parse(existingRaw);
        vapidPublicKey = parsed.publicKey;
        vapidPrivateKey = parsed.privateKey;
      } else {
        const generated = webpush.generateVAPIDKeys();
        const stored = await kv.set(redisKey, JSON.stringify(generated), "NX");
        if (stored === "OK") {
          vapidPublicKey = generated.publicKey;
          vapidPrivateKey = generated.privateKey;
        } else {
          const winner = JSON.parse((await kv.get(redisKey)) || "{}");
          vapidPublicKey = winner.publicKey || generated.publicKey;
          vapidPrivateKey = winner.privateKey || generated.privateKey;
        }
      }
      console.log("[push] Using shared Redis VAPID keys across API instances");
    } else {
      const generated = webpush.generateVAPIDKeys();
      vapidPublicKey = generated.publicKey;
      vapidPrivateKey = generated.privateKey;
      console.log("[push] Generated ephemeral VAPID keys for dev (set VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY in prod)");
    }
  }
  webpush.setVapidDetails(config.vapidSubject, vapidPublicKey, vapidPrivateKey);
  initialized = true;
}

export function getPublicVapidKey() {
  if (!initialized) {
    // Fallback synchronous guard if route called before async init completed
    const generated = webpush.generateVAPIDKeys();
    vapidPublicKey = vapidPublicKey || generated.publicKey;
    vapidPrivateKey = vapidPrivateKey || generated.privateKey;
    webpush.setVapidDetails(config.vapidSubject, vapidPublicKey, vapidPrivateKey);
    initialized = true;
  }
  return vapidPublicKey;
}

export async function saveSubscription({ userId = null, subscription }) {
  await initPushService();
  const doc = await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        userId: userId || null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
      },
    },
    { upsert: true, new: true }
  );
  return doc;
}

export async function removeSubscription(endpoint) {
  await PushSubscription.deleteOne({ endpoint });
}

export async function sendWicketPush({ matchId, title, body, url = "/" }) {
  await initPushService();
  const subs = await PushSubscription.find({}).lean();
  if (subs.length === 0) return { sent: 0 };

  const payload = JSON.stringify({
    type: "wicket",
    matchId,
    title,
    body,
    url,
    timestamp: Date.now(),
  });

  let sent = 0;
  const staleEndpoints = [];

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload,
          { TTL: 60 }
        );
        sent += 1;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          staleEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.length > 0) {
    await PushSubscription.deleteMany({ endpoint: { $in: staleEndpoints } });
  }

  return { sent };
}
