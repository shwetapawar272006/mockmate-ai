import express from "express";
import { config } from "./config.ts";
import { initDb } from "./db.ts";
import analyticsRoutes from "./routes/analytics.ts";
import authRoutes from "./routes/auth.ts";
import codingRoutes from "./routes/coding.ts";
import interviewRoutes from "./routes/interviews.ts";
import resumeRoutes from "./routes/resumes.ts";
import speechRoutes from "./routes/speech.ts";

export function createApp(options?: { dbPath?: string }) {
  initDb(options?.dbPath);

  const app = express();
  app.set("trust proxy", true);

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    const origin = req.headers.origin;
    if (origin) {
      const allowedOrigins = new Set<string>([config.appUrl]);
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      if (host) {
        allowedOrigins.add(`https://${host}`);
        allowedOrigins.add(`http://${host}`);
      }
      if (allowedOrigins.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
      }
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    const hasGemini =
      Boolean(process.env.GEMINI_API_KEY) &&
      process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY";
    res.json({
      status: "ok",
      aiConfigured: hasGemini,
      codeSandboxAvailable: Boolean(config.codeSandboxUrl),
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api", resumeRoutes);
  app.use("/api/interviews", interviewRoutes);
  app.use("/api/coding", codingRoutes);
  app.use("/api", analyticsRoutes);
  app.use("/api/speech", speechRoutes);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found", code: "NOT_FOUND" });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : "Internal server error";
    res.status(500).json({ error: message, code: "INTERNAL_ERROR" });
  });

  return app;
}
