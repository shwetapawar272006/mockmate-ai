import React from "react";
import { ArrowRight, Trash2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { JobDescriptionRecord, ResumeRecord } from "../types";

interface JdProps {
  onStartTargetedInterview: (jdId: string) => void;
}

export function JdAnalyzerPage({ onStartTargetedInterview }: JdProps) {
  const [jds, setJds] = React.useState<JobDescriptionRecord[]>([]);
  const [resumes, setResumes] = React.useState<ResumeRecord[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [resumeId, setResumeId] = React.useState("");
  const [rawText, setRawText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<{ jobDescriptions: JobDescriptionRecord[] }>("/api/jd"),
      apiFetch<{ resumes: ResumeRecord[] }>("/api/resumes"),
    ])
      .then(([j, r]) => {
        setJds(j.jobDescriptions);
        setResumes(r.resumes);
        if (j.jobDescriptions.length > 0) setSelectedId(j.jobDescriptions[0].id);
        if (r.resumes.length > 0) setResumeId(r.resumes[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load JD data"));
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await apiFetch<JobDescriptionRecord>("/api/jd/analyze", {
        method: "POST",
        body: JSON.stringify({
          title,
          company,
          rawText,
          resumeId: resumeId || undefined,
        }),
      });
      setJds((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setTitle("");
      setCompany("");
      setRawText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze job description");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/jd/${id}`, { method: "DELETE" });
      setJds((prev) => {
        const next = prev.filter((j) => j.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const active = jds.find((j) => j.id === selectedId) || jds[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Job Description & Skill Gap Analyzer
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Benchmark any job description against your uploaded resume with verbatim requirement
          evidence.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleAnalyze}
            className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4"
          >
            <h2 className="font-display text-base font-semibold">Analyze New Job Description</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Role Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Senior Backend Engineer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Company (Optional)
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Stripe"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Compare Against Resume
              </label>
              <select
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
              >
                <option value="">No resume linked</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.filename}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Job Description Text
              </label>
              <textarea
                rows={6}
                required
                minLength={40}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste the full job posting requirements and responsibilities..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium"
            >
              {submitting ? "Comparing Documents..." : "Run Skill Gap Analysis"}
            </button>
          </form>

          {jds.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                Analyzed Roles ({jds.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {jds.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`px-4 py-3 flex items-center justify-between gap-2 cursor-pointer ${
                      active?.id === item.id ? "bg-blue-50/60 dark:bg-blue-950/20" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {item.title} {item.company ? `· ${item.company}` : ""}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Match Score: {item.matchScore}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id);
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {!active ? (
            <div className="p-12 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              Submit a job description to see matched requirements, skill gaps, and tailored
              interview questions.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {active.company || "Target Role"} · Match Benchmark
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold">{active.title}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {active.analysis.summary}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-display text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {active.matchScore}%
                  </p>
                  <button
                    type="button"
                    onClick={() => onStartTargetedInterview(active.id)}
                    className="mt-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Start Targeted Interview</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-3">
                <h3 className="font-display text-base font-semibold text-emerald-700 dark:text-emerald-400">
                  Matched Skills with Evidence ({active.analysis.matchedSkills.length})
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {active.analysis.matchedSkills.map((m, i) => (
                    <div key={i} className="py-3 text-xs space-y-1">
                      <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {m.skill}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        JD Requirement: {m.jdRequirement}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        Resume Evidence: {m.resumeEvidence}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-3">
                <h3 className="font-display text-base font-semibold text-amber-700 dark:text-amber-400">
                  Identified Skill Gaps ({active.analysis.missingSkills.length})
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {active.analysis.missingSkills.map((g, i) => (
                    <div key={i} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {g.skill}
                        </span>
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {g.priority} Priority
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        JD Evidence: {g.jdEvidence}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        Action: {g.recommendation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
