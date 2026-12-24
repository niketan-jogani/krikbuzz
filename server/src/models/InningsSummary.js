import mongoose from "mongoose";

const inningsSummarySchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    round: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    battingTeam: { type: String, required: true },
    scoreText: { type: String, required: true },
    summary: { type: String, required: true },
    highlights: [{ type: String, required: true }],
    source: { type: String, enum: ["gemini", "fallback"], default: "fallback" },
  },
  { timestamps: true }
);

inningsSummarySchema.index({ matchId: 1, round: 1, innings: 1 }, { unique: true });

export const InningsSummary = mongoose.model("InningsSummary", inningsSummarySchema);
