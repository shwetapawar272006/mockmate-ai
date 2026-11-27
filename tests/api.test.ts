import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { hashPassword, signJwt, verifyJwt, verifyPassword } from "../server/auth.ts";
import { closeDb, getDb } from "../server/db.ts";

let server: http.Server;
let baseUrl = "";

beforeAll(async () => {
  const app = createApp({ dbPath: ":memory:" });
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
});

describe("MockMate Security & Auth Primitives", () => {
  it("hashes and verifies passwords with scrypt salts", () => {
    const hash = hashPassword("StrongPass!2026");
    expect(hash).toContain(":");
    expect(verifyPassword("StrongPass!2026", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired JWTs", () => {
    const token = signJwt({ sub: "user-1", email: "a@b.com", role: "candidate" }, 60);
    const decoded = verifyJwt(token);
    expect(decoded?.sub).toBe("user-1");

    const tampered = token.slice(0, -4) + "xxxx";
    expect(verifyJwt(tampered)).toBeNull();

    const expired = signJwt({ sub: "user-1", email: "a@b.com", role: "candidate" }, -10);
    expect(verifyJwt(expired)).toBeNull();
  });
});

describe("MockMate API & Persistence Workflows", () => {
  let tokenA = "";
  let tokenB = "";

  it("reports health and sandbox availability accurately", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { status: string; codeSandboxAvailable: boolean };
    expect(data.status).toBe("ok");
    expect(typeof data.codeSandboxAvailable).toBe("boolean");
  });

  it("blocks unauthenticated access to protected routes", async () => {
    const res = await fetch(`${baseUrl}/api/analytics/overview`);
    expect(res.status).toBe(401);
  });

  it("registers, logs in, refreshes JWT, and updates profile", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "candidate.a@example.com",
        password: "Password!123",
        fullName: "Candidate A",
        targetRole: "Systems Engineer",
      }),
    });
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as { token: string; user: { id: string } };
    expect(regData.token).toBeTruthy();

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "candidate.a@example.com",
        password: "Password!123",
      }),
    });
    expect(loginRes.status).toBe(200);
    const loginData = (await loginRes.json()) as { token: string };
    tokenA = loginData.token;

    const updateRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        targetCompany: "Stripe",
        preferredDifficulty: "Advanced",
      }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as { profile: { targetCompany: string } };
    expect(updated.profile.targetCompany).toBe("Stripe");

    const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(refreshRes.status).toBe(200);
  });

  it("enforces strict user-level data isolation across persisted interviews & analytics", async () => {
    // Register User B
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "candidate.b@example.com",
        password: "Password!456",
        fullName: "Candidate B",
      }),
    });
    const dataB = (await regB.json()) as { token: string };
    tokenB = dataB.token;

    // Insert a persisted interview + evaluation for User A directly to test isolation & SQL analytics
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const me = (await meRes.json()) as { user: { id: string } };
    const db = getDb();
    db.prepare(
      `INSERT INTO interviews (id, user_id, title, category, job_role, experience_level, status, overall_score, technical_score, communication_score, completed_at)
       VALUES ('iv-a-1', ?, 'System Design — Systems Engineer', 'System Design', 'Systems Engineer', 'Mid-Level', 'completed', 84, 86, 82, datetime('now'))`
    ).run(me.user.id);

    // User A sees the interview and analytics
    const analyticsA = await fetch(`${baseUrl}/api/analytics/overview`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const aJson = (await analyticsA.json()) as {
      summary: { completedInterviews: number; avgScore: number };
    };
    expect(aJson.summary.completedInterviews).toBe(1);
    expect(aJson.summary.avgScore).toBe(84);

    // User B cannot inspect or delete User A's interview
    const stealRes = await fetch(`${baseUrl}/api/interviews/iv-a-1`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(stealRes.status).toBe(404);

    const delRes = await fetch(`${baseUrl}/api/interviews/iv-a-1`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(delRes.status).toBe(404);

    // User B's analytics remain cleanly isolated at 0
    const analyticsB = await fetch(`${baseUrl}/api/analytics/overview`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const bJson = (await analyticsB.json()) as { summary: { completedInterviews: number } };
    expect(bJson.summary.completedInterviews).toBe(0);
  });

  it("transparently disables untrusted code execution when CODE_SANDBOX_URL is unset", async () => {
    const res = await fetch(`${baseUrl}/api/coding/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        mode: "run",
        language: "python",
        sourceCode: "print('hello')",
        problem: {
          title: "Two Sum",
          difficulty: "Easy",
          topic: "Hash Maps",
          statement: "Find indices summing to target.",
          constraints: ["n <= 10^4"],
          sampleCases: [{ input: "[2,7,11,15], 9", output: "[0,1]", explanation: "2+7=9" }],
          hiddenTestDescriptions: ["Negative numbers"],
          starterCode: { python: "pass", java: "class Solution {}", cpp: "int main(){}" },
        },
      }),
    });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { code: string; sandboxAvailable: boolean };
    expect(body.code).toBe("SANDBOX_UNAVAILABLE");
    expect(body.sandboxAvailable).toBe(false);
  });
});
