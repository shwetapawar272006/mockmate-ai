import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { AiServiceError, generateLearningRoadmap } from "../ai.ts";
import { type AuthenticatedRequest, rateLimit, requireAuth } from "../auth.ts";
import { getDb } from "../db.ts";

const router = Router();

const TaskPatchSchema = z.object({
  status: z.enum(["pending", "completed"]).optional(),
  mastered: z.boolean().optional(),
});

router.get("/analytics/overview", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;

  const interviews = db
    .prepare(
      `SELECT id, title, category, job_role, status, overall_score, technical_score, communication_score, created_at, completed_at
       FROM interviews WHERE user_id = ? ORDER BY created_at ASC`
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    category: string;
    job_role: string;
    status: string;
    overall_score: number | null;
    technical_score: number | null;
    communication_score: number | null;
    created_at: string;
    completed_at: string | null;
  }>;

  const completed = interviews.filter((i) => i.status === "completed");
  const totalInterviews = interviews.length;
  const completedCount = completed.length;
  const completionRate =
    totalInterviews === 0 ? 0 : Math.round((completedCount / totalInterviews) * 100);

  const avg = (nums: number[]) =>
    nums.length === 0 ? 0 : Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;

  const avgScore = avg(completed.map((i) => Number(i.overall_score ?? 0)));
  const avgTechnical = avg(completed.map((i) => Number(i.technical_score ?? 0)));
  const avgCommunication = avg(completed.map((i) => Number(i.communication_score ?? 0)));

  const evalRows = db
    .prepare(
      `SELECT e.overall_score, e.missing_concepts_json, e.created_at
       FROM ai_evaluations e
       JOIN interviews i ON i.id = e.interview_id
       WHERE i.user_id = ?
       ORDER BY e.created_at ASC`
    )
    .all(userId) as Array<{
    overall_score: number;
    missing_concepts_json: string;
    created_at: string;
  }>;

  const accuracyPct =
    evalRows.length === 0
      ? 0
      : Math.round((evalRows.filter((e) => e.overall_score >= 65).length / evalRows.length) * 100);

  const skills = db
    .prepare(
      `SELECT skill_name, category, mastery_score, evidence_count, last_assessed_at
       FROM skill_assessments WHERE user_id = ? ORDER BY mastery_score DESC`
    )
    .all(userId) as Array<{
    skill_name: string;
    category: string;
    mastery_score: number;
    evidence_count: number;
    last_assessed_at: string;
  }>;

  const strongestSkills = skills.filter((s) => s.mastery_score >= 65).slice(0, 5);
  const weakestSkills = [...skills]
    .sort((a, b) => a.mastery_score - b.mastery_score)
    .filter((s) => s.mastery_score < 75)
    .slice(0, 5);

  // Recurring missing concepts frequency map
  const mistakeCounts = new Map<string, number>();
  for (const ev of evalRows) {
    const concepts = JSON.parse(ev.missing_concepts_json || "[]") as string[];
    for (const c of concepts) {
      const normalized = c.trim();
      if (!normalized) continue;
      mistakeCounts.set(normalized, (mistakeCounts.get(normalized) || 0) + 1);
    }
  }
  const recurringMistakes = Array.from(mistakeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([concept, count]) => ({ concept, count }));

  // Weekly / historical progression
  const historySeries = completed.map((item, idx) => ({
    index: idx + 1,
    date: (item.completed_at || item.created_at).slice(0, 10),
    title: item.title,
    category: item.category,
    overall: Math.round(Number(item.overall_score ?? 0)),
    technical: Math.round(Number(item.technical_score ?? 0)),
    communication: Math.round(Number(item.communication_score ?? 0)),
  }));

  // Improvement trend delta (last vs previous)
  let improvementDelta = 0;
  if (completed.length >= 2) {
    const latest = Number(completed[completed.length - 1].overall_score ?? 0);
    const prev = Number(completed[completed.length - 2].overall_score ?? 0);
    improvementDelta = Math.round((latest - prev) * 10) / 10;
  }

  // Transparent Readiness Indicator (never claims to predict actual hiring outcome)
  const skillCoveragePct =
    skills.length === 0 ? 0 : Math.min(100, Math.round((skills.filter((s) => s.mastery_score >= 65).length / Math.max(skills.length, 4)) * 100));
  const scores = completed.map((i) => Number(i.overall_score ?? 0));
  const variance =
    scores.length < 2
      ? 0
      : scores.reduce((acc, s) => acc + Math.pow(s - avgScore, 2), 0) / scores.length;
  const consistencyScore = scores.length === 0 ? 0 : Math.max(0, Math.round(100 - Math.sqrt(variance) * 1.5));

  const readinessScore =
    completedCount === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            avgScore * 0.45 + avgTechnical * 0.25 + skillCoveragePct * 0.15 + consistencyScore * 0.15
          )
        );

  const resumeCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM resumes WHERE user_id = ?").get(userId) as { cnt: number }
  ).cnt;

  res.json({
    summary: {
      totalInterviews,
      completedInterviews: completedCount,
      completionRate,
      avgScore,
      avgTechnical,
      avgCommunication,
      accuracyPct,
      improvementDelta,
      resumeCount,
    },
    strongestSkills: strongestSkills.map((s) => ({
      skill: s.skill_name,
      category: s.category,
      score: Math.round(s.mastery_score),
      evidenceCount: s.evidence_count,
    })),
    weakestSkills: weakestSkills.map((s) => ({
      skill: s.skill_name,
      category: s.category,
      score: Math.round(s.mastery_score),
      evidenceCount: s.evidence_count,
    })),
    allSkills: skills.map((s) => ({
      skill: s.skill_name,
      category: s.category,
      score: Math.round(s.mastery_score),
      evidenceCount: s.evidence_count,
    })),
    recurringMistakes,
    historySeries,
    readinessIndicator: {
      score: readinessScore,
      label:
        completedCount === 0
          ? "Insufficient Data"
          : readinessScore >= 80
          ? "Strong Practice Readiness"
          : readinessScore >= 60
          ? "Developing Readiness"
          : "Foundational Building",
      factors: {
        recentAverage: avgScore,
        technicalPerformance: avgTechnical,
        skillCoverage: skillCoveragePct,
        consistency: consistencyScore,
        trendDelta: improvementDelta,
      },
      evidenceCount: evalRows.length,
      limitationNote:
        "This indicator reflects practice consistency and rubric scores across your completed MockMate sessions only. It does not predict external company hiring decisions.",
    },
  });
});

router.get("/roadmap", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;

  const roadmaps = db
    .prepare("SELECT * FROM learning_roadmaps WHERE user_id = ? ORDER BY created_at DESC LIMIT 5")
    .all(userId) as Array<Record<string, unknown>>;

  const tasks = db
    .prepare("SELECT * FROM learning_tasks WHERE user_id = ? ORDER BY day_number ASC")
    .all(userId) as Array<Record<string, unknown>>;

  const tasksByRoadmap = new Map<string, Array<Record<string, unknown>>>();
  for (const t of tasks) {
    const rid = String(t.roadmap_id);
    if (!tasksByRoadmap.has(rid)) tasksByRoadmap.set(rid, []);
    tasksByRoadmap.get(rid)!.push({
      id: t.id,
      dayNumber: t.day_number,
      topic: t.topic,
      taskTitle: t.task_title,
      description: t.description,
      resourceHint: t.resource_hint,
      status: t.status,
      mastered: Boolean(t.mastered),
      completedAt: t.completed_at,
    });
  }

  res.json({
    roadmaps: roadmaps.map((r) => ({
      id: r.id,
      interviewId: r.interview_id,
      title: r.title,
      summary: r.summary,
      createdAt: r.created_at,
      tasks: tasksByRoadmap.get(String(r.id)) || [],
    })),
  });
});

router.post("/roadmap/generate", requireAuth, rateLimit(60_000, 10), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const userId = req.user!.id;

    const profile = db
      .prepare("SELECT target_role FROM user_profiles WHERE user_id = ?")
      .get(userId) as { target_role?: string } | undefined;

    const weakSkills = db
      .prepare(
        "SELECT skill_name as skill, mastery_score as score FROM skill_assessments WHERE user_id = ? ORDER BY mastery_score ASC LIMIT 6"
      )
      .all(userId) as Array<{ skill: string; score: number }>;

    const avgRow = db
      .prepare("SELECT AVG(overall_score) as avg_score FROM interviews WHERE user_id = ? AND status = 'completed'")
      .get(userId) as { avg_score: number | null };

    const missingRows = db
      .prepare(
        `SELECT e.missing_concepts_json FROM ai_evaluations e
         JOIN interviews i ON i.id = e.interview_id
         WHERE i.user_id = ? ORDER BY e.created_at DESC LIMIT 10`
      )
      .all(userId) as Array<{ missing_concepts_json: string }>;

    const missingConcepts = Array.from(
      new Set(missingRows.flatMap((r) => JSON.parse(r.missing_concepts_json || "[]") as string[]))
    ).slice(0, 8);

    const { roadmap } = await generateLearningRoadmap({
      targetRole: profile?.target_role || "Software Engineer",
      weakSkills,
      missingConcepts,
      recentScore: avgRow?.avg_score ?? null,
    });

    const roadmapId = crypto.randomUUID();
    db.exec("BEGIN");
    try {
      db.prepare(
        "INSERT INTO learning_roadmaps (id, user_id, title, summary) VALUES (?, ?, ?, ?)"
      ).run(roadmapId, userId, roadmap.title, roadmap.summary);

      for (const task of roadmap.tasks) {
        db.prepare(
          `INSERT INTO learning_tasks (id, roadmap_id, user_id, day_number, topic, task_title, description, resource_hint)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          roadmapId,
          userId,
          task.dayNumber,
          task.topic,
          task.taskTitle,
          task.description,
          task.resourceHint
        );
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const createdTasks = db
      .prepare("SELECT * FROM learning_tasks WHERE roadmap_id = ? ORDER BY day_number ASC")
      .all(roadmapId) as Array<Record<string, unknown>>;

    res.status(201).json({
      roadmap: {
        id: roadmapId,
        title: roadmap.title,
        summary: roadmap.summary,
        createdAt: new Date().toISOString(),
        tasks: createdTasks.map((t) => ({
          id: t.id,
          dayNumber: t.day_number,
          topic: t.topic,
          taskTitle: t.task_title,
          description: t.description,
          resourceHint: t.resource_hint,
          status: t.status,
          mastered: Boolean(t.mastered),
          completedAt: t.completed_at,
        })),
      },
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Failed to generate roadmap";
    res.status(500).json({ error: message, code: "ROADMAP_FAILED" });
  }
});

router.patch("/roadmap/tasks/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = TaskPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid task update", code: "VALIDATION_ERROR" });
    return;
  }

  const db = getDb();
  const task = db
    .prepare("SELECT * FROM learning_tasks WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found", code: "NOT_FOUND" });
    return;
  }

  const nextStatus = parsed.data.status ?? String(task.status);
  const nextMastered =
    parsed.data.mastered === undefined ? Number(task.mastered) : parsed.data.mastered ? 1 : 0;

  db.prepare(
    `UPDATE learning_tasks
     SET status = ?, mastered = ?, completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
     WHERE id = ? AND user_id = ?`
  ).run(nextStatus, nextMastered, nextStatus, req.params.id, req.user!.id);

  res.json({
    task: {
      id: task.id,
      dayNumber: task.day_number,
      topic: task.topic,
      taskTitle: task.task_title,
      description: task.description,
      resourceHint: task.resource_hint,
      status: nextStatus,
      mastered: Boolean(nextMastered),
    },
  });
});

export default router;
