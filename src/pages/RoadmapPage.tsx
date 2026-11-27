import React from "react";
import { Award, CheckCircle2, Circle, RefreshCw } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { LearningRoadmap, LearningTask } from "../types";

interface RoadmapProps {
  onPracticeTopic: (topic: string) => void;
}

export function RoadmapPage({ onPracticeTopic }: RoadmapProps) {
  const [roadmaps, setRoadmaps] = React.useState<LearningRoadmap[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<{ roadmaps: LearningRoadmap[] }>("/api/roadmap")
      .then((res) => setRoadmaps(res.roadmaps))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load roadmap"))
      .finally(() => setLoading(false));
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await apiFetch<{ roadmap: LearningRoadmap }>("/api/roadmap/generate", {
        method: "POST",
      });
      setRoadmaps((prev) => [res.roadmap, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate roadmap");
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateTask = async (
    roadmapId: string,
    task: LearningTask,
    patch: { status?: "pending" | "completed"; mastered?: boolean }
  ) => {
    try {
      const res = await apiFetch<{ task: LearningTask }>(`/api/roadmap/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setRoadmaps((prev) =>
        prev.map((rm) =>
          rm.id !== roadmapId
            ? rm
            : {
                ...rm,
                tasks: rm.tasks.map((t) => (t.id === task.id ? res.task : t)),
              }
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task");
    }
  };

  const active = roadmaps[0] || null;
  const completedCount = active ? active.tasks.filter((t) => t.status === "completed").length : 0;
  const masteredCount = active ? active.tasks.filter((t) => t.mastered).length : 0;
  const progressPct =
    active && active.tasks.length > 0
      ? Math.round((completedCount / active.tasks.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Personalized Learning Roadmap
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Structured daily study plan synthesized from your assessed weak skills and missed
            concepts.
          </p>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
          <span>{generating ? "Building Plan..." : "Generate Updated Roadmap"}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      ) : !active ? (
        <div className="p-12 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
          <p className="text-sm font-medium">No learning roadmap generated yet</p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Complete an interview or click "Generate Updated Roadmap" to build a tailored multi-day
            preparation schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold">{active.title}</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{active.summary}</p>
              </div>
              <div className="text-left sm:text-right text-xs tabular-nums shrink-0">
                <p className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
                  {progressPct}% Complete
                </p>
                <p className="text-slate-500">
                  {completedCount}/{active.tasks.length} tasks · {masteredCount} mastered
                </p>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-3">
            {active.tasks.map((task) => (
              <div
                key={task.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    aria-label="Toggle task completion"
                    onClick={() =>
                      handleUpdateTask(active.id, task, {
                        status: task.status === "completed" ? "pending" : "completed",
                      })
                    }
                    className="mt-0.5 text-slate-400 hover:text-blue-600 shrink-0"
                  >
                    {task.status === "completed" ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Day {task.dayNumber} · {task.topic}
                    </div>
                    <h3
                      className={`mt-1 text-sm font-semibold ${
                        task.status === "completed"
                          ? "line-through text-slate-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {task.taskTitle}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {task.description}
                    </p>
                    {task.resourceHint && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Practice Focus: {task.resourceHint}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTask(active.id, task, { mastered: !task.mastered })
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                      task.mastered
                        ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>{task.mastered ? "Mastered" : "Mark Mastered"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPracticeTopic(task.topic)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                  >
                    Practice Topic
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
