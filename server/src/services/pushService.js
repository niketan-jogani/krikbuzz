import webpush from "web-push";
import { config } from "../config.js";
import { PushSubscription } from "../models/PushSubscription.js";

let vapidPublicKey = config.vapidPublicKey;
let vapidPrivateKey = config.vapidPrivateKey;
let initialized = false;

export function initPushService() {
  if (initialized) return;
  if (!vapidPublicKey || !vapidPrivateKey) {
    const generated = webpush.generateVAPIDKeys();
    vapidPublicKey = generated.publicKey;
    vapidPrivateKey = generated.privateKey;
    console.log("[push] Generated ephemeral VAPID keys for dev (set VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY in prod)");
  }
  webpush.setVapidDetails(config.vapidSubject, vapidPublicKey, vapidPrivateKey);
  initialized = true;
}

export function getPublicVapidKey() {
  initPushService();
  return vapidPublicKey;
}

export async function saveSubscription({ userId = null, subscription }) {
  initPushService();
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
  initPushService();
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
