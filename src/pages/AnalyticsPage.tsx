import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "../lib/api";
import type { AnalyticsOverview } from "../types";

export function AnalyticsPage() {
  const [data, setData] = React.useState<AnalyticsOverview | null>(null);
  const [compareA, setCompareA] = React.useState<number>(0);
  const [compareB, setCompareB] = React.useState<number>(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<AnalyticsOverview>("/api/analytics/overview")
      .then((res) => {
        setData(res);
        if (res.historySeries.length >= 2) {
          setCompareA(res.historySeries.length - 2);
          setCompareB(res.historySeries.length - 1);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
        {error || "Unable to load analytics"}
      </div>
    );
  }

  const s = data.summary;
  const r = data.readinessIndicator;
  const sessionA = data.historySeries[compareA];
  const sessionB = data.historySeries[compareB];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Performance Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Historical scoring trends, skill mastery distribution, recurring blind spots, and
          evidence-backed readiness factors.
        </p>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ["Total Interviews", String(s.totalInterviews)],
          ["Completed Rate", `${s.completionRate}%`],
          ["Average Score", s.completedInterviews ? `${s.avgScore}/100` : "—"],
          ["Technical Avg", s.completedInterviews ? `${s.avgTechnical}/100` : "—"],
          ["Accuracy Rate", `${s.accuracyPct}%`],
        ].map(([label, val]) => (
          <div
            key={label}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums">{val}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <h2 className="font-display text-base font-semibold mb-4">
            Historical Performance Trend
          </h2>
          {data.historySeries.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              Complete interviews to plot historical progression.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.historySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#64748b" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#64748b" />
                  <Tooltip />
                  <Line type="monotone" dataKey="overall" name="Overall" stroke="#2563eb" strokeWidth={2} />
                  <Line type="monotone" dataKey="technical" name="Technical" stroke="#16a34a" strokeWidth={1.75} />
                  <Line type="monotone" dataKey="communication" name="Communication" stroke="#d97706" strokeWidth={1.75} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <h2 className="font-display text-base font-semibold mb-4">Assessed Skill Mastery</h2>
          {data.allSkills.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              No skills assessed yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.allSkills.slice(0, 8)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#64748b" />
                  <YAxis dataKey="skill" type="category" width={110} tick={{ fontSize: 11 }} stroke="#64748b" />
                  <Tooltip />
                  <Bar dataKey="score" name="Mastery Score" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Interview-to-Interview Comparison */}
      {data.historySeries.length >= 2 && sessionA && sessionB && (
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold">
              Compare Previous Interviews
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={compareA}
                onChange={(e) => setCompareA(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16]"
              >
                {data.historySeries.map((h, i) => (
                  <option key={i} value={i}>
                    #{i + 1}: {h.title} ({h.date})
                  </option>
                ))}
              </select>
              <span className="text-slate-400">vs</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16]"
              >
                {data.historySeries.map((h, i) => (
                  <option key={i} value={i}>
                    #{i + 1}: {h.title} ({h.date})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm tabular-nums">
            {[
              ["Overall Score", sessionA.overall, sessionB.overall],
              ["Technical Score", sessionA.technical, sessionB.technical],
              ["Communication Score", sessionA.communication, sessionB.communication],
            ].map(([label, aVal, bVal]) => {
              const delta = Number(bVal) - Number(aVal);
              return (
                <div
                  key={String(label)}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16]"
                >
                  <p className="text-xs text-slate-500">{label}</p>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-mono font-bold text-lg">
                      {aVal} → {bVal}
                    </span>
                    <span
                      className={`font-mono text-xs font-semibold ${
                        delta >= 0 ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {delta >= 0 ? `+${delta}` : delta} pts
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Strongest, Weakest, Recurring Mistakes + Transparent Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <h2 className="font-display text-sm font-semibold mb-3">Strongest Skills</h2>
          {data.strongestSkills.length === 0 ? (
            <p className="text-xs text-slate-500">No strong skills recorded yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.strongestSkills.map((sk) => (
                <div key={sk.skill} className="flex items-center justify-between">
                  <span className="font-medium">{sk.skill}</span>
                  <span className="font-mono tabular-nums text-emerald-600">{sk.score}/100</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
          <h2 className="font-display text-sm font-semibold mb-3">
            Weakest Skills & Recurring Gaps
          </h2>
          {data.weakestSkills.length === 0 && data.recurringMistakes.length === 0 ? (
            <p className="text-xs text-slate-500">No recurring gaps flagged yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.weakestSkills.map((sk) => (
                <div key={sk.skill} className="flex items-center justify-between">
                  <span className="font-medium">{sk.skill}</span>
                  <span className="font-mono tabular-nums text-amber-600">{sk.score}/100</span>
                </div>
              ))}
              {data.recurringMistakes.map((m) => (
                <div key={m.concept} className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span className="truncate pr-2">{m.concept}</span>
                  <span className="font-mono tabular-nums shrink-0">{m.count}x missed</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Readiness Indicator</h2>
            <span className="font-mono text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {r.score}%
            </span>
          </div>
          <p className="text-xs font-medium">{r.label}</p>
          <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 tabular-nums">
            <div>Recent Average: {r.factors.recentAverage}/100</div>
            <div>Technical Performance: {r.factors.technicalPerformance}/100</div>
            <div>Skill Coverage: {r.factors.skillCoverage}%</div>
            <div>Consistency: {r.factors.consistency}%</div>
            <div>Evaluated Responses: {r.evidenceCount}</div>
          </div>
          <p className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 leading-relaxed">
            {r.limitationNote}
          </p>
        </div>
      </div>
    </div>
  );
}
