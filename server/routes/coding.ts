import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  AiServiceError,
  type CodingProblem,
  generateCodingProblem,
  reviewCodingSubmission,
} from "../ai.ts";
import { type AuthenticatedRequest, rateLimit, requireAuth } from "../auth.ts";
import { config } from "../config.ts";
import { getDb } from "../db.ts";

const router = Router();

const ProblemRequestSchema = z.object({
  difficulty: z.enum(["Easy", "Medium", "Hard"]).default("Medium"),
  topic: z.string().min(2).max(100).default("Algorithms & Data Structures"),
  jobRole: z.string().min(2).max(100).default("Software Engineer"),
});

const SubmitCodeSchema = z.object({
  problem: z.object({
    title: z.string(),
    difficulty: z.enum(["Easy", "Medium", "Hard"]),
    topic: z.string(),
    statement: z.string(),
    constraints: z.array(z.string()),
    sampleCases: z.array(
      z.object({
        input: z.string(),
        output: z.string(),
        explanation: z.string(),
      })
    ),
    hiddenTestDescriptions: z.array(z.string()),
    starterCode: z.object({
      python: z.string(),
      java: z.string(),
      cpp: z.string(),
    }),
  }),
  language: z.enum(["python", "java", "cpp"]),
  sourceCode: z.string().min(5).max(50000),
  mode: z.enum(["run", "submit"]).default("submit"),
});

router.post("/problem", requireAuth, rateLimit(60_000, 15), async (req: AuthenticatedRequest, res) => {
  const parsed = ProblemRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid coding problem parameters", code: "VALIDATION_ERROR" });
    return;
  }

  try {
    const { problem } = await generateCodingProblem(parsed.data);
    res.json({
      problem,
      sandboxAvailable: Boolean(config.codeSandboxUrl),
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Failed to generate coding problem";
    res.status(500).json({ error: message, code: "CODING_PROBLEM_FAILED" });
  }
});

router.post("/submit", requireAuth, rateLimit(60_000, 15), async (req: AuthenticatedRequest, res) => {
  const parsed = SubmitCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid code submission payload", code: "VALIDATION_ERROR" });
    return;
  }

  try {
    const { problem, language, sourceCode, mode } = parsed.data;
    const db = getDb();
    const userId = req.user!.id;

    let executionStatus = "sandbox_disabled";
    let executionOutput =
      "Live code execution is disabled because no isolated container sandbox (CODE_SANDBOX_URL) is configured. Untrusted candidate code is never executed directly on the main server.";

    // If an isolated external execution sandbox (e.g. Judge0 CE) is explicitly configured, invoke it securely
    if (config.codeSandboxUrl) {
      const langMap: Record<string, number> = { python: 71, java: 62, cpp: 54 };
      const sandboxRes = await fetch(config.codeSandboxUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language_id: langMap[language],
          source_code: sourceCode,
          stdin: problem.sampleCases[0]?.input || "",
        }),
      });
      if (!sandboxRes.ok) {
        executionStatus = "sandbox_error";
        executionOutput = `Isolated sandbox returned HTTP ${sandboxRes.status}`;
      } else {
        const sandboxData = (await sandboxRes.json()) as {
          stdout?: string;
          stderr?: string;
          compile_output?: string;
          status?: { description?: string };
        };
        executionStatus = sandboxData.status?.description || "executed";
        executionOutput =
          sandboxData.stdout || sandboxData.stderr || sandboxData.compile_output || "No output";
      }
    }

    if (mode === "run" && !config.codeSandboxUrl) {
      res.status(503).json({
        error: executionOutput,
        code: "SANDBOX_UNAVAILABLE",
        sandboxAvailable: false,
      });
      return;
    }

    const { review } = await reviewCodingSubmission({
      problem: problem as CodingProblem,
      language,
      sourceCode,
    });

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO coding_submissions (
        id, user_id, problem_title, problem_json, language, source_code,
        execution_status, execution_output, ai_review_json, score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      problem.title,
      JSON.stringify(problem),
      language,
      sourceCode,
      executionStatus,
      executionOutput,
      JSON.stringify(review),
      Math.round(review.score)
    );

    res.status(201).json({
      id,
      sandboxAvailable: Boolean(config.codeSandboxUrl),
      executionStatus,
      executionOutput,
      review,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Failed to review code submission";
    res.status(500).json({ error: message, code: "CODE_REVIEW_FAILED" });
  }
});

router.get("/submissions", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, problem_title, language, execution_status, execution_output, ai_review_json, score, created_at
       FROM coding_submissions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    submissions: rows.map((r) => ({
      id: r.id,
      problemTitle: r.problem_title,
      language: r.language,
      executionStatus: r.execution_status,
      executionOutput: r.execution_output,
      review: JSON.parse(String(r.ai_review_json)),
      score: r.score,
      createdAt: r.created_at,
    })),
  });
});

export default router;
