import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  AiServiceError,
  evaluateCandidateAnswer,
  generateInterviewQuestion,
  generateLearningRoadmap,
} from "../ai.ts";
import { type AuthenticatedRequest, rateLimit, requireAuth } from "../auth.ts";
import { getDb } from "../db.ts";
import { broadcastToInterview } from "../ws.ts";

const router = Router();

const CreateInterviewSchema = z.object({
  title: z.string().min(2).max(140).optional(),
  category: z.string().min(2).max(80),
  jobRole: z.string().min(2).max(100),
  experienceLevel: z.string().min(2).max(60),
  targetCompany: z.string().max(100).optional(),
  durationMinutes: z.number().int().min(5).max(90).default(20),
  questionLimit: z.number().int().min(3).max(12).default(5),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Expert"]).default("Intermediate"),
  pressureMode: z.boolean().default(false),
  voiceMode: z.boolean().default(false),
  resumeId: z.string().optional(),
  jdId: z.string().optional(),
  projectContext: z.string().max(4000).optional(),
});

const SubmitAnswerSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().min(1).max(15000),
  inputMode: z.enum(["text", "voice"]).default("text"),
  durationSeconds: z.number().min(0).max(3600).default(0),
  wordsPerMinute: z.number().min(0).max(500).default(0),
  pauseCount: z.number().int().min(0).max(200).default(0),
  fillerWords: z.record(z.string(), z.number().int().min(0)).default({}),
  elapsedSeconds: z.number().int().min(0).max(7200).optional(),
});

const StateUpdateSchema = z.object({
  action: z.enum(["pause", "resume", "sync_timer", "complete"]),
  elapsedSeconds: z.number().int().min(0).max(7200).optional(),
});

function buildInterviewDetail(interviewId: string, userId: string) {
  const db = getDb();
  const interview = db
    .prepare("SELECT * FROM interviews WHERE id = ? AND user_id = ?")
    .get(interviewId, userId) as Record<string, unknown> | undefined;
  if (!interview) return null;

  const session = db
    .prepare("SELECT * FROM interview_sessions WHERE interview_id = ?")
    .get(interviewId) as Record<string, unknown> | undefined;

  const questions = db
    .prepare("SELECT * FROM questions WHERE interview_id = ? ORDER BY sequence_index ASC")
    .all(interviewId) as Array<Record<string, unknown>>;

  const answers = db
    .prepare("SELECT * FROM candidate_answers WHERE interview_id = ?")
    .all(interviewId) as Array<Record<string, unknown>>;

  const evaluations = db
    .prepare("SELECT * FROM ai_evaluations WHERE interview_id = ?")
    .all(interviewId) as Array<Record<string, unknown>>;

  const answerByQuestion = new Map(answers.map((a) => [String(a.question_id), a]));
  const evalByAnswer = new Map(evaluations.map((e) => [String(e.answer_id), e]));

  return {
    id: interview.id,
    title: interview.title,
    category: interview.category,
    jobRole: interview.job_role,
    experienceLevel: interview.experience_level,
    targetCompany: interview.target_company,
    durationMinutes: interview.duration_minutes,
    questionLimit: interview.question_limit,
    initialDifficulty: interview.initial_difficulty,
    currentDifficulty: interview.current_difficulty,
    pressureMode: Boolean(interview.pressure_mode),
    voiceMode: Boolean(interview.voice_mode),
    resumeId: interview.resume_id,
    jdId: interview.jd_id,
    projectContext: interview.project_context,
    status: interview.status,
    overallScore: interview.overall_score,
    technicalScore: interview.technical_score,
    communicationScore: interview.communication_score,
    startedAt: interview.started_at,
    completedAt: interview.completed_at,
    createdAt: interview.created_at,
    session: session
      ? {
          activeQuestionIndex: session.active_question_index,
          elapsedSeconds: session.elapsed_seconds,
          isPaused: Boolean(session.is_paused),
          memorySummary: JSON.parse(String(session.memory_summary_json || "{}")),
          difficultyHistory: JSON.parse(String(session.difficulty_history_json || "[]")),
        }
      : null,
    turns: questions.map((q) => {
      const ans = answerByQuestion.get(String(q.id));
      const ev = ans ? evalByAnswer.get(String(ans.id)) : undefined;
      return {
        question: {
          id: q.id,
          sequenceIndex: q.sequence_index,
          questionType: q.question_type,
          difficulty: q.difficulty,
          topic: q.topic,
          questionText: q.question_text,
          rationale: q.rationale,
          isFollowup: Boolean(q.is_followup),
          createdAt: q.created_at,
        },
        answer: ans
          ? {
              id: ans.id,
              answerText: ans.answer_text,
              inputMode: ans.input_mode,
              durationSeconds: ans.duration_seconds,
              wordsPerMinute: ans.words_per_minute,
              pauseCount: ans.pause_count,
              fillerWords: JSON.parse(String(ans.filler_words_json || "{}")),
              createdAt: ans.created_at,
            }
          : null,
        evaluation: ev
          ? {
              id: ev.id,
              overallScore: ev.overall_score,
              technicalCorrectness: ev.technical_correctness,
              relevance: ev.relevance,
              completeness: ev.completeness,
              logicalStructure: ev.logical_structure,
              clarity: ev.clarity,
              communicationQuality: ev.communication_quality,
              practicalUnderstanding: ev.practical_understanding,
              starAnalysis: ev.star_json ? JSON.parse(String(ev.star_json)) : null,
              strengths: JSON.parse(String(ev.strengths_json || "[]")),
              missingConcepts: JSON.parse(String(ev.missing_concepts_json || "[]")),
              incorrectStatements: JSON.parse(String(ev.incorrect_statements_json || "[]")),
              improvements: JSON.parse(String(ev.improvements_json || "[]")),
              strongerAnswer: ev.stronger_answer,
              evidenceQuotes: JSON.parse(String(ev.evidence_quotes_json || "[]")),
              adaptationDecision: ev.adaptation_decision,
              adaptationReason: ev.adaptation_reason,
              nextDifficulty: ev.next_difficulty,
            }
          : null,
      };
    }),
  };
}

function finalizeInterview(interviewId: string, userId: string) {
  const db = getDb();
  const evals = db
    .prepare(
      `SELECT overall_score, technical_correctness, practical_understanding, communication_quality, clarity
       FROM ai_evaluations WHERE interview_id = ?`
    )
    .all(interviewId) as Array<{
    overall_score: number;
    technical_correctness: number;
    practical_understanding: number;
    communication_quality: number;
    clarity: number;
  }>;

  const avg = (nums: number[]) =>
    nums.length === 0 ? 0 : Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;

  const overall = avg(evals.map((e) => e.overall_score));
  const technical = avg(
    evals.map((e) => (e.technical_correctness + e.practical_understanding) / 2)
  );
  const communication = avg(evals.map((e) => (e.communication_quality + e.clarity) / 2));
  const accuracyPct =
    evals.length === 0
      ? 0
      : Math.round((evals.filter((e) => e.overall_score >= 65).length / evals.length) * 1000) / 10;

  db.prepare(
    `UPDATE interviews
     SET status = 'completed', overall_score = ?, technical_score = ?, communication_score = ?, completed_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(overall, technical, communication, interviewId, userId);

  const recentSnapshots = db
    .prepare("SELECT overall_score FROM performance_snapshots WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 5")
    .all(userId) as Array<{ overall_score: number }>;

  const historyScores = [overall, ...recentSnapshots.map((s) => s.overall_score)];
  const avgHistory = avg(historyScores);
  const readinessScore = Math.min(100, Math.round(overall * 0.5 + avgHistory * 0.5));

  db.prepare(
    `INSERT INTO performance_snapshots (id, user_id, interview_id, overall_score, technical_score, communication_score, accuracy_pct, readiness_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    interviewId,
    overall,
    technical,
    communication,
    accuracyPct,
    readinessScore
  );

  return { overall, technical, communication, accuracyPct, readinessScore };
}

router.post("/", requireAuth, rateLimit(60_000, 15), async (req: AuthenticatedRequest, res) => {
  const parsed = CreateInterviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid interview setup",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  try {
    const db = getDb();
    const userId = req.user!.id;
    const d = parsed.data;

    let resumeSummary: string | undefined;
    if (d.resumeId) {
      const r = db
        .prepare("SELECT parsed_json FROM resumes WHERE id = ? AND user_id = ?")
        .get(d.resumeId, userId) as { parsed_json: string } | undefined;
      if (r) {
        const parsedResume = JSON.parse(r.parsed_json) as {
          summary?: string;
          skills?: string[];
          projects?: Array<{ name: string; description: string }>;
        };
        resumeSummary = `Summary: ${parsedResume.summary || ""}. Skills: ${(parsedResume.skills || []).slice(0, 15).join(", ")}. Projects: ${(parsedResume.projects || []).map((p) => `${p.name}: ${p.description}`).join(" | ")}`;
      }
    }

    let jdSummary: string | undefined;
    if (d.jdId) {
      const j = db
        .prepare("SELECT title, company, raw_text FROM job_descriptions WHERE id = ? AND user_id = ?")
        .get(d.jdId, userId) as { title: string; company: string; raw_text: string } | undefined;
      if (j) {
        jdSummary = `${j.title} at ${j.company || "Target Company"}: ${j.raw_text.slice(0, 1200)}`;
      }
    }

    const weakSkills = db
      .prepare("SELECT skill_name FROM skill_assessments WHERE user_id = ? AND mastery_score < 68 ORDER BY mastery_score ASC LIMIT 5")
      .all(userId) as Array<{ skill_name: string }>;

    const { question } = await generateInterviewQuestion({
      category: d.category,
      jobRole: d.jobRole,
      experienceLevel: d.experienceLevel,
      targetCompany: d.targetCompany,
      difficulty: d.difficulty,
      pressureMode: d.pressureMode,
      sequenceIndex: 0,
      questionLimit: d.questionLimit,
      resumeSummary,
      jdSummary,
      projectContext: d.projectContext,
      weakHistoryTopics: weakSkills.map((w) => w.skill_name),
      conversationHistory: [],
    });

    const interviewId = crypto.randomUUID();
    const questionId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const title =
      d.title?.trim() || `${d.category} — ${d.jobRole}${d.targetCompany ? ` (${d.targetCompany})` : ""}`;

    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO interviews (
          id, user_id, title, category, job_role, experience_level, target_company,
          duration_minutes, question_limit, initial_difficulty, current_difficulty,
          pressure_mode, voice_mode, resume_id, jd_id, project_context, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress')`
      ).run(
        interviewId,
        userId,
        title,
        d.category,
        d.jobRole,
        d.experienceLevel,
        d.targetCompany || "",
        d.durationMinutes,
        d.questionLimit,
        d.difficulty,
        d.difficulty,
        d.pressureMode ? 1 : 0,
        d.voiceMode ? 1 : 0,
        d.resumeId || null,
        d.jdId || null,
        d.projectContext || ""
      );

      db.prepare(
        `INSERT INTO interview_sessions (id, interview_id, active_question_index, elapsed_seconds, is_paused, memory_summary_json, difficulty_history_json)
         VALUES (?, ?, 0, 0, 0, '{}', ?)`
      ).run(
        sessionId,
        interviewId,
        JSON.stringify([{ questionIndex: 0, difficulty: d.difficulty, reason: "Initial baseline difficulty" }])
      );

      db.prepare(
        `INSERT INTO questions (id, interview_id, sequence_index, question_type, difficulty, topic, question_text, rationale, is_followup)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)`
      ).run(
        questionId,
        interviewId,
        question.questionType,
        d.difficulty,
        question.topic,
        question.questionText,
        question.rationale,
        question.isFollowup ? 1 : 0
      );

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    res.status(201).json({ interview: buildInterviewDetail(interviewId, userId) });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Failed to start interview";
    res.status(500).json({ error: message, code: "INTERVIEW_CREATE_FAILED" });
  }
});

router.get("/", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, title, category, job_role, experience_level, target_company, duration_minutes,
              question_limit, initial_difficulty, current_difficulty, pressure_mode, voice_mode,
              status, overall_score, technical_score, communication_score, started_at, completed_at, created_at
       FROM interviews WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    interviews: rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      jobRole: r.job_role,
      experienceLevel: r.experience_level,
      targetCompany: r.target_company,
      durationMinutes: r.duration_minutes,
      questionLimit: r.question_limit,
      initialDifficulty: r.initial_difficulty,
      currentDifficulty: r.current_difficulty,
      pressureMode: Boolean(r.pressure_mode),
      voiceMode: Boolean(r.voice_mode),
      status: r.status,
      overallScore: r.overall_score,
      technicalScore: r.technical_score,
      communicationScore: r.communication_score,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    })),
  });
});

router.get("/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const detail = buildInterviewDetail(String(req.params.id), req.user!.id);
  if (!detail) {
    res.status(404).json({ error: "Interview not found", code: "NOT_FOUND" });
    return;
  }
  res.json({ interview: detail });
});

router.delete("/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db
    .prepare("DELETE FROM interviews WHERE id = ? AND user_id = ?")
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Interview not found", code: "NOT_FOUND" });
    return;
  }
  res.json({ deleted: true });
});

router.post("/:id/state", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = StateUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid state update", code: "VALIDATION_ERROR" });
    return;
  }
  const db = getDb();
  const interviewId = String(req.params.id);
  const userId = req.user!.id;

  const interview = db
    .prepare("SELECT id, status FROM interviews WHERE id = ? AND user_id = ?")
    .get(interviewId, userId) as { id: string; status: string } | undefined;
  if (!interview) {
    res.status(404).json({ error: "Interview not found", code: "NOT_FOUND" });
    return;
  }

  const { action, elapsedSeconds } = parsed.data;
  if (typeof elapsedSeconds === "number") {
    db.prepare(
      "UPDATE interview_sessions SET elapsed_seconds = ?, updated_at = datetime('now') WHERE interview_id = ?"
    ).run(elapsedSeconds, interviewId);
  }

  if (action === "pause" || action === "resume") {
    const paused = action === "pause" ? 1 : 0;
    db.prepare(
      "UPDATE interview_sessions SET is_paused = ?, updated_at = datetime('now') WHERE interview_id = ?"
    ).run(paused, interviewId);
    broadcastToInterview(interviewId, paused ? "interview:pause" : "interview:resume", {
      isPaused: Boolean(paused),
    });
  } else if (action === "complete" && interview.status !== "completed") {
    const summary = finalizeInterview(interviewId, userId);
    broadcastToInterview(interviewId, "interview:completed", summary);
  }

  res.json({ interview: buildInterviewDetail(interviewId, userId) });
});

router.post("/:id/answer", requireAuth, rateLimit(60_000, 25), async (req: AuthenticatedRequest, res) => {
  const parsed = SubmitAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Answer cannot be empty",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  try {
    const db = getDb();
    const interviewId = String(req.params.id);
    const userId = req.user!.id;
    const d = parsed.data;

    const interview = db
      .prepare("SELECT * FROM interviews WHERE id = ? AND user_id = ?")
      .get(interviewId, userId) as Record<string, unknown> | undefined;
    if (!interview) {
      res.status(404).json({ error: "Interview not found", code: "NOT_FOUND" });
      return;
    }

    const question = db
      .prepare("SELECT * FROM questions WHERE id = ? AND interview_id = ?")
      .get(d.questionId, interviewId) as Record<string, unknown> | undefined;
    if (!question) {
      res.status(404).json({ error: "Question not found in this interview", code: "QUESTION_NOT_FOUND" });
      return;
    }

    const existingAns = db
      .prepare("SELECT id FROM candidate_answers WHERE question_id = ?")
      .get(d.questionId);
    if (existingAns) {
      res.status(409).json({ error: "This question has already been answered", code: "ALREADY_ANSWERED" });
      return;
    }

    const prevEvals = db
      .prepare("SELECT overall_score FROM ai_evaluations WHERE interview_id = ? ORDER BY created_at ASC")
      .all(interviewId) as Array<{ overall_score: number }>;

    const { evaluation, usage } = await evaluateCandidateAnswer({
      category: String(interview.category),
      jobRole: String(interview.job_role),
      experienceLevel: String(interview.experience_level),
      currentDifficulty: String(interview.current_difficulty),
      pressureMode: Boolean(interview.pressure_mode),
      questionText: String(question.question_text),
      topic: String(question.topic),
      answerText: d.answerText.trim(),
      previousScores: prevEvals.map((e) => e.overall_score),
      speechMetrics:
        d.inputMode === "voice"
          ? {
              durationSeconds: d.durationSeconds,
              wordsPerMinute: d.wordsPerMinute,
              pauseCount: d.pauseCount,
              fillerWords: d.fillerWords,
            }
          : undefined,
    });

    const answerId = crypto.randomUUID();
    const evalId = crypto.randomUUID();

    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO candidate_answers (
          id, question_id, interview_id, answer_text, input_mode, duration_seconds,
          words_per_minute, pause_count, filler_words_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        answerId,
        d.questionId,
        interviewId,
        d.answerText.trim(),
        d.inputMode,
        Math.round(d.durationSeconds),
        Math.round(d.wordsPerMinute),
        d.pauseCount,
        JSON.stringify(d.fillerWords)
      );

      db.prepare(
        `INSERT INTO ai_evaluations (
          id, answer_id, interview_id, overall_score, technical_correctness, relevance,
          completeness, logical_structure, clarity, communication_quality, practical_understanding,
          star_json, strengths_json, missing_concepts_json, incorrect_statements_json,
          improvements_json, stronger_answer, evidence_quotes_json,
          adaptation_decision, adaptation_reason, next_difficulty, token_usage_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        evalId,
        answerId,
        interviewId,
        Math.round(evaluation.overallScore),
        Math.round(evaluation.technicalCorrectness),
        Math.round(evaluation.relevance),
        Math.round(evaluation.completeness),
        Math.round(evaluation.logicalStructure),
        Math.round(evaluation.clarity),
        Math.round(evaluation.communicationQuality),
        Math.round(evaluation.practicalUnderstanding),
        evaluation.starAnalysis ? JSON.stringify(evaluation.starAnalysis) : null,
        JSON.stringify(evaluation.strengths),
        JSON.stringify(evaluation.missingConcepts),
        JSON.stringify(evaluation.incorrectStatements),
        JSON.stringify(evaluation.improvements),
        evaluation.strongerAnswer,
        JSON.stringify(evaluation.evidenceQuotes),
        evaluation.adaptationDecision,
        evaluation.adaptationReason,
        evaluation.nextDifficulty,
        JSON.stringify(usage)
      );

      for (const sk of evaluation.assessedSkills) {
        const cleanSkill = sk.skillName.trim();
        if (!cleanSkill) continue;
        const existingSkill = db
          .prepare("SELECT mastery_score, evidence_count FROM skill_assessments WHERE user_id = ? AND skill_name = ?")
          .get(userId, cleanSkill) as { mastery_score: number; evidence_count: number } | undefined;
        if (existingSkill) {
          const newCount = existingSkill.evidence_count + 1;
          const newScore =
            Math.round(
              ((existingSkill.mastery_score * existingSkill.evidence_count + sk.score) / newCount) * 10
            ) / 10;
          db.prepare(
            `UPDATE skill_assessments SET mastery_score = ?, evidence_count = ?, last_assessed_at = datetime('now')
             WHERE user_id = ? AND skill_name = ?`
          ).run(newScore, newCount, userId, cleanSkill);
        } else {
          db.prepare(
            `INSERT INTO skill_assessments (id, user_id, skill_name, category, mastery_score, evidence_count)
             VALUES (?, ?, ?, ?, ?, 1)`
          ).run(crypto.randomUUID(), userId, cleanSkill, String(interview.category), sk.score);
        }
      }

      const sessionRow = db
        .prepare("SELECT difficulty_history_json FROM interview_sessions WHERE interview_id = ?")
        .get(interviewId) as { difficulty_history_json: string } | undefined;
      const diffHistory = sessionRow ? JSON.parse(sessionRow.difficulty_history_json) : [];
      diffHistory.push({
        questionIndex: Number(question.sequence_index) + 1,
        difficulty: evaluation.nextDifficulty,
        decision: evaluation.adaptationDecision,
        reason: evaluation.adaptationReason,
      });

      db.prepare(
        `UPDATE interview_sessions
         SET active_question_index = ?, elapsed_seconds = COALESCE(?, elapsed_seconds),
             difficulty_history_json = ?, updated_at = datetime('now')
         WHERE interview_id = ?`
      ).run(
        Number(question.sequence_index) + 1,
        d.elapsedSeconds ?? null,
        JSON.stringify(diffHistory),
        interviewId
      );

      db.prepare("UPDATE interviews SET current_difficulty = ? WHERE id = ?").run(
        evaluation.nextDifficulty,
        interviewId
      );

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    broadcastToInterview(interviewId, "evaluation:ready", {
      questionId: d.questionId,
      overallScore: evaluation.overallScore,
      nextDifficulty: evaluation.nextDifficulty,
      adaptationDecision: evaluation.adaptationDecision,
    });

    const totalQuestionsAsked = db
      .prepare("SELECT COUNT(*) as cnt FROM questions WHERE interview_id = ?")
      .get(interviewId) as { cnt: number };

    const questionLimit = Number(interview.question_limit || 5);
    let completed = false;

    if (totalQuestionsAsked.cnt < questionLimit) {
      const historyRows = db
        .prepare(
          `SELECT q.question_text, q.difficulty, a.answer_text, e.overall_score, e.missing_concepts_json
           FROM questions q
           LEFT JOIN candidate_answers a ON a.question_id = q.id
           LEFT JOIN ai_evaluations e ON e.answer_id = a.id
           WHERE q.interview_id = ?
           ORDER BY q.sequence_index ASC`
        )
        .all(interviewId) as Array<Record<string, unknown>>;

      const directiveMap: Record<string, string> = {
        increase: "Candidate gave a strong answer. Increase technical/conceptual depth and probe trade-offs.",
        advance: "Candidate has shown consistent mastery. Advance to a complex senior-level scenario.",
        clarify: "Candidate gave a partially correct answer. Ask a focused follow-up clarifying the missing concepts.",
        probe_fundamentals: "Candidate struggled. Step down complexity and test the core underlying fundamentals.",
        recommend_revision: "Repeated gaps detected. Ask a foundational diagnostic question and note revision need.",
        maintain: "Continue probing logically from the previous response.",
      };

      const { question: nextQ } = await generateInterviewQuestion({
        category: String(interview.category),
        jobRole: String(interview.job_role),
        experienceLevel: String(interview.experience_level),
        targetCompany: String(interview.target_company || ""),
        difficulty: evaluation.nextDifficulty,
        pressureMode: Boolean(interview.pressure_mode),
        sequenceIndex: totalQuestionsAsked.cnt,
        questionLimit,
        projectContext: String(interview.project_context || ""),
        conversationHistory: historyRows.map((h) => ({
          questionText: String(h.question_text),
          answerText: h.answer_text ? String(h.answer_text) : undefined,
          score: h.overall_score !== null ? Number(h.overall_score) : undefined,
          missingConcepts: h.missing_concepts_json
            ? JSON.parse(String(h.missing_concepts_json))
            : [],
          difficulty: String(h.difficulty),
        })),
        adaptationDirective: `${directiveMap[evaluation.adaptationDecision] || "Continue naturally."} Reason: ${evaluation.adaptationReason}`,
      });

      const nextQuestionId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO questions (
          id, interview_id, sequence_index, question_type, difficulty, topic,
          question_text, rationale, is_followup, parent_question_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        nextQuestionId,
        interviewId,
        totalQuestionsAsked.cnt,
        nextQ.questionType,
        evaluation.nextDifficulty,
        nextQ.topic,
        nextQ.questionText,
        nextQ.rationale,
        nextQ.isFollowup ? 1 : 0,
        d.questionId
      );

      broadcastToInterview(interviewId, "question:generated", {
        questionId: nextQuestionId,
        sequenceIndex: totalQuestionsAsked.cnt,
        difficulty: evaluation.nextDifficulty,
      });
    } else {
      completed = true;
      const summary = finalizeInterview(interviewId, userId);

      // Auto-generate updated personalized roadmap asynchronously but safely
      try {
        const weakSkills = db
          .prepare(
            "SELECT skill_name as skill, mastery_score as score FROM skill_assessments WHERE user_id = ? ORDER BY mastery_score ASC LIMIT 5"
          )
          .all(userId) as Array<{ skill: string; score: number }>;

        const recentMissing = db
          .prepare("SELECT missing_concepts_json FROM ai_evaluations WHERE interview_id = ?")
          .all(interviewId) as Array<{ missing_concepts_json: string }>;

        const flatMissing = Array.from(
          new Set(
            recentMissing.flatMap((r) => JSON.parse(r.missing_concepts_json) as string[])
          )
        ).slice(0, 8);

        const { roadmap } = await generateLearningRoadmap({
          targetRole: String(interview.job_role),
          weakSkills,
          missingConcepts: flatMissing,
          recentScore: summary.overall,
        });

        const roadmapId = crypto.randomUUID();
        db.prepare(
          "INSERT INTO learning_roadmaps (id, user_id, interview_id, title, summary) VALUES (?, ?, ?, ?, ?)"
        ).run(roadmapId, userId, interviewId, roadmap.title, roadmap.summary);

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
      } catch {
        // Non-fatal if roadmap generation hits transient issue; user can trigger anytime
      }

      broadcastToInterview(interviewId, "interview:completed", summary);
    }

    res.json({
      completed,
      interview: buildInterviewDetail(interviewId, userId),
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Failed to evaluate answer";
    res.status(500).json({ error: message, code: "EVALUATION_FAILED" });
  }
});

export default router;
