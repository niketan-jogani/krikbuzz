import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true },
    userRole: { type: String, enum: ["fan", "admin"], default: "fan" },
    text: { type: String, required: true, maxlength: 300 },
    moderationSource: {
      type: String,
      enum: ["gemini", "fallback"],
      default: "fallback",
    },
  },
  { timestamps: true }
);

chatMessageSchema.index({ matchId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);
