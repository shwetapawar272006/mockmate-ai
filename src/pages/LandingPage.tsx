import React from "react";
import { ArrowRight, CheckCircle2, Moon, Sun } from "lucide-react";
import { apiFetch, setAuthToken } from "../lib/api";
import type { User } from "../types";
import type { AppRoute } from "../components/Shell";

interface LandingProps {
  onNavigate: (route: AppRoute) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function LandingPage({ onNavigate, theme, onToggleTheme }: LandingProps) {
  return (
    <div className="min-h-screen bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090D16]/95 backdrop-blur">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            MockMate
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#modules"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Modules
            </a>
            <a
              href="#readiness"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Readiness
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="max-w-[1280px] mx-auto px-6 pt-12 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-sm font-medium text-blue-600 dark:text-blue-400 mb-4">
                Interview Intelligence Platform
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-[1.12]">
                Practice realistic technical and behavioral interviews with adaptive AI evaluation.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
                MockMate conducts voice and text interviews that remember your prior responses,
                adjust question difficulty in real time, score answers with verbatim evidence, and
                build a daily study plan from your actual skill gaps.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate("register")}
                className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>Create Account</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("login")}
                className="px-5 py-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Existing Candidate Sign In
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle color theme"
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative">
              <img
                src="/src/assets/images/hero_interview_studio_1795800047767.jpg"
                alt="Technical interview studio environment"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip directly below hero split */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50 dark:bg-[#0E1420]">
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Interview Categories
            </p>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              8 Core Tracks
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Technical, System Design, HR, STAR, Coding & PM
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Answer Scoring Rubric
            </p>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              7 Dimensions
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Correctness, Completeness, Structure & Clarity
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Voice Telemetry
            </p>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              Live Speech
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Filler words, WPM pace, pause detection & TTS
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Difficulty Progression
            </p>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              4 Adaptive Tiers
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Beginner through Expert based on live answers
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento */}
      <section
        id="capabilities"
        className="max-w-[1280px] mx-auto px-6 py-16 border-t border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Built around real interview mechanics, not canned prompts
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-400">
            Every module connects candidate context, live session state, and structured rubric
            feedback into measurable preparation progress.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
            <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
              01. Adaptive Interview Engine
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Context-aware follow-ups and difficulty calibration
            </h3>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              Strong answers step up to architectural trade-offs and edge cases. Partial answers
              trigger targeted clarification follow-ups. Repeated gaps step down to test
              underlying fundamentals and log the concept directly into your study plan.
            </p>
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">Pressure Simulator</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Timed sessions with strict interviewer probing on vague claims.
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">STAR Behavioral Audit</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Separate scoring for Situation, Task, Action, and Result.
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">Project Deep-Dive</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Architecture, scaling, and technology-choice defense from your resume.
                </p>
              </div>
            </div>
          </div>

          <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                02. Resume & JD Intelligence
              </p>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Evidence-grounded skill gap mapping
              </h3>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Upload PDF or DOCX resumes and compare them against target job descriptions. Every
                matched requirement and gap cites verbatim document evidence without fabricating
                qualifications.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("register")}
              className="mt-6 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5"
            >
              <span>Analyze your resume</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Workflow + Modules */}
      <section
        id="workflow"
        className="max-w-[1280px] mx-auto px-6 py-16 border-t border-slate-200 dark:border-slate-800"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              End-to-end preparation loop
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Every completed interview updates your skill assessments, historical accuracy trend,
              and next-day study roadmap automatically.
            </p>
          </div>
          <div id="modules" className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                num: "01",
                title: "Upload & Align",
                desc: "Parse your PDF/DOCX resume and benchmark against any target role or job description.",
              },
              {
                num: "02",
                title: "Live Voice or Text Room",
                desc: "Speak naturally with real-time transcription, filler tracking, and AI interviewer audio.",
              },
              {
                num: "03",
                title: "Coding Studio",
                desc: "Write Python, Java, or C++ in Monaco Editor with AI complexity and edge-case review.",
              },
              {
                num: "04",
                title: "Roadmap & Re-Test",
                desc: "Complete targeted daily tasks, mark topics mastered, and measure score deltas.",
              },
            ].map((item) => (
              <div
                key={item.num}
                className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420]"
              >
                <p className="font-mono text-xs text-blue-600 dark:text-blue-400 tabular-nums">
                  {item.num}
                </p>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Readiness Transparency */}
      <section
        id="readiness"
        className="max-w-[1280px] mx-auto px-6 py-16 border-t border-slate-200 dark:border-slate-800"
      >
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Transparent readiness metrics with full evidence trails
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              MockMate calculates your readiness indicator strictly from your completed session
              scores, skill coverage, and consistency variance, and explicitly states its
              limitations—never claiming to predict external hiring outcomes.
            </p>
            <div className="mt-4 flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Persistent SQLite interview history
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Delete resumes and sessions anytime
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("register")}
            className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            Start Free Session
          </button>
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>MockMate — AI Interview Intelligence Platform</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate("register")}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Register
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface AuthPageProps {
  mode: "login" | "register";
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ mode, onNavigate, onAuthenticated }: AuthPageProps) {
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [targetRole, setTargetRole] = React.useState("Full-Stack Software Engineer");
  const [experienceLevel, setExperienceLevel] = React.useState("Mid-Level (2-5 yrs)");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { email, password }
          : { email, password, fullName, targetRole, experienceLevel };
      const data = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            MockMate
          </button>
          <button
            type="button"
            onClick={() => onNavigate(mode === "login" ? "register" : "login")}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            {mode === "login" ? "Create account" : "Sign in instead"}
          </button>
        </div>

        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {mode === "login" ? "Sign in to MockMate" : "Create candidate account"}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {mode === "login"
              ? "Resume your interview history, roadmaps, and analytics."
              : "Set your target engineering or product track to personalize interviews."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Priya Nair"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {mode === "register" && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Target Job Role
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Experience Level
                  </label>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="Student / Intern">Student / Intern</option>
                    <option value="Fresh Graduate (0-1 yrs)">Fresh Graduate (0-1 yrs)</option>
                    <option value="Mid-Level (2-5 yrs)">Mid-Level (2-5 yrs)</option>
                    <option value="Senior (5-9 yrs)">Senior (5-9 yrs)</option>
                    <option value="Staff / Principal (10+ yrs)">Staff / Principal (10+ yrs)</option>
                  </select>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition-colors"
            >
              {loading
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                ? "Sign In"
                : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
