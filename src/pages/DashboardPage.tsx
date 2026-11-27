import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Code2, FileText, Mic, Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { AnalyticsOverview, InterviewSummary, LearningRoadmap, User } from "../types";
import type { AppRoute } from "../components/Shell";

interface DashboardProps {
  user: User;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function DashboardPage({ user, onNavigate }: DashboardProps) {
  const [analytics, setAnalytics] = React.useState<AnalyticsOverview | null>(null);
  const [interviews, setInterviews] = React.useState<InterviewSummary[]>([]);
  const [roadmap, setRoadmap] = React.useState<LearningRoadmap | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [aRes, iRes, rRes] = await Promise.all([
          apiFetch<AnalyticsOverview>("/api/analytics/overview"),
          apiFetch<{ interviews: InterviewSummary[] }>("/api/interviews"),
          apiFetch<{ roadmaps: LearningRoadmap[] }>("/api/roadmap"),
        ]);
        if (!active) return;
        setAnalytics(aRes);
        setInterviews(iRes.interviews.slice(0, 5));
        setRoadmap(rRes.roadmaps[0] ?? null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load dashboard");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
        {error}
      </div>
    );
  }

  const s = analytics?.summary;
  const readiness = analytics?.readinessIndicator;

  return (
    <div className="space-y-8">
      {/* Header Welcome + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome back, {user.fullName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track live performance metrics, resume alignment, and your personalized study roadmap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("resume")}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <FileText className="w-4 h-4" />
            <span>Upload Resume</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("voice")}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <Mic className="w-4 h-4" />
            <span>Voice Room</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("coding")}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <Code2 className="w-4 h-4" />
            <span>Coding Studio</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completed Interviews
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {s?.completedInterviews ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {s?.totalInterviews ?? 0} total started · {s?.completionRate ?? 0}% completion
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Rubric Score
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {s?.completedInterviews ? `${s.avgScore}/100` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {s && s.improvementDelta !== 0
              ? `${s.improvementDelta > 0 ? "+" : ""}${s.improvementDelta} pts vs previous`
              : "Complete 2+ interviews for trend"}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Technical vs Communication
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {s?.completedInterviews ? `${s.avgTechnical} / ${s.avgCommunication}` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Answer accuracy: {s?.accuracyPct ?? 0}%
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Practice Readiness Indicator
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {readiness && readiness.score > 0 ? `${readiness.score}%` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {readiness?.label || "Insufficient Data"}
          </p>
        </div>
      </div>

      {/* Main Content Split: Chart + Next Roadmap Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Score Progression
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Overall, technical, and communication rubric trajectory
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {analytics && analytics.historySeries.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.historySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#64748b" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#64748b" />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="overall"
                    name="Overall"
                    stroke="#2563eb"
                    fill="#2563eb"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="technical"
                    name="Technical"
                    stroke="#16a34a"
                    fill="none"
                    strokeWidth={1.75}
                  />
                  <Area
                    type="monotone"
                    dataKey="communication"
                    name="Communication"
                    stroke="#d97706"
                    fill="none"
                    strokeWidth={1.75}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No completed interviews recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Start your first live interview session to populate real performance trends and
                rubric evaluations.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("setup")}
                className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Start First Interview</span>
              </button>
            </div>
          )}
        </div>

        {/* Active Learning Roadmap Preview */}
        <div className="lg:col-span-4 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Study Plan
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("roadmap")}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                View All
              </button>
            </div>

            {roadmap && roadmap.tasks.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">{roadmap.title}</p>
                {roadmap.tasks.slice(0, 4).map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">Day {t.dayNumber}</span>
                      <span>
                        {t.mastered ? "Mastered" : t.status === "completed" ? "Completed" : "Pending"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {t.taskTitle}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Your personalized daily preparation roadmap generates automatically after your
                  first interview, or on demand.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("roadmap")}
                  className="mt-4 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Open Roadmap Builder
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Sessions Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Interviews
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("history")}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            View History
          </button>
        </div>

        {interviews.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No interview sessions yet. Configure an interview in Interview Setup to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-6 font-medium">Session</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Difficulty</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {interviews.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.jobRole} · {item.createdAt.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {item.category}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {item.currentDifficulty}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                      {item.overallScore !== null ? `${Math.round(item.overallScore)}/100` : "In Progress"}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate("interview", item.id)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        {item.status === "completed" ? "Review Report" : "Resume Room"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
