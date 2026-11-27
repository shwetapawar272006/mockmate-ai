import React from "react";
import { FileUp, Trash2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { ResumeRecord } from "../types";

export function ResumeAnalyzerPage() {
  const [resumes, setResumes] = React.useState<ResumeRecord[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [targetRole, setTargetRole] = React.useState("Full-Stack Software Engineer");
  const [pasteText, setPasteText] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const fetchResumes = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ resumes: ResumeRecord[] }>("/api/resumes");
      setResumes(res.resumes);
      if (res.resumes.length > 0 && !selectedId) {
        setSelectedId(res.resumes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load resumes");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  React.useEffect(() => {
    fetchResumes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("targetRole", targetRole);
      const created = await apiFetch<ResumeRecord>("/api/resumes/upload", {
        method: "POST",
        body: form,
      });
      setResumes((prev) => [created, ...prev]);
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteText.trim().length < 40) {
      setError("Please paste at least 40 characters of resume text.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const created = await apiFetch<ResumeRecord>("/api/resumes/upload", {
        method: "POST",
        body: JSON.stringify({
          filename: "pasted-resume.txt",
          rawText: pasteText.trim(),
          targetRole,
        }),
      });
      setResumes((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setPasteText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume analysis failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/resumes/${id}`, { method: "DELETE" });
      setResumes((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const active = resumes.find((r) => r.id === selectedId) || resumes[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Resume Intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload a PDF or DOCX resume (up to 5MB) to extract verified skills, project questions,
          and preparation steps.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & List Column */}
        <div className="lg:col-span-4 space-y-5">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Target Role for Benchmark
              </label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 transition-colors flex flex-col items-center justify-center gap-2 text-center"
            >
              <FileUp className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {uploading ? "Extracting & Analyzing..." : "Upload PDF, DOCX, or TXT"}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">Max 5 MB</span>
            </button>

            <form onSubmit={handlePasteSubmit} className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Or Paste Resume Text
              </label>
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste resume content here..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-xs"
              />
              <button
                type="submit"
                disabled={uploading || pasteText.trim().length < 40}
                className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium"
              >
                Analyze Pasted Resume
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
              Uploaded Resumes ({resumes.length})
            </div>
            {loading ? (
              <div className="p-5 text-xs text-slate-500">Loading...</div>
            ) : resumes.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No resumes uploaded yet.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {resumes.map((r) => (
                  <div
                    key={r.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2 cursor-pointer ${
                      active?.id === r.id ? "bg-blue-50/60 dark:bg-blue-950/20" : ""
                    }`}
                    onClick={() => setSelectedId(r.id)}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {r.filename}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {r.parsed.skills.length} skills · {r.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${r.filename}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(r.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Parsed Analysis Column */}
        <div className="lg:col-span-8">
          {!active ? (
            <div className="p-12 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              Upload or paste a resume to inspect extracted skills, projects, and tailored interview
              questions.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{active.filename}</p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    {active.parsed.candidateName || "Candidate Profile"}
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {active.analysis.overallReadinessSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Languages & Tools
                    </p>
                    <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                      {[...active.parsed.programmingLanguages, ...active.parsed.toolsAndTechnologies]
                        .slice(0, 16)
                        .join(" · ") || "None listed"}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Missing / Gap Areas for Target Role
                    </p>
                    <p className="mt-1 text-amber-700 dark:text-amber-300 leading-relaxed">
                      {active.analysis.missingSkills.join(" · ") || "None flagged"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Skill Strength Report */}
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-3">
                <h3 className="font-display text-base font-semibold">Skill Strength Report</h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {active.analysis.skillStrengthReport.map((item, idx) => (
                    <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.skill}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.evidence}</p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          item.strengthLevel === "Strong"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : item.strengthLevel === "Moderate"
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {item.strengthLevel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Grounded Questions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
                  <h3 className="font-display text-sm font-semibold mb-3">
                    Project-Based Questions
                  </h3>
                  <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {active.analysis.projectQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
                  <h3 className="font-display text-sm font-semibold mb-3">
                    Technical Skill Questions
                  </h3>
                  <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {active.analysis.technicalQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
