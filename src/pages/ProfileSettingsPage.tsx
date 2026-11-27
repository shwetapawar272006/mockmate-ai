import React from "react";
import { apiFetch } from "../lib/api";
import type { Difficulty, User, UserProfile } from "../types";

interface ProfileProps {
  user: User;
  profile: UserProfile | null;
  onUpdated: (user: User, profile: UserProfile) => void;
}

export function ProfilePage({ user, profile, onUpdated }: ProfileProps) {
  const [fullName, setFullName] = React.useState(user.fullName);
  const [targetRole, setTargetRole] = React.useState(
    profile?.targetRole || "Full-Stack Software Engineer"
  );
  const [experienceLevel, setExperienceLevel] = React.useState(
    profile?.experienceLevel || "Mid-Level (2-5 yrs)"
  );
  const [targetCompany, setTargetCompany] = React.useState(profile?.targetCompany || "");
  const [bio, setBio] = React.useState(profile?.bio || "");
  const [preferredDifficulty, setPreferredDifficulty] = React.useState<Difficulty>(
    profile?.preferredDifficulty || "Intermediate"
  );
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ user: User; profile: UserProfile }>("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({
          fullName,
          targetRole,
          experienceLevel,
          targetCompany,
          bio,
          preferredDifficulty,
        }),
      });
      onUpdated(res.user, res.profile);
      setMessage("Candidate profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Candidate Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Your role targets and experience calibrate default interview questions and roadmaps.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-5"
      >
        <div className="flex items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <img
            src="/src/assets/images/candidate_default_avatar_1795800048820.jpg"
            alt={user.fullName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
          />
          <div>
            <p className="font-display font-semibold text-base">{user.fullName}</p>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target Role
            </label>
            <input
              type="text"
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="Student / Intern">Student / Intern</option>
              <option value="Fresh Graduate (0-1 yrs)">Fresh Graduate (0-1 yrs)</option>
              <option value="Mid-Level (2-5 yrs)">Mid-Level (2-5 yrs)</option>
              <option value="Senior (5-9 yrs)">Senior (5-9 yrs)</option>
              <option value="Staff / Principal (10+ yrs)">Staff / Principal (10+ yrs)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target Company
            </label>
            <input
              type="text"
              value={targetCompany}
              onChange={(e) => setTargetCompany(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Default Difficulty
            </label>
            <select
              value={preferredDifficulty}
              onChange={(e) => setPreferredDifficulty(e.target.value as Difficulty)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="Expert">Expert</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Engineering Background Summary
          </label>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Core languages, domains, and systems you work on..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </div>
      </form>
    </div>
  );
}

interface SettingsProps {
  theme: "light" | "dark";
  profile: UserProfile | null;
  onToggleTheme: () => void;
  onUpdated: (user: User, profile: UserProfile) => void;
}

export function SettingsPage({
  theme,
  profile,
  onToggleTheme,
  onUpdated,
}: SettingsProps) {
  const [voiceEnabled, setVoiceEnabled] = React.useState(profile?.voiceEnabled ?? true);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);

  const handleToggleVoice = async () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    try {
      const res = await apiFetch<{ user: User; profile: UserProfile }>("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({ voiceEnabled: next }),
      });
      onUpdated(res.user, res.profile);
      setSavedMsg("Preferences updated.");
    } catch {
      // revert on failure
      setVoiceEnabled(!next);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure interface appearance, speech preferences, and privacy controls.
        </p>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-700 dark:text-emerald-300">
          {savedMsg}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Appearance Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Currently using {theme === "dark" ? "Dark Slate" : "Light Editorial"} theme.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Switch to {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>

        <div className="p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Interviewer Spoken Audio (TTS)</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically read new questions aloud during voice interview sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleVoice}
            className={`px-4 py-2 rounded-lg border text-xs font-medium ${
              voiceEnabled
                ? "border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            {voiceEnabled ? "Enabled" : "Muted"}
          </button>
        </div>

        <div className="p-6">
          <p className="text-sm font-semibold">Session & Data Isolation</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Authentication tokens are kept strictly in application memory and verified per request.
            You can remove uploaded resumes from Resume Analyzer and delete sessions from Interview
            History at any time.
          </p>
        </div>
      </div>
    </div>
  );
}
