import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  type AuthenticatedRequest,
  hashPassword,
  rateLimit,
  requireAuth,
  signJwt,
  verifyPassword,
} from "../auth.ts";
import { getDb } from "../db.ts";

const router = Router();

const RegisterSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(100),
  targetRole: z.string().min(2).max(100).optional(),
  experienceLevel: z.string().min(2).max(60).optional(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const ProfileUpdateSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  targetRole: z.string().min(2).max(100).optional(),
  experienceLevel: z.string().min(2).max(60).optional(),
  targetCompany: z.string().max(100).optional(),
  bio: z.string().max(1000).optional(),
  preferredDifficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Expert"]).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  voiceEnabled: z.boolean().optional(),
});

router.post("/register", rateLimit(60_000, 20), (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid registration details",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists", code: "EMAIL_EXISTS" });
    return;
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(parsed.data.password);

  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO users (id, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'candidate')"
    ).run(userId, email, passwordHash, parsed.data.fullName.trim());

    db.prepare(
      `INSERT INTO user_profiles (user_id, target_role, experience_level)
       VALUES (?, ?, ?)`
    ).run(
      userId,
      parsed.data.targetRole?.trim() || "Full-Stack Software Engineer",
      parsed.data.experienceLevel?.trim() || "Mid-Level (2-5 yrs)"
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const token = signJwt({ sub: userId, email, role: "candidate" });
  res.status(201).json({
    token,
    user: {
      id: userId,
      email,
      fullName: parsed.data.fullName.trim(),
      role: "candidate",
    },
  });
});

router.post("/login", rateLimit(60_000, 30), (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email and password are required", code: "VALIDATION_ERROR" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const user = db
    .prepare("SELECT id, email, password_hash, full_name, role FROM users WHERE email = ?")
    .get(email) as
    | { id: string; email: string; password_hash: string; full_name: string; role: string }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: "Invalid email or password", code: "INVALID_CREDENTIALS" });
    return;
  }

  const token = signJwt({ sub: user.id, email: user.email, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    },
  });
});

router.post("/refresh", requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const token = signJwt({ sub: user.id, email: user.email, role: user.role });
  res.json({ token, user });
});

router.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT target_role, experience_level, target_company, bio, preferred_difficulty, theme, voice_enabled
       FROM user_profiles WHERE user_id = ?`
    )
    .get(req.user!.id) as
    | {
        target_role: string;
        experience_level: string;
        target_company: string;
        bio: string;
        preferred_difficulty: string;
        theme: string;
        voice_enabled: number;
      }
    | undefined;

  res.json({
    user: req.user,
    profile: profile
      ? {
          targetRole: profile.target_role,
          experienceLevel: profile.experience_level,
          targetCompany: profile.target_company,
          bio: profile.bio,
          preferredDifficulty: profile.preferred_difficulty,
          theme: profile.theme,
          voiceEnabled: Boolean(profile.voice_enabled),
        }
      : null,
  });
});

router.put("/profile", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = ProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid profile update",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const d = parsed.data;

  if (d.fullName) {
    db.prepare("UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?").run(
      d.fullName.trim(),
      userId
    );
  }

  const existing = db.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").get(userId);
  if (!existing) {
    db.prepare("INSERT INTO user_profiles (user_id) VALUES (?)").run(userId);
  }

  db.prepare(
    `UPDATE user_profiles SET
       target_role = COALESCE(?, target_role),
       experience_level = COALESCE(?, experience_level),
       target_company = COALESCE(?, target_company),
       bio = COALESCE(?, bio),
       preferred_difficulty = COALESCE(?, preferred_difficulty),
       theme = COALESCE(?, theme),
       voice_enabled = COALESCE(?, voice_enabled),
       updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    d.targetRole?.trim() ?? null,
    d.experienceLevel?.trim() ?? null,
    d.targetCompany?.trim() ?? null,
    d.bio?.trim() ?? null,
    d.preferredDifficulty ?? null,
    d.theme ?? null,
    d.voiceEnabled === undefined ? null : d.voiceEnabled ? 1 : 0,
    userId
  );

  const updatedUser = db
    .prepare("SELECT id, email, full_name, role FROM users WHERE id = ?")
    .get(userId) as { id: string; email: string; full_name: string; role: string };

  const updatedProfile = db
    .prepare(
      `SELECT target_role, experience_level, target_company, bio, preferred_difficulty, theme, voice_enabled
       FROM user_profiles WHERE user_id = ?`
    )
    .get(userId) as Record<string, unknown>;

  res.json({
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      fullName: updatedUser.full_name,
      role: updatedUser.role,
    },
    profile: {
      targetRole: updatedProfile.target_role,
      experienceLevel: updatedProfile.experience_level,
      targetCompany: updatedProfile.target_company,
      bio: updatedProfile.bio,
      preferredDifficulty: updatedProfile.preferred_difficulty,
      theme: updatedProfile.theme,
      voiceEnabled: Boolean(updatedProfile.voice_enabled),
    },
  });
});

export default router;
