import React from "react";
import Editor from "@monaco-editor/react";
import { AlertTriangle, Play, RefreshCw, Send } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { CodeReview, CodingProblem } from "../types";

interface CodingProps {
  theme: "light" | "dark";
}

export function CodingInterviewPage({ theme }: CodingProps) {
  const [difficulty, setDifficulty] = React.useState<"Easy" | "Medium" | "Hard">("Medium");
  const [topic, setTopic] = React.useState("Arrays, Hash Maps & Sliding Window");
  const [language, setLanguage] = React.useState<"python" | "java" | "cpp">("python");

  const [problem, setProblem] = React.useState<CodingProblem | null>(null);
  const [sandboxAvailable, setSandboxAvailable] = React.useState(false);
  const [sourceCode, setSourceCode] = React.useState("");
  const [generating, setGenerating] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [review, setReview] = React.useState<CodeReview | null>(null);
  const [executionNote, setExecutionNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadProblem = React.useCallback(async () => {
    setGenerating(true);
    setError(null);
    setReview(null);
    setExecutionNote(null);
    try {
      const res = await apiFetch<{ problem: CodingProblem; sandboxAvailable: boolean }>(
        "/api/coding/problem",
        {
          method: "POST",
          body: JSON.stringify({
            difficulty,
            topic,
            jobRole: "Software Engineer",
          }),
        }
      );
      setProblem(res.problem);
      setSandboxAvailable(res.sandboxAvailable);
      setSourceCode(res.problem.starterCode[language]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate coding problem");
    } finally {
      setGenerating(false);
    }
  }, [difficulty, language, topic]);

  React.useEffect(() => {
    loadProblem();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageChange = (nextLang: "python" | "java" | "cpp") => {
    setLanguage(nextLang);
    if (problem) {
      setSourceCode(problem.starterCode[nextLang]);
    }
  };

  const handleAction = async (mode: "run" | "submit") => {
    if (!problem) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        sandboxAvailable: boolean;
        executionStatus: string;
        executionOutput: string;
        review: CodeReview;
      }>("/api/coding/submit", {
        method: "POST",
        body: JSON.stringify({
          problem,
          language,
          sourceCode,
          mode,
        }),
      });
      setExecutionNote(res.executionOutput);
      setReview(res.review);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Live Coding Interview Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Solve algorithmic challenges in Python, Java, or C++ with AI complexity and edge-case
            review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as "Easy" | "Medium" | "Hard")}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1420] text-xs font-medium"
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Graphs)"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1420] text-xs w-48"
          />

          <button
            type="button"
            disabled={generating}
            onClick={loadProblem}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1420] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
            <span>{generating ? "Generating..." : "New Problem"}</span>
          </button>
        </div>
      </div>

      {/* Transparent Sandbox Notice */}
      {!sandboxAvailable && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">
              Isolated Execution Sandbox Disabled (CODE_SANDBOX_URL not configured)
            </p>
            <p className="mt-0.5">
              For security, untrusted code is never executed directly on the main backend server.
              Live Run is disabled; Submit Solution performs full AI static correctness, time/space
              complexity, and edge-case analysis.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Problem Statement */}
        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-5 h-fit">
          {generating || !problem ? (
            <div className="space-y-3">
              <div className="h-6 w-2/3 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            </div>
          ) : (
            <>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {problem.difficulty} · {problem.topic}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  {problem.title}
                </h2>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {problem.statement}
              </p>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                  Constraints
                </h3>
                <ul className="space-y-1 text-xs font-mono text-slate-600 dark:text-slate-400 list-disc pl-4">
                  {problem.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Sample Cases
                </h3>
                {problem.sampleCases.map((sc, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] font-mono text-xs space-y-1"
                  >
                    <div>Input: {sc.input}</div>
                    <div>Output: {sc.output}</div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">
                      {sc.explanation}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Hidden Test Focus
                </h3>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                  {problem.hiddenTestDescriptions.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Right: Monaco Editor + AI Code Review */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(["python", "java", "cpp"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => handleLanguageChange(lang)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      language === lang
                        ? "bg-white dark:bg-[#0E1420] text-slate-900 dark:text-slate-100"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {lang === "cpp" ? "C++" : lang.charAt(0).toUpperCase() + lang.slice(1)}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!sandboxAvailable || submitting || !problem}
                  onClick={() => handleAction("run")}
                  title={
                    sandboxAvailable
                      ? "Run sample test in isolated sandbox"
                      : "Disabled: no isolated sandbox service configured"
                  }
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Code</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || !problem || !sourceCode.trim()}
                  onClick={() => handleAction("submit")}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Reviewing..." : "Submit for AI Review"}</span>
                </button>
              </div>
            </div>

            <div className="h-[420px]">
              <Editor
                height="100%"
                language={language}
                value={sourceCode}
                theme={theme === "dark" ? "vs-dark" : "vs-light"}
                onChange={(val) => setSourceCode(val ?? "")}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "JetBrains Mono, monospace",
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>
          </div>

          {review && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  AI Static Code Review & Complexity Analysis
                </h3>
                <span className="font-mono text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
                  {review.score}/100
                </span>
              </div>

              {executionNote && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{executionNote}</p>
              )}

              <p className="text-sm text-slate-700 dark:text-slate-300">
                {review.correctnessAssessment}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">Your Time Complexity</p>
                  <p className="mt-1 font-mono font-semibold">{review.timeComplexity}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">Your Space Complexity</p>
                  <p className="mt-1 font-mono font-semibold">{review.spaceComplexity}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">Optimal Target</p>
                  <p className="mt-1 font-mono font-semibold">{review.optimalComplexity}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Edge Cases Handled
                  </p>
                  <ul className="mt-1.5 space-y-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                    {review.edgeCasesHandled.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                    Edge Cases Missed
                  </p>
                  <ul className="mt-1.5 space-y-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                    {review.edgeCasesMissed.length === 0 ? (
                      <li>None identified</li>
                    ) : (
                      review.edgeCasesMissed.map((e, i) => <li key={i}>{e}</li>)
                    )}
                  </ul>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Refactored Solution Guidance
                </p>
                <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 text-xs font-mono overflow-x-auto">
                  {review.suggestedRefactor}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
