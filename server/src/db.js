import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "./config.js";
import { Match } from "./models/Match.js";
import { User } from "./models/User.js";
import { Ball } from "./models/Ball.js";
import { Prediction } from "./models/Prediction.js";
import { ChatMessage } from "./models/ChatMessage.js";
import { InningsSummary } from "./models/InningsSummary.js";
import { PushSubscription } from "./models/PushSubscription.js";

export const DEMO_TEAMS = {
  a: {
    code: "IND",
    name: "India",
    color: "#2563eb",
    batters: [
      "Rohit Sharma",
      "Yashasvi Jaiswal",
      "Virat Kohli",
      "Suryakumar Yadav",
      "Rishabh Pant",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Axar Patel",
      "Kuldeep Yadav",
      "Jasprit Bumrah",
      "Arshdeep Singh",
    ],
    bowlers: [
      "Jasprit Bumrah",
      "Arshdeep Singh",
      "Hardik Pandya",
      "Kuldeep Yadav",
      "Ravindra Jadeja",
    ],
  },
  b: {
    code: "AUS",
    name: "Australia",
    color: "#eab308",
    batters: [
      "Travis Head",
      "David Warner",
      "Mitchell Marsh",
      "Glenn Maxwell",
      "Marcus Stoinis",
      "Tim David",
      "Matthew Wade",
      "Pat Cummins",
      "Mitchell Starc",
      "Adam Zampa",
      "Josh Hazlewood",
    ],
    bowlers: [
      "Mitchell Starc",
      "Josh Hazlewood",
      "Pat Cummins",
      "Adam Zampa",
      "Glenn Maxwell",
    ],
  },
};

export async function connectDb() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(config.mongoUri);
  const redactedUri = config.mongoUri.replace(/:\/\/[^@]+@/, "://***:***@");
  console.log(`[mongo] Connected to ${redactedUri}`);

  // Ensure unique & query-critical indexes exist before serving requests.
  await Promise.all([
    User.syncIndexes(),
    Match.syncIndexes(),
    Ball.syncIndexes(),
    Prediction.syncIndexes(),
    ChatMessage.syncIndexes(),
    InningsSummary.syncIndexes(),
    PushSubscription.syncIndexes(),
  ]);

  await seedDefaults();
}

export async function seedDefaults() {
  // 1. Ensure always-live demo match exists
  await Match.findOneAndUpdate(
    { _id: "demo" },
    {
      $setOnInsert: {
        _id: "demo",
        title: "IND vs AUS · T5 Thriller",
        venue: "Wankhede Stadium, Mumbai",
        series: "Accio AI Open Cup",
        format: `T${config.demoOversPerInnings}`,
        oversPerInnings: config.demoOversPerInnings,
        teams: DEMO_TEAMS,
        round: 1,
        lastSeq: 0,
        status: "live",
        simulatorPaused: false,
        resultText: "",
      },
    },
    { upsert: true, new: true }
  );

  // 2. Ensure admin account exists with server-enforced role="admin" (race-safe across multiple instances)
  const existingAdmin = await User.findOne({ email: config.adminEmail });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(config.adminPassword, 10);
    try {
      await User.findOneAndUpdate(
        { email: config.adminEmail },
        {
          $setOnInsert: {
            email: config.adminEmail,
            passwordHash,
            name: config.adminName,
          },
          $set: { role: "admin" },
        },
        { upsert: true, new: true }
      );
      console.log(`[seed] Ensured admin user: ${config.adminEmail}`);
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  } else if (existingAdmin.role !== "admin") {
    existingAdmin.role = "admin";
    await existingAdmin.save();
  }
}

export async function closeDb() {
  await mongoose.disconnect();
}
