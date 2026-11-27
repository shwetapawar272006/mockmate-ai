import "dotenv/config";
import crypto from "node:crypto";
import { hashPassword } from "./auth.ts";
import { closeDb, initDb } from "./db.ts";

// Non-sensitive starter account and sample reference artifacts for local QA
function seedDatabase() {
  const db = initDb();
  const email = "demo.candidate@mockmate.local";
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as
    | { id: string }
    | undefined;

  if (existing) {
    console.log(`Sample account already exists: ${email}`);
    closeDb();
    return;
  }

  const userId = crypto.randomUUID();
  const samplePassword = process.env.SEED_DEMO_PASSWORD || "MockMateDemo!2026";
  const passwordHash = hashPassword(samplePassword);

  db.prepare(
    "INSERT INTO users (id, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'candidate')"
  ).run(userId, email, passwordHash, "Aarav Mehta");

  db.prepare(
    `INSERT INTO user_profiles (user_id, target_role, experience_level, target_company, bio, preferred_difficulty)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    "Backend Systems Engineer",
    "Mid-Level (2-5 yrs)",
    "Stripe",
    "Building distributed payment pipelines, PostgreSQL schemas, and low-latency REST/gRPC APIs.",
    "Intermediate"
  );

  console.log(`Seeded non-sensitive demo account: ${email}`);
  closeDb();
}

seedDatabase();
