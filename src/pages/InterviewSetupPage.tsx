import React from "react";
import { ArrowRight, Mic, ShieldAlert } from "lucide-react";
import { apiFetch } from "../lib/api";
import type {
  Difficulty,
  InterviewDetail,
  JobDescriptionRecord,
  ResumeRecord,
  UserProfile,
} from "../types";
import type { AppRoute } from "../components/Shell";

const CATEGORIES = [
  "Technical",
  "Programming",
  "System Design",
  "Database",
  "Computer Science Fundamentals",
  "Behavioral",
  "HR",
  "Product Management",
  "Project Deep-Dive",
];

interface SetupProps {
  profile: UserProfile | null;
  initialTopic?: string;
  initialJdId?: string;
  onCreated: (interview: InterviewDetail, route: AppRoute) => void;
}

export function InterviewSetupPage({
  profile,
  initialTopic,
  initialJdId,
  onCreated,
}: SetupProps) {
  const [category, setCategory] = React.useState(initialTopic ? "Technical" : "Technical");
  const [jobRole, setJobRole] = React.useState(
    profile?.targetRole || "Full-Stack Software Engineer"
  );
  const [experienceLevel, setExperienceLevel] = React.useState(
    profile?.experienceLevel || "Mid-Level (2-5 yrs)"
  );
  const [targetCompany, setTargetCompany] = React.useState(profile?.targetCompany || "");
  const [durationMinutes, setDurationMinutes] = React.useState(20);
  const [questionLimit, setQuestionLimit] = React.useState(5);
  const [difficulty, setDifficulty] = React.useState<Difficulty>(
    profile?.preferredDifficulty || "Intermediate"
  );
  const [pressureMode, setPressureMode] = React.useState(false);
  const [voiceMode, setVoiceMode] = React.useState(false);
  const [resumeId, setResumeId] = React.useState("");
  const [jdId, setJdId] = React.useState(initialJdId || "");
  const [projectContext, setProjectContext] = React.useState(
    initialTopic ? `Focus interview topics around: ${initialTopic}` : ""
  );

  const [resumes, setResumes] = React.useState<ResumeRecord[]>([]);
  const [jds, setJds] = React.useState<JobDescriptionRecord[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<{ resumes: ResumeRecord[] }>("/api/resumes"),
      apiFetch<{ jobDescriptions: JobDescriptionRecord[] }>("/api/jd"),
    ])
      .then(([r, j]) => {
        setResumes(r.resumes);
        setJds(j.jobDescriptions);
      })
      .catch(() => {
        // non-blocking optional selectors
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ interview: InterviewDetail }>("/api/interviews", {
        method: "POST",
        body: JSON.stringify({
          category,
          jobRole,
          experienceLevel,
          targetCompany,
          durationMinutes,
          questionLimit,
          difficulty,
          pressureMode,
          voiceMode,
          resumeId: resumeId || undefined,
          jdId: jdId || undefined,
          projectContext,
        }),
      });
      onCreated(res.interview, voiceMode ? "voice" : "interview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initialize interview");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Configure Interview Session
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Choose your interview track, adaptive difficulty baseline, and optional resume or project
          context.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-6"
      >
        {/* Category Selector */}
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Interview Category
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-2.5 rounded-lg border text-xs font-medium text-left transition-colors ${
                  category === cat
                    ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300"
                    : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Job Role
            </label>
            <input
              type="text"
              required
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="e.g. Backend Systems Engineer"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="Student / Intern">Student / Intern</option>
              <option value="Fresh Graduate (0-1 yrs)">Fresh Graduate (0-1 yrs)</option>
              <option value="Mid-Level (2-5 yrs)">Mid-Level (2-5 yrs)</option>
              <option value="Senior (5-9 yrs)">Senior (5-9 yrs)</option>
              <option value="Staff / Principal (10+ yrs)">Staff / Principal (10+ yrs)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Starting Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="Expert">Expert</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Duration (Minutes)
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm tabular-nums"
            >
              <option value={10}>10 min</option>
              <option value={20}>20 min</option>
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Question Depth
            </label>
            <select
              value={questionLimit}
              onChange={(e) => setQuestionLimit(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm tabular-nums"
            >
              <option value={3}>3 Questions (Quick)</option>
              <option value={5}>5 Questions (Standard)</option>
              <option value={8}>8 Questions (Deep)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Target Company (Optional)
            </label>
            <input
              type="text"
              value={targetCompany}
              onChange={(e) => setTargetCompany(e.target.value)}
              placeholder="e.g. Stripe, Atlassian"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Link Resume (Optional)
            </label>
            <select
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="">None linked</option>
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.filename}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Link Job Description (Optional)
            </label>
            <select
              value={jdId}
              onChange={(e) => setJdId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="">None linked</option>
              {jds.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} {j.company ? `(${j.company})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Project Deep-Dive / Focus Context (Optional)
          </label>
          <textarea
            rows={3}
            value={projectContext}
            onChange={(e) => setProjectContext(e.target.value)}
            placeholder="Describe a system or project you want the interviewer to probe (architecture, database choices, scaling challenges)..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
          />
        </div>

        {/* Mode Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button
            type="button"
            onClick={() => setPressureMode(!pressureMode)}
            className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3 ${
              pressureMode
                ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/30"
                : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
            }`}
          >
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Strict Pressure Mode {pressureMode ? "(On)" : "(Off)"}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Interviewer challenges vague answers and requires trade-off justification.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setVoiceMode(!voiceMode)}
            className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3 ${
              voiceMode
                ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30"
                : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
            }`}
          >
            <Mic className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Real-Time Voice Mode {voiceMode ? "(On)" : "(Off)"}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Launch inside the live voice studio with speech recognition, TTS, and filler metrics.
              </p>
            </div>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>{submitting ? "Generating Opening Question..." : "Begin Interview"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
