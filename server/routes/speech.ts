import { Router } from "express";
import { z } from "zod";
import { AiServiceError, generateSpeechAudio, transcribeAudioClip } from "../ai.ts";
import { type AuthenticatedRequest, rateLimit, requireAuth } from "../auth.ts";

const router = Router();

const TranscribeSchema = z.object({
  base64Audio: z.string().min(10).max(15_000_000),
  mimeType: z.string().default("audio/webm"),
});

const TtsSchema = z.object({
  text: z.string().min(1).max(2000),
});

router.post("/transcribe", requireAuth, rateLimit(60_000, 30), async (req: AuthenticatedRequest, res) => {
  const parsed = TranscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid audio payload required", code: "VALIDATION_ERROR" });
    return;
  }

  try {
    const transcript = await transcribeAudioClip(parsed.data);
    res.json({ transcript });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Audio transcription failed";
    res.status(500).json({ error: message, code: "TRANSCRIBE_FAILED" });
  }
});

router.post("/tts", requireAuth, rateLimit(60_000, 30), async (req: AuthenticatedRequest, res) => {
  const parsed = TtsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Text is required for speech synthesis", code: "VALIDATION_ERROR" });
    return;
  }

  try {
    const audioBase64 = await generateSpeechAudio(parsed.data.text);
    res.json({ audioBase64, mimeType: "audio/wav" });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : "Speech synthesis failed";
    res.status(500).json({ error: message, code: "TTS_FAILED" });
  }
});

export default router;
