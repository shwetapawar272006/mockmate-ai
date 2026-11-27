export type Difficulty = "Beginner" | "Intermediate" | "Advanced" | "Expert";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

export interface UserProfile {
  targetRole: string;
  experienceLevel: string;
  targetCompany: string;
  bio: string;
  preferredDifficulty: Difficulty;
  theme: "light" | "dark";
  voiceEnabled: boolean;
}

export interface ResumeRecord {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
  parsed: {
    candidateName: string;
    summary: string;
    skills: string[];
    programmingLanguages: string[];
    toolsAndTechnologies: string[];
    certifications: string[];
    education: Array<{ institution: string; degree: string; period: string }>;
    experience: Array<{
      company: string;
      role: string;
      period: string;
      highlights: string[];
    }>;
    projects: Array<{ name: string; technologies: string[]; description: string }>;
  };
  analysis: {
    overallReadinessSummary: string;
    skillStrengthReport: Array<{
      skill: string;
      strengthLevel: "Strong" | "Moderate" | "Developing";
      evidence: string;
    }>;
    missingSkills: string[];
    projectQuestions: string[];
    technicalQuestions: string[];
    preparationRoadmap: Array<{ step: number; focusArea: string; actionItem: string }>;
  };
}

export interface JobDescriptionRecord {
  id: string;
  resumeId: string | null;
  title: string;
  company: string;
  rawText: string;
  matchScore: number;
  createdAt: string;
  analysis: {
    matchScore: number;
    summary: string;
    requiredSkills: string[];
    matchedSkills: Array<{
      skill: string;
      jdRequirement: string;
      resumeEvidence: string;
    }>;
    missingSkills: Array<{
      skill: string;
      priority: "High" | "Medium" | "Low";
      jdEvidence: string;
      recommendation: string;
    }>;
    tailoredInterviewTopics: string[];
    sampleQuestions: string[];
  };
}

export interface StarAnalysis {
  applicable: boolean;
  situationScore: number;
  taskScore: number;
  actionScore: number;
  resultScore: number;
  missingComponents: string[];
  feedback: string;
}

export interface AnswerEvaluation {
  id: string;
  overallScore: number;
  technicalCorrectness: number;
  relevance: number;
  completeness: number;
  logicalStructure: number;
  clarity: number;
  communicationQuality: number;
  practicalUnderstanding: number;
  starAnalysis: StarAnalysis | null;
  strengths: string[];
  missingConcepts: string[];
  incorrectStatements: string[];
  improvements: string[];
  strongerAnswer: string;
  evidenceQuotes: string[];
  adaptationDecision: string;
  adaptationReason: string;
  nextDifficulty: Difficulty;
}

export interface InterviewTurn {
  question: {
    id: string;
    sequenceIndex: number;
    questionType: string;
    difficulty: Difficulty;
    topic: string;
    questionText: string;
    rationale: string;
    isFollowup: boolean;
    createdAt: string;
  };
  answer: {
    id: string;
    answerText: string;
    inputMode: "text" | "voice";
    durationSeconds: number;
    wordsPerMinute: number;
    pauseCount: number;
    fillerWords: Record<string, number>;
    createdAt: string;
  } | null;
  evaluation: AnswerEvaluation | null;
}

export interface InterviewDetail {
  id: string;
  title: string;
  category: string;
  jobRole: string;
  experienceLevel: string;
  targetCompany: string;
  durationMinutes: number;
  questionLimit: number;
  initialDifficulty: Difficulty;
  currentDifficulty: Difficulty;
  pressureMode: boolean;
  voiceMode: boolean;
  resumeId: string | null;
  jdId: string | null;
  projectContext: string;
  status: "in_progress" | "completed";
  overallScore: number | null;
  technicalScore: number | null;
  communicationScore: number | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  session: {
    activeQuestionIndex: number;
    elapsedSeconds: number;
    isPaused: boolean;
    difficultyHistory: Array<{
      questionIndex: number;
      difficulty: Difficulty;
      decision?: string;
      reason: string;
    }>;
  } | null;
  turns: InterviewTurn[];
}

export interface InterviewSummary {
  id: string;
  title: string;
  category: string;
  jobRole: string;
  experienceLevel: string;
  targetCompany: string;
  durationMinutes: number;
  questionLimit: number;
  initialDifficulty: Difficulty;
  currentDifficulty: Difficulty;
  pressureMode: boolean;
  voiceMode: boolean;
  status: "in_progress" | "completed";
  overallScore: number | null;
  technicalScore: number | null;
  communicationScore: number | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

export interface CodingProblem {
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topic: string;
  statement: string;
  constraints: string[];
  sampleCases: Array<{ input: string; output: string; explanation: string }>;
  hiddenTestDescriptions: string[];
  starterCode: { python: string; java: string; cpp: string };
}

export interface CodeReview {
  score: number;
  correctnessAssessment: string;
  timeComplexity: string;
  spaceComplexity: string;
  optimalComplexity: string;
  edgeCasesHandled: string[];
  edgeCasesMissed: string[];
  codeQualityFeedback: string[];
  suggestedRefactor: string;
}

export interface AnalyticsOverview {
  summary: {
    totalInterviews: number;
    completedInterviews: number;
    completionRate: number;
    avgScore: number;
    avgTechnical: number;
    avgCommunication: number;
    accuracyPct: number;
    improvementDelta: number;
    resumeCount: number;
  };
  strongestSkills: Array<{
    skill: string;
    category: string;
    score: number;
    evidenceCount: number;
  }>;
  weakestSkills: Array<{
    skill: string;
    category: string;
    score: number;
    evidenceCount: number;
  }>;
  allSkills: Array<{
    skill: string;
    category: string;
    score: number;
    evidenceCount: number;
  }>;
  recurringMistakes: Array<{ concept: string; count: number }>;
  historySeries: Array<{
    index: number;
    date: string;
    title: string;
    category: string;
    overall: number;
    technical: number;
    communication: number;
  }>;
  readinessIndicator: {
    score: number;
    label: string;
    factors: {
      recentAverage: number;
      technicalPerformance: number;
      skillCoverage: number;
      consistency: number;
      trendDelta: number;
    };
    evidenceCount: number;
    limitationNote: string;
  };
}

export interface LearningTask {
  id: string;
  dayNumber: number;
  topic: string;
  taskTitle: string;
  description: string;
  resourceHint: string;
  status: "pending" | "completed";
  mastered: boolean;
  completedAt: string | null;
}

export interface LearningRoadmap {
  id: string;
  interviewId?: string | null;
  title: string;
  summary: string;
  createdAt: string;
  tasks: LearningTask[];
}
