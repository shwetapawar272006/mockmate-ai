import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { z } from "zod";
import { config } from "./config.ts";

export class AiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 502, code = "AI_SERVICE_ERROR") {
    super(message);
    this.name = "AiServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || config.geminiApiKey || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new AiServiceError(
      "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to enable AI interview intelligence.",
      503,
      "GEMINI_KEY_MISSING"
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedClient;
}

export interface TokenUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

function extractUsage(resp: unknown): TokenUsage {
  const meta = (resp as { usageMetadata?: Record<string, number> })?.usageMetadata;
  return {
    promptTokens: meta?.promptTokenCount ?? 0,
    candidatesTokens: meta?.candidatesTokenCount ?? 0,
    totalTokens: meta?.totalTokenCount ?? 0,
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3, timeoutMs = 45000): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new AiServiceError("AI request timed out", 504, "AI_TIMEOUT")), timeoutMs)
        ),
      ]);
      return result;
    } catch (err: unknown) {
      lastErr = err;
      if (err instanceof AiServiceError && err.code === "GEMINI_KEY_MISSING") {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthErr =
        msg.includes("API_KEY_INVALID") ||
        msg.includes("PERMISSION_DENIED") ||
        msg.includes("403");
      if (isAuthErr) {
        throw new AiServiceError(
          "Gemini API rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.",
          403,
          "GEMINI_AUTH_ERROR"
        );
      }
      if (attempt < maxAttempts) {
        const delayMs = 600 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  if (lastErr instanceof AiServiceError) throw lastErr;
  const message = lastErr instanceof Error ? lastErr.message : "Unknown AI service failure";
  throw new AiServiceError(`AI service unavailable: ${message}`, 502, "AI_UNAVAILABLE");
}

function parseJsonStrict<T>(rawText: string | undefined, schema: z.ZodType<T>, contextLabel: string): T {
  const trimmed = (rawText || "").trim();
  if (!trimmed) {
    throw new AiServiceError(`Empty response received from AI during ${contextLabel}`, 502, "AI_EMPTY_RESPONSE");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```json\s*([\s\S]*?)```/i) || trimmed.match(/\{[\s\S]*\}/);
    if (!fenced) {
      throw new AiServiceError(`Malformed JSON returned during ${contextLabel}`, 502, "AI_INVALID_JSON");
    }
    try {
      parsed = JSON.parse(fenced[1] ?? fenced[0]);
    } catch {
      throw new AiServiceError(`Unable to parse AI JSON output during ${contextLabel}`, 502, "AI_INVALID_JSON");
    }
  }
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new AiServiceError(
      `AI output failed schema validation (${contextLabel}): ${validated.error.issues[0]?.message || "invalid shape"}`,
      502,
      "AI_SCHEMA_MISMATCH"
    );
  }
  return validated.data;
}

// ============================================================================
// 1. INTERVIEW QUESTION GENERATION
// ============================================================================

const GeneratedQuestionSchema = z.object({
  questionText: z.string().min(10),
  topic: z.string().min(2),
  questionType: z.string().min(2),
  rationale: z.string().min(5),
  isFollowup: z.boolean(),
});

export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export interface QuestionGenContext {
  category: string;
  jobRole: string;
  experienceLevel: string;
  targetCompany?: string;
  difficulty: string;
  pressureMode: boolean;
  sequenceIndex: number;
  questionLimit: number;
  resumeSummary?: string;
  jdSummary?: string;
  projectContext?: string;
  weakHistoryTopics?: string[];
  conversationHistory: Array<{
    questionText: string;
    answerText?: string;
    score?: number;
    missingConcepts?: string[];
    difficulty: string;
  }>;
  adaptationDirective?: string;
}

export async function generateInterviewQuestion(
  ctx: QuestionGenContext
): Promise<{ question: GeneratedQuestion; usage: TokenUsage }> {
  const ai = getAiClient();
  const historyBlock =
    ctx.conversationHistory.length === 0
      ? "No questions asked yet. Generate the opening question tailored to the role, category, and candidate context."
      : ctx.conversationHistory
          .map(
            (turn, idx) =>
              `Turn ${idx + 1} [${turn.difficulty}]:\nInterviewer: ${turn.questionText}\nCandidate: ${
                turn.answerText || "(pending)"
              }\nScore: ${turn.score ?? "N/A"}/100 | Missing concepts: ${(turn.missingConcepts || []).join(", ") || "None"}`
          )
          .join("\n\n");

  const systemInstruction = `You are a senior, perceptive human interviewer conducting a ${ctx.category} interview for a ${ctx.jobRole} candidate (${ctx.experienceLevel}).
${ctx.targetCompany ? `Target company context: ${ctx.targetCompany}. Focus on realistic role competencies without claiming access to confidential or proprietary question banks.` : ""}
${ctx.pressureMode ? "STRICT PRESSURE MODE ACTIVE: Be incisive, probe edge cases, and ask the candidate to defend trade-offs or vague statements." : "Be professional, clear, and conversational."}
CRITICAL RULES:
- Remember the entire interview history below. Never ask a random unrelated question when follow-up or deeper probing is appropriate.
- Match the current difficulty level strictly: ${ctx.difficulty} (Beginner | Intermediate | Advanced | Expert).
- Question ${ctx.sequenceIndex + 1} of ${ctx.questionLimit}.
- Ask ONE focused, concrete question (no multi-part laundry lists).
- If adaptationDirective is provided, follow it precisely.`;

  const prompt = `Candidate Context:
- Resume Highlights: ${ctx.resumeSummary || "Not provided"}
- Job Description Highlights: ${ctx.jdSummary || "Not provided"}
- Project Deep-Dive Notes: ${ctx.projectContext || "Not provided"}
- Previously Weak Topics from Long-Term Memory: ${(ctx.weakHistoryTopics || []).join(", ") || "None recorded"}
- Adaptation Directive: ${ctx.adaptationDirective || "Standard progression"}

Current Interview Conversation History:
${historyBlock}

Generate the next interview question now.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questionText: { type: Type.STRING, description: "The single interview question to ask the candidate." },
            topic: { type: Type.STRING, description: "Short 2-4 word topic name (e.g., Distributed Caching, Conflict Resolution)." },
            questionType: { type: Type.STRING, description: "Type such as technical, behavioral, system_design, project_deep_dive, followup." },
            rationale: { type: Type.STRING, description: "Why this question was chosen given the candidate's previous response or profile." },
            isFollowup: { type: Type.BOOLEAN, description: "True if this directly follows up on the candidate's prior answer." },
          },
          required: ["questionText", "topic", "questionType", "rationale", "isFollowup"],
        },
      },
    })
  );

  return {
    question: parseJsonStrict(response.text, GeneratedQuestionSchema, "question_generation"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 2. ANSWER EVALUATION & ADAPTIVE DIFFICULTY ENGINE
// ============================================================================

const EvaluationOutputSchema = z.object({
  overallScore: z.number().min(0).max(100),
  technicalCorrectness: z.number().min(0).max(100),
  relevance: z.number().min(0).max(100),
  completeness: z.number().min(0).max(100),
  logicalStructure: z.number().min(0).max(100),
  clarity: z.number().min(0).max(100),
  communicationQuality: z.number().min(0).max(100),
  practicalUnderstanding: z.number().min(0).max(100),
  starAnalysis: z
    .object({
      applicable: z.boolean(),
      situationScore: z.number().min(0).max(100),
      taskScore: z.number().min(0).max(100),
      actionScore: z.number().min(0).max(100),
      resultScore: z.number().min(0).max(100),
      missingComponents: z.array(z.string()),
      feedback: z.string(),
    })
    .optional(),
  strengths: z.array(z.string()),
  missingConcepts: z.array(z.string()),
  incorrectStatements: z.array(z.string()),
  improvements: z.array(z.string()),
  strongerAnswer: z.string(),
  evidenceQuotes: z.array(z.string()),
  adaptationDecision: z.enum([
    "increase",
    "clarify",
    "probe_fundamentals",
    "recommend_revision",
    "advance",
    "maintain",
  ]),
  nextDifficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Expert"]),
  adaptationReason: z.string(),
  assessedSkills: z.array(
    z.object({
      skillName: z.string(),
      score: z.number().min(0).max(100),
    })
  ),
});

export type EvaluationOutput = z.infer<typeof EvaluationOutputSchema>;

export async function evaluateCandidateAnswer(params: {
  category: string;
  jobRole: string;
  experienceLevel: string;
  currentDifficulty: string;
  pressureMode: boolean;
  questionText: string;
  topic: string;
  answerText: string;
  previousScores: number[];
  speechMetrics?: {
    durationSeconds: number;
    wordsPerMinute: number;
    pauseCount: number;
    fillerWords: Record<string, number>;
  };
}): Promise<{ evaluation: EvaluationOutput; usage: TokenUsage }> {
  const ai = getAiClient();
  const isBehavioral = /hr|behavioral|product/i.test(params.category);

  const systemInstruction = `You are a rigorous interview evaluation engine. Evaluate the candidate's actual response objectively using rubric-backed scoring from 0 to 100 across 7 independent dimensions.
RULES:
- Never assign arbitrary or inflated scores. If an answer is empty, off-topic, or factually wrong, score it accurately (e.g., 10-40).
- Quote verbatim evidence from the candidate's actual answer in evidenceQuotes.
- Do NOT claim to measure emotion or facial expressions.
- For Behavioral/HR/PM interviews, set starAnalysis.applicable = true and evaluate Situation, Task, Action, and Result separately. For purely technical questions, set starAnalysis.applicable = false and 0s.
- Apply Adaptive Difficulty Engine rules based on current difficulty (${params.currentDifficulty}) and recent scores [${params.previousScores.join(", ")}]:
  * Strong answer (>=80): "increase" (step up difficulty one level if below Expert) or "advance" if consistent improvement.
  * Partially correct (55-79): "clarify" (keep difficulty, ask follow-up to clarify gaps).
  * Incorrect (<55): "probe_fundamentals" (step down difficulty if above Beginner to test underlying concept).
  * Repeated mistakes (2+ scores <60): "recommend_revision" (step down and flag concept for revision).`;

  const prompt = `Interview Context:
- Category: ${params.category}
- Role: ${params.jobRole} (${params.experienceLevel})
- Current Difficulty: ${params.currentDifficulty}
- Pressure Mode: ${params.pressureMode ? "Strict" : "Standard"}
- Behavioral STAR Expected: ${isBehavioral ? "Yes" : "Optional"}
- Topic: ${params.topic}
- Question Asked: ${params.questionText}
${params.speechMetrics ? `- Delivery Telemetry: ${params.speechMetrics.durationSeconds}s, ${params.speechMetrics.wordsPerMinute} WPM, ${params.speechMetrics.pauseCount} long pauses, filler counts: ${JSON.stringify(params.speechMetrics.fillerWords)}` : ""}

Candidate's Answer:
"""
${params.answerText}
"""

Provide structured rubric evaluation and next difficulty decision.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER },
            technicalCorrectness: { type: Type.INTEGER },
            relevance: { type: Type.INTEGER },
            completeness: { type: Type.INTEGER },
            logicalStructure: { type: Type.INTEGER },
            clarity: { type: Type.INTEGER },
            communicationQuality: { type: Type.INTEGER },
            practicalUnderstanding: { type: Type.INTEGER },
            starAnalysis: {
              type: Type.OBJECT,
              properties: {
                applicable: { type: Type.BOOLEAN },
                situationScore: { type: Type.INTEGER },
                taskScore: { type: Type.INTEGER },
                actionScore: { type: Type.INTEGER },
                resultScore: { type: Type.INTEGER },
                missingComponents: { type: Type.ARRAY, items: { type: Type.STRING } },
                feedback: { type: Type.STRING },
              },
              required: [
                "applicable",
                "situationScore",
                "taskScore",
                "actionScore",
                "resultScore",
                "missingComponents",
                "feedback",
              ],
            },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            incorrectStatements: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            strongerAnswer: { type: Type.STRING },
            evidenceQuotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            adaptationDecision: { type: Type.STRING },
            nextDifficulty: { type: Type.STRING },
            adaptationReason: { type: Type.STRING },
            assessedSkills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skillName: { type: Type.STRING },
                  score: { type: Type.INTEGER },
                },
                required: ["skillName", "score"],
              },
            },
          },
          required: [
            "overallScore",
            "technicalCorrectness",
            "relevance",
            "completeness",
            "logicalStructure",
            "clarity",
            "communicationQuality",
            "practicalUnderstanding",
            "strengths",
            "missingConcepts",
            "incorrectStatements",
            "improvements",
            "strongerAnswer",
            "evidenceQuotes",
            "adaptationDecision",
            "nextDifficulty",
            "adaptationReason",
            "assessedSkills",
          ],
        },
      },
    })
  );

  return {
    evaluation: parseJsonStrict(response.text, EvaluationOutputSchema, "answer_evaluation"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 3. RESUME INTELLIGENCE (PDF Multimodal + DOCX/TXT Text)
// ============================================================================

const ResumeIntelligenceSchema = z.object({
  extractedText: z.string(),
  parsed: z.object({
    candidateName: z.string(),
    summary: z.string(),
    skills: z.array(z.string()),
    programmingLanguages: z.array(z.string()),
    toolsAndTechnologies: z.array(z.string()),
    certifications: z.array(z.string()),
    education: z.array(
      z.object({
        institution: z.string(),
        degree: z.string(),
        period: z.string(),
      })
    ),
    experience: z.array(
      z.object({
        company: z.string(),
        role: z.string(),
        period: z.string(),
        highlights: z.array(z.string()),
      })
    ),
    projects: z.array(
      z.object({
        name: z.string(),
        technologies: z.array(z.string()),
        description: z.string(),
      })
    ),
  }),
  analysis: z.object({
    overallReadinessSummary: z.string(),
    skillStrengthReport: z.array(
      z.object({
        skill: z.string(),
        strengthLevel: z.enum(["Strong", "Moderate", "Developing"]),
        evidence: z.string(),
      })
    ),
    missingSkills: z.array(z.string()),
    projectQuestions: z.array(z.string()),
    technicalQuestions: z.array(z.string()),
    preparationRoadmap: z.array(
      z.object({
        step: z.number(),
        focusArea: z.string(),
        actionItem: z.string(),
      })
    ),
  }),
});

export type ResumeIntelligence = z.infer<typeof ResumeIntelligenceSchema>;

export async function parseAndAnalyzeResume(params: {
  targetRole: string;
  mimeType: string;
  rawText?: string;
  pdfBase64?: string;
}): Promise<{ result: ResumeIntelligence; usage: TokenUsage }> {
  const ai = getAiClient();

  const systemInstruction = `You are a technical resume intelligence parser and career analyst.
CRITICAL GROUNDING RULES:
- Extract ONLY information directly evidenced in the uploaded resume.
- NEVER invent qualifications, employers, degrees, metrics, or projects not present in the document.
- If a section (e.g. certifications) is absent in the resume, return an empty array [].
- Tailor missingSkills, projectQuestions, technicalQuestions, and preparationRoadmap to the candidate's target role (${params.targetRole}) while strictly grounding questions in the actual projects and skills listed.`;

  const instructionText = `Analyze this resume for a candidate targeting: ${params.targetRole}.
Return the full extracted plain text (extractedText), structured parsed fields, and grounded analysis.`;

  const contents =
    params.pdfBase64 && params.mimeType === "application/pdf"
      ? {
          parts: [
            { inlineData: { mimeType: "application/pdf", data: params.pdfBase64 } },
            { text: instructionText },
          ],
        }
      : `${instructionText}\n\nRESUME DOCUMENT TEXT:\n"""\n${params.rawText || ""}\n"""`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: { type: Type.STRING },
            parsed: {
              type: Type.OBJECT,
              properties: {
                candidateName: { type: Type.STRING },
                summary: { type: Type.STRING },
                skills: { type: Type.ARRAY, items: { type: Type.STRING } },
                programmingLanguages: { type: Type.ARRAY, items: { type: Type.STRING } },
                toolsAndTechnologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
                education: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      institution: { type: Type.STRING },
                      degree: { type: Type.STRING },
                      period: { type: Type.STRING },
                    },
                    required: ["institution", "degree", "period"],
                  },
                },
                experience: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      company: { type: Type.STRING },
                      role: { type: Type.STRING },
                      period: { type: Type.STRING },
                      highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ["company", "role", "period", "highlights"],
                  },
                },
                projects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                      description: { type: Type.STRING },
                    },
                    required: ["name", "technologies", "description"],
                  },
                },
              },
              required: [
                "candidateName",
                "summary",
                "skills",
                "programmingLanguages",
                "toolsAndTechnologies",
                "certifications",
                "education",
                "experience",
                "projects",
              ],
            },
            analysis: {
              type: Type.OBJECT,
              properties: {
                overallReadinessSummary: { type: Type.STRING },
                skillStrengthReport: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      skill: { type: Type.STRING },
                      strengthLevel: { type: Type.STRING },
                      evidence: { type: Type.STRING },
                    },
                    required: ["skill", "strengthLevel", "evidence"],
                  },
                },
                missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                projectQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                technicalQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                preparationRoadmap: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      step: { type: Type.INTEGER },
                      focusArea: { type: Type.STRING },
                      actionItem: { type: Type.STRING },
                    },
                    required: ["step", "focusArea", "actionItem"],
                  },
                },
              },
              required: [
                "overallReadinessSummary",
                "skillStrengthReport",
                "missingSkills",
                "projectQuestions",
                "technicalQuestions",
                "preparationRoadmap",
              ],
            },
          },
          required: ["extractedText", "parsed", "analysis"],
        },
      },
    })
  );

  return {
    result: parseJsonStrict(response.text, ResumeIntelligenceSchema, "resume_analysis"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 4. JOB DESCRIPTION SKILL GAP ANALYZER
// ============================================================================

const JdAnalysisSchema = z.object({
  matchScore: z.number().min(0).max(100),
  summary: z.string(),
  requiredSkills: z.array(z.string()),
  matchedSkills: z.array(
    z.object({
      skill: z.string(),
      jdRequirement: z.string(),
      resumeEvidence: z.string(),
    })
  ),
  missingSkills: z.array(
    z.object({
      skill: z.string(),
      priority: z.enum(["High", "Medium", "Low"]),
      jdEvidence: z.string(),
      recommendation: z.string(),
    })
  ),
  tailoredInterviewTopics: z.array(z.string()),
  sampleQuestions: z.array(z.string()),
});

export type JdAnalysis = z.infer<typeof JdAnalysisSchema>;

export async function analyzeJobDescription(params: {
  title: string;
  company: string;
  jdText: string;
  resumeText?: string;
}): Promise<{ analysis: JdAnalysis; usage: TokenUsage }> {
  const ai = getAiClient();

  const systemInstruction = `You are a technical hiring bar analyst comparing a job description against a candidate's actual resume.
CRITICAL RULES:
- Cite concrete verbatim evidence from the job description and the resume.
- Never fabricate resume experience to inflate matchScore.
- If no resume is provided, evaluate requiredSkills and list missingSkills transparently with "No resume linked yet" as evidence.`;

  const prompt = `Job Title: ${params.title}
Company: ${params.company || "Not specified"}

JOB DESCRIPTION:
"""
${params.jdText}
"""

CANDIDATE RESUME:
"""
${params.resumeText || "No resume provided."}
"""`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchScore: { type: Type.INTEGER },
            summary: { type: Type.STRING },
            requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            matchedSkills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.STRING },
                  jdRequirement: { type: Type.STRING },
                  resumeEvidence: { type: Type.STRING },
                },
                required: ["skill", "jdRequirement", "resumeEvidence"],
              },
            },
            missingSkills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  jdEvidence: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                },
                required: ["skill", "priority", "jdEvidence", "recommendation"],
              },
            },
            tailoredInterviewTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            sampleQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            "matchScore",
            "summary",
            "requiredSkills",
            "matchedSkills",
            "missingSkills",
            "tailoredInterviewTopics",
            "sampleQuestions",
          ],
        },
      },
    })
  );

  return {
    analysis: parseJsonStrict(response.text, JdAnalysisSchema, "jd_analysis"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 5. LIVE CODING PROBLEM & CODE REVIEW
// ============================================================================

const CodingProblemSchema = z.object({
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
});

export type CodingProblem = z.infer<typeof CodingProblemSchema>;

export async function generateCodingProblem(params: {
  difficulty: string;
  topic: string;
  jobRole: string;
}): Promise<{ problem: CodingProblem; usage: TokenUsage }> {
  const ai = getAiClient();

  const prompt = `Create a realistic coding interview problem for a ${params.jobRole} candidate.
Topic focus: ${params.topic || "Arrays, Hash Maps, or Trees"}
Target Difficulty: ${params.difficulty} (map to Easy, Medium, or Hard).
Provide clean starter code templates for Python, Java, and C++, 2 clear sample test cases, and 3 hidden edge-case test descriptions.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            topic: { type: Type.STRING },
            statement: { type: Type.STRING },
            constraints: { type: Type.ARRAY, items: { type: Type.STRING } },
            sampleCases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  input: { type: Type.STRING },
                  output: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ["input", "output", "explanation"],
              },
            },
            hiddenTestDescriptions: { type: Type.ARRAY, items: { type: Type.STRING } },
            starterCode: {
              type: Type.OBJECT,
              properties: {
                python: { type: Type.STRING },
                java: { type: Type.STRING },
                cpp: { type: Type.STRING },
              },
              required: ["python", "java", "cpp"],
            },
          },
          required: [
            "title",
            "difficulty",
            "topic",
            "statement",
            "constraints",
            "sampleCases",
            "hiddenTestDescriptions",
            "starterCode",
          ],
        },
      },
    })
  );

  return {
    problem: parseJsonStrict(response.text, CodingProblemSchema, "coding_problem"),
    usage: extractUsage(response),
  };
}

const CodeReviewSchema = z.object({
  score: z.number().min(0).max(100),
  correctnessAssessment: z.string(),
  timeComplexity: z.string(),
  spaceComplexity: z.string(),
  optimalComplexity: z.string(),
  edgeCasesHandled: z.array(z.string()),
  edgeCasesMissed: z.array(z.string()),
  codeQualityFeedback: z.array(z.string()),
  suggestedRefactor: z.string(),
});

export type CodeReview = z.infer<typeof CodeReviewSchema>;

export async function reviewCodingSubmission(params: {
  problem: CodingProblem;
  language: string;
  sourceCode: string;
}): Promise<{ review: CodeReview; usage: TokenUsage }> {
  const ai = getAiClient();

  const prompt = `Review the candidate's ${params.language} solution for the problem below.
Do NOT pretend tests executed; perform an accurate static algorithmic analysis, trace edge cases, evaluate correctness, and determine exact time and space complexity.

Problem: ${params.problem.title}
Statement: ${params.problem.statement}
Hidden Edge Cases to Check: ${params.problem.hiddenTestDescriptions.join(" | ")}

Candidate Code (${params.language}):
\`\`\`${params.language}
${params.sourceCode}
\`\`\``;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            correctnessAssessment: { type: Type.STRING },
            timeComplexity: { type: Type.STRING },
            spaceComplexity: { type: Type.STRING },
            optimalComplexity: { type: Type.STRING },
            edgeCasesHandled: { type: Type.ARRAY, items: { type: Type.STRING } },
            edgeCasesMissed: { type: Type.ARRAY, items: { type: Type.STRING } },
            codeQualityFeedback: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedRefactor: { type: Type.STRING },
          },
          required: [
            "score",
            "correctnessAssessment",
            "timeComplexity",
            "spaceComplexity",
            "optimalComplexity",
            "edgeCasesHandled",
            "edgeCasesMissed",
            "codeQualityFeedback",
            "suggestedRefactor",
          ],
        },
      },
    })
  );

  return {
    review: parseJsonStrict(response.text, CodeReviewSchema, "code_review"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 6. PERSONALIZED LEARNING ROADMAP
// ============================================================================

const RoadmapOutputSchema = z.object({
  title: z.string(),
  summary: z.string(),
  tasks: z.array(
    z.object({
      dayNumber: z.number().min(1).max(14),
      topic: z.string(),
      taskTitle: z.string(),
      description: z.string(),
      resourceHint: z.string(),
    })
  ),
});

export type RoadmapOutput = z.infer<typeof RoadmapOutputSchema>;

export async function generateLearningRoadmap(params: {
  targetRole: string;
  weakSkills: Array<{ skill: string; score: number }>;
  missingConcepts: string[];
  recentScore: number | null;
}): Promise<{ roadmap: RoadmapOutput; usage: TokenUsage }> {
  const ai = getAiClient();

  const prompt = `Build a concrete 5-to-7 day personalized interview preparation roadmap for a ${params.targetRole} candidate.
Recent Interview Average Score: ${params.recentScore !== null ? `${Math.round(params.recentScore)}/100` : "No completed interviews yet"}
Weakest Assessed Skills: ${params.weakSkills.map((w) => `${w.skill} (${Math.round(w.score)}/100)`).join(", ") || "General core engineering"}
Recurring Missing Concepts: ${params.missingConcepts.join(", ") || "None identified yet"}

Make each day specific, actionable, and measurable (e.g., Day 1: Revise SQL Window Functions & Indexing, final day: Attend targeted mock interview).`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayNumber: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  taskTitle: { type: Type.STRING },
                  description: { type: Type.STRING },
                  resourceHint: { type: Type.STRING },
                },
                required: ["dayNumber", "topic", "taskTitle", "description", "resourceHint"],
              },
            },
          },
          required: ["title", "summary", "tasks"],
        },
      },
    })
  );

  return {
    roadmap: parseJsonStrict(response.text, RoadmapOutputSchema, "learning_roadmap"),
    usage: extractUsage(response),
  };
}

// ============================================================================
// 7. SPEECH TRANSCRIPTION & TTS
// ============================================================================

export async function transcribeAudioClip(params: {
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-3.5-transcribe",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || "audio/webm",
              data: params.base64Audio,
            },
          },
          {
            text: "Transcribe the spoken interview response verbatim, preserving filler words like um, uh, actually, and basically.",
          },
        ],
      },
    })
  );
  return (response.text || "").trim();
}

export async function generateSpeechAudio(text: string): Promise<string> {
  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text,
              speechMetadata: {
                style: "Calm, articulate technical interviewer",
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Charon" },
          },
        },
      },
    })
  );
  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new AiServiceError("TTS engine returned empty audio output", 502, "TTS_EMPTY");
  }
  return base64Audio;
}
