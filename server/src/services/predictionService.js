import mongoose from "mongoose";
import { Ball } from "../models/Ball.js";
import { Match } from "../models/Match.js";
import { Prediction } from "../models/Prediction.js";
import { PREDICTION_BUCKETS, scorePrediction } from "../engine/cricket.js";

export async function submitPrediction({ user, matchId, innings, over, bucket }) {
  if (!PREDICTION_BUCKETS.includes(bucket)) {
    const err = new Error("Bucket must be '0-5', '6-10', or '11+'");
    err.status = 400;
    throw err;
  }

  const match = await Match.findById(matchId).lean();
  if (!match) {
    const err = new Error("Match not found");
    err.status = 404;
    throw err;
  }

  if (over < 1 || over > match.oversPerInnings) {
    const err = new Error(`Over must be between 1 and ${match.oversPerInnings}`);
    err.status = 400;
    throw err;
  }

  if (match.status === "completed") {
    const err = new Error("Match round has completed; wait for the next round to predict");
    err.status = 409;
    throw err;
  }

  // Server-side lock check: reject if ANY ball of (innings, over) already exists in this round
  const overStarted = await Ball.exists({
    matchId,
    round: match.round,
    innings,
    over,
  });
  if (overStarted) {
    const err = new Error(`Innings ${innings}, Over ${over} has already started and is locked`);
    err.status = 409;
    throw err;
  }

  // Also reject predicting innings 1 if innings 2 has already begun
  if (innings === 1) {
    const inn2Started = await Ball.exists({
      matchId,
      round: match.round,
      innings: 2,
    });
    if (inn2Started) {
      const err = new Error("Innings 1 has already finished");
      err.status = 409;
      throw err;
    }
  }

  try {
    const prediction = await Prediction.create({
      userId: user.id,
      userName: user.name,
      matchId,
      round: match.round,
      innings,
      over,
      bucket,
    });

    return {
      id: prediction._id.toString(),
      matchId: prediction.matchId,
      round: prediction.round,
      innings: prediction.innings,
      over: prediction.over,
      bucket: prediction.bucket,
      pointsAwarded: prediction.pointsAwarded,
      createdAt: prediction.createdAt,
    };
  } catch (err) {
    // MongoDB E11000 duplicate key -> strictly enforce 1 prediction per fan per over
    if (err.code === 11000) {
      const dup = new Error(`You already submitted a prediction for Innings ${innings}, Over ${over}`);
      dup.status = 409;
      throw dup;
    }
    throw err;
  }
}

/**
 * Idempotently scores all unresolved predictions for a finished over.
 */
export async function scoreCompletedOver({ matchId, round, innings, over, actualRuns }) {
  const unresolved = await Prediction.find({
    matchId,
    round,
    innings,
    over,
    resolvedAt: null,
  });

  if (unresolved.length === 0) {
    return { scoredCount: 0, actualRuns, actualBucket: null };
  }

  const now = new Date();
  let actualBucket = "0-5";

  const ops = unresolved.map((pred) => {
    const scored = scorePrediction(pred.bucket, actualRuns);
    actualBucket = scored.actualBucket;
    return {
      updateOne: {
        filter: { _id: pred._id, resolvedAt: null },
        update: {
          $set: {
            actualRuns,
            actualBucket: scored.actualBucket,
            pointsAwarded: scored.points,
            resolvedAt: now,
          },
        },
      },
    };
  });

  const result = await Prediction.bulkWrite(ops);
  return {
    scoredCount: result.modifiedCount,
    actualRuns,
    actualBucket,
  };
}

export async function getLeaderboard(matchId, limit = 25) {
  const rows = await Prediction.aggregate([
    {
      $match: {
        matchId,
        resolvedAt: { $ne: null },
      },
    },
    {
      $group: {
        _id: "$userId",
        userName: { $last: "$userName" },
        totalPoints: { $sum: { $ifNull: ["$pointsAwarded", 0] } },
        totalPredictions: { $sum: 1 },
        exactHits: {
          $sum: { $cond: [{ $eq: ["$pointsAwarded", 10] }, 1, 0] },
        },
        closeHits: {
          $sum: { $cond: [{ $eq: ["$pointsAwarded", 3] }, 1, 0] },
        },
        lastResolvedAt: { $max: "$resolvedAt" },
      },
    },
    {
      $sort: { totalPoints: -1, exactHits: -1, totalPredictions: 1, lastResolvedAt: 1 },
    },
    { $limit: limit },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row._id.toString(),
    name: row.userName,
    points: row.totalPoints,
    predictions: row.totalPredictions,
    exactHits: row.exactHits,
    closeHits: row.closeHits,
  }));
}

export async function getUserPredictions(userId, matchId, round = null) {
  const filter = {
    userId: new mongoose.Types.ObjectId(userId),
    matchId,
  };
  if (round !== null) filter.round = round;

  const docs = await Prediction.find(filter)
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  return docs.map((d) => ({
    id: d._id.toString(),
    round: d.round,
    innings: d.innings,
    over: d.over,
    bucket: d.bucket,
    actualRuns: d.actualRuns,
    actualBucket: d.actualBucket,
    pointsAwarded: d.pointsAwarded,
    resolvedAt: d.resolvedAt,
    createdAt: d.createdAt,
  }));
}
