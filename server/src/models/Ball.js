import mongoose from "mongoose";

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    round: { type: Number, required: true, index: true },
    seq: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, required: true }, // 1-indexed (over 1 = legal balls 1..6)
    legalBallInOver: { type: Number, required: true }, // 1..6 for legal balls; previous count (0..5) for extras
    ballInOverLabel: { type: String, required: true }, // e.g. "1.3" or "1.3 (wd)"
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    batter: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    runsBatter: { type: Number, default: 0, required: true },
    runsExtras: { type: Number, default: 0, required: true },
    runsTotal: { type: Number, default: 0, required: true },
    extraType: {
      type: String,
      enum: ["none", "wide", "noball", "bye", "legbye"],
      default: "none",
      required: true,
    },
    isLegal: { type: Boolean, required: true },
    isWicket: { type: Boolean, default: false, required: true },
    wicketType: {
      type: String,
      enum: ["none", "bowled", "caught", "lbw", "run_out", "stumped"],
      default: "none",
    },
    dismissedBatter: { type: String, default: null },
    eventTag: { type: String, required: true }, // "0", "1", "2", "3", "4", "6", "W", "WD", "NB", "B", "LB"
    commentary: { type: String, default: "" },
    commentarySource: {
      type: String,
      enum: ["pending", "gemini", "fallback"],
      default: "pending",
    },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

// Critical index for O(log N + k) ordered replay on /api/matches/:id/balls?since=<seq> and /ws?since=<seq>
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, round: 1, innings: 1, over: 1, seq: 1 });

export const Ball = mongoose.model("Ball", ballSchema);
