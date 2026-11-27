import crypto from "node:crypto";
import path from "node:path";
import { Router } from "express";
import mammoth from "mammoth";
import multer from "multer";
import { z } from "zod";
import { AiServiceError, analyzeJobDescription, parseAndAnalyzeResume } from "../ai.ts";
import { type AuthenticatedRequest, rateLimit, requireAuth } from "../auth.ts";
import { getDb } from "../db.ts";

const router = Router();

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md"]);
const ALLOWED_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "application/octet-stream",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error("Only PDF, DOCX, TXT, or MD files up to 5MB are supported."));
      return;
    }
    cb(null, true);
  },
});

const TextResumeSchema = z.object({
  filename: z.string().min(1).max(120).optional(),
  rawText: z.string().min(40).max(50000),
  targetRole: z.string().min(2).max(100).optional(),
});

const JdAnalyzeSchema = z.object({
  title: z.string().min(2).max(120),
  company: z.string().max(120).optional(),
  rawText: z.string().min(40).max(50000),
  resumeId: z.string().optional(),
});

router.post(
  "/resumes/upload",
  requireAuth,
  rateLimit(60_000, 15),
  (req: AuthenticatedRequest, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "File upload rejected", code: "UPLOAD_ERROR" });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.user!.id;
      const profile = db
        .prepare("SELECT target_role FROM user_profiles WHERE user_id = ?")
        .get(userId) as { target_role?: string } | undefined;

      const targetRole =
        (typeof req.body?.targetRole === "string" && req.body.targetRole.trim()) ||
        profile?.target_role ||
        "Software Engineer";

      let filename = "resume.txt";
      let mimeType = "text/plain";
      let fileSize = 0;
      let rawText = "";
      let pdfBase64: string | undefined;

      if (req.file) {
        filename = path.basename(req.file.originalname || "resume").slice(0, 140);
        const ext = path.extname(filename).toLowerCase();
        fileSize = req.file.size;

        if (ext === ".pdf") {
          mimeType = "application/pdf";
          pdfBase64 = req.file.buffer.toString("base64");
        } else if (ext === ".docx") {
          mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
          const extracted = await mammoth.extractRawText({ buffer: req.file.buffer });
          rawText = extracted.value.trim();
          if (rawText.length < 20) {
            res.status(400).json({
              error: "Could not extract readable text from the DOCX file.",
              code: "EMPTY_DOCUMENT",
            });
            return;
          }
        } else {
          mimeType = "text/plain";
          rawText = req.file.buffer.toString("utf8").trim();
          if (rawText.length < 20) {
            res.status(400).json({
              error: "Uploaded text file appears too short to analyze.",
              code: "EMPTY_DOCUMENT",
            });
            return;
          }
        }
      } else {
        const parsedBody = TextResumeSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            error: "Please upload a PDF/DOCX file or paste at least 40 characters of resume text.",
            code: "VALIDATION_ERROR",
          });
          return;
        }
        filename = parsedBody.data.filename || "pasted-resume.txt";
        rawText = parsedBody.data.rawText.trim();
        fileSize = Buffer.byteLength(rawText, "utf8");
      }

      const { result } = await parseAndAnalyzeResume({
        targetRole,
        mimeType,
        rawText,
        pdfBase64,
      });

      const id = crypto.randomUUID();
      const storedRawText = result.extractedText || rawText;

      db.prepare(
        `INSERT INTO resumes (id, user_id, filename, mime_type, file_size, raw_text, parsed_json, analysis_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        userId,
        filename,
        mimeType,
        fileSize,
        storedRawText,
        JSON.stringify(result.parsed),
        JSON.stringify(result.analysis)
      );

      res.status(201).json({
        id,
        filename,
        mimeType,
        fileSize,
        parsed: result.parsed,
        analysis: result.analysis,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof AiServiceError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to process resume";
      res.status(500).json({ error: message, code: "RESUME_PROCESS_FAILED" });
    }
  }
);

router.get("/resumes", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, filename, mime_type, file_size, parsed_json, analysis_json, created_at
       FROM resumes WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    resumes: rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      mimeType: r.mime_type,
      fileSize: r.file_size,
      parsed: JSON.parse(String(r.parsed_json)),
      analysis: JSON.parse(String(r.analysis_json)),
      createdAt: r.created_at,
    })),
  });
});

router.delete("/resumes/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db
    .prepare("DELETE FROM resumes WHERE id = ? AND user_id = ?")
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Resume not found", code: "NOT_FOUND" });
    return;
  }
  res.json({ deleted: true });
});

router.post("/jd/analyze", requireAuth, rateLimit(60_000, 15), async (req: AuthenticatedRequest, res) => {
  const parsed = JdAnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid job description details",
      code: "VALIDATION_ERROR",
    });
    return;
  }

  try {
    const db = getDb();
    const userId = req.user!.id;
    let resumeText: string | undefined;
    let linkedResumeId: string | null = null;

    if (parsed.data.resumeId) {
      const resumeRow = db
        .prepare("SELECT id, raw_text FROM resumes WHERE id = ? AND user_id = ?")
        .get(parsed.data.resumeId, userId) as { id: string; raw_text: string } | undefined;
      if (!resumeRow) {
        res.status(404).json({ error: "Selected resume not found", code: "RESUME_NOT_FOUND" });
        return;
      }
      linkedResumeId = resumeRow.id;
      resumeText = resumeRow.raw_text;
    }

    const { analysis } = await analyzeJobDescription({
      title: parsed.data.title.trim(),
      company: parsed.data.company?.trim() || "",
      jdText: parsed.data.rawText.trim(),
      resumeText,
    });

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO job_descriptions (id, user_id, resume_id, title, company, raw_text, analysis_json, match_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      linkedResumeId,
      parsed.data.title.trim(),
      parsed.data.company?.trim() || "",
      parsed.data.rawText.trim(),
      JSON.stringify(analysis),
      Math.round(analysis.matchScore)
    );

    res.status(201).json({
      id,
      title: parsed.data.title.trim(),
      company: parsed.data.company?.trim() || "",
      resumeId: linkedResumeId,
      matchScore: Math.round(analysis.matchScore),
      analysis,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Job description analysis failed";
    res.status(500).json({ error: message, code: "JD_ANALYSIS_FAILED" });
  }
});

router.get("/jd", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, resume_id, title, company, raw_text, analysis_json, match_score, created_at
       FROM job_descriptions WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    jobDescriptions: rows.map((r) => ({
      id: r.id,
      resumeId: r.resume_id,
      title: r.title,
      company: r.company,
      rawText: r.raw_text,
      matchScore: r.match_score,
      analysis: JSON.parse(String(r.analysis_json)),
      createdAt: r.created_at,
    })),
  });
});

router.delete("/jd/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db
    .prepare("DELETE FROM job_descriptions WHERE id = ? AND user_id = ?")
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Job description not found", code: "NOT_FOUND" });
    return;
  }
  res.json({ deleted: true });
});

export default router;
