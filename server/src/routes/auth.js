import { Router } from "express";
import { z } from "zod";
import { User } from "../models/User.js";
import {
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
} from "../services/auth.js";

const router = Router();

const signupSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(80),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid signup details",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: "An account with this email already exists" });
  }

  // SECURITY: always force role="fan" on public signup, ignoring any client-sent role field
  const passwordHash = await hashPassword(parsed.data.password);
  const user = await User.create({
    email,
    passwordHash,
    name: parsed.data.name.trim(),
    role: "fan",
  });

  const token = signToken(user);
  res.status(201).json({
    token,
    user: user.toSafeJSON(),
  });
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Valid email and password are required" });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const ok = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = signToken(user);
  res.json({
    token,
    user: user.toSafeJSON(),
  });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
