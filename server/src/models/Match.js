import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    color: { type: String, required: true },
    batters: [{ type: String, required: true }],
    bowlers: [{ type: String, required: true }],
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // e.g. "demo"
    title: { type: String, required: true },
    venue: { type: String, required: true },
    series: { type: String, default: "Accio Open T5 Series" },
    format: { type: String, default: "T5" },
    oversPerInnings: { type: Number, default: 5, required: true },
    teams: {
      a: { type: teamSchema, required: true },
      b: { type: teamSchema, required: true },
    },
    round: { type: Number, default: 1, required: true },
    lastSeq: { type: Number, default: 0, required: true },
    status: {
      type: String,
      enum: ["live", "innings_break", "completed"],
      default: "live",
    },
    simulatorPaused: { type: Boolean, default: false },
    resultText: { type: String, default: "" },
    breakEndsAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Match = mongoose.model("Match", matchSchema);
