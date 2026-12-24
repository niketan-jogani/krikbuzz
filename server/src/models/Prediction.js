import mongoose from "mongoose";

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true },
    matchId: { type: String, required: true, index: true },
    round: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, required: true }, // 1-indexed
    bucket: { type: String, enum: ["0-5", "6-10", "11+"], required: true },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, enum: ["0-5", "6-10", "11+", null], default: null },
    pointsAwarded: { type: Number, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Server-enforced uniqueness: one prediction per fan per over per match round
predictionSchema.index(
  { userId: 1, matchId: 1, round: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, round: 1, innings: 1, over: 1 });
predictionSchema.index({ matchId: 1, resolvedAt: 1, pointsAwarded: -1 });

export const Prediction = mongoose.model("Prediction", predictionSchema);
