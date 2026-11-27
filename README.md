# MockMate — AI Interview Intelligence Platform

MockMate is a full-stack, real-time AI interview preparation platform built with React, TypeScript, Tailwind CSS, Recharts, Monaco Editor, Express, WebSockets, SQLite (`node:sqlite`), and the Google Gemini API (`@google/genai`).

## Core Capabilities

- **Adaptive AI Interviewer**: Conducts Technical, Programming, System Design, Database, CS Fundamentals, Behavioral (STAR), HR, Product Management, and Project Deep-Dive interviews while remembering full session conversation context.
- **Adaptive Difficulty Engine**: Dynamically transitions across `Beginner`, `Intermediate`, `Advanced`, and `Expert` tiers (`increase`, `clarify`, `probe_fundamentals`, `recommend_revision`, `advance`) and stores decision reasoning in SQLite.
- **Real-Time Voice Interview Studio**: Uses Web Audio API (`AnalyserNode`) for real microphone energy metering, Web Speech API live recognition + `MediaRecorder` fallback to Gemini audio transcription (`gemini-3.5-transcribe`), filler-word counting (`um`, `uh`, `actually`, `basically`), speaking pace (WPM), pause detection, and interviewer TTS (`gemini-3.8-flash-lite-tts`).
- **7-Dimension Rubric & STAR Analyzer**: Scores every response across Technical Correctness, Relevance, Completeness, Logical Structure, Clarity, Communication Quality, and Practical Understanding with verbatim evidence quotes.
- **Resume & JD Skill Gap Intelligence**: Parses uploaded PDF, DOCX, and TXT resumes and compares them against job descriptions using grounded document evidence.
- **Live Coding Studio**: Monaco Code Editor supporting Python, Java, and C++ with AI-generated problems, time/space complexity analysis, and edge-case reviews. *(Live execution requires an external isolated sandbox via `CODE_SANDBOX_URL`; untrusted code is never executed on the main server.)*
- **Performance Analytics & Learning Roadmap**: Interactive Recharts score trends, session comparisons, recurring concept gaps, transparent Readiness Indicator, and a trackable multi-day study roadmap.

## Local Development

1. Configure environment variables (see `.env.example`):
   - `GEMINI_API_KEY`: Required for AI interview, resume, coding, speech, and roadmap services.
   - `CODE_SANDBOX_URL` (optional): External isolated execution endpoint (e.g., Judge0 CE).

2. Install dependencies & run:
   ```bash
   npm install
   npm run dev
   ```
   The unified Express + WebSocket + Vite server listens on `http://localhost:3000`.

3. Optional non-sensitive sample user seed:
   ```bash
   npx tsx server/seed.ts
   ```

## Testing & Verification

```bash
npm run lint
npm run test
npm run build
```
