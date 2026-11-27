import React from "react";
import { MotionConfig } from "motion/react";
import { type AppRoute, WorkspaceShell } from "./components/Shell";
import { apiFetch, setAuthToken } from "./lib/api";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { CodingInterviewPage } from "./pages/CodingInterviewPage";
import { DashboardPage } from "./pages/DashboardPage";
import { HistoryPage } from "./pages/HistoryPage";
import { InterviewRoomPage } from "./pages/InterviewRoomPage";
import { InterviewSetupPage } from "./pages/InterviewSetupPage";
import { JdAnalyzerPage } from "./pages/JdAnalyzerPage";
import { AuthPage, LandingPage } from "./pages/LandingPage";
import { ProfilePage, SettingsPage } from "./pages/ProfileSettingsPage";
import { ResumeAnalyzerPage } from "./pages/ResumeAnalyzerPage";
import { RoadmapPage } from "./pages/RoadmapPage";
import type { InterviewDetail, User, UserProfile } from "./types";

const BREADCRUMBS: Record<AppRoute, string> = {
  landing: "Home",
  login: "Sign In",
  register: "Register",
  dashboard: "Dashboard",
  setup: "Interview Setup",
  interview: "Live Interview Room",
  voice: "Voice Interview Room",
  coding: "Coding Studio",
  resume: "Resume Analyzer",
  jd: "JD Skill Gap Analyzer",
  analytics: "Performance Analytics",
  roadmap: "Learning Roadmap",
  history: "Interview History",
  profile: "Profile",
  settings: "Settings",
};

export default function App() {
  const [route, setRoute] = React.useState<AppRoute>("landing");
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [activeInterviewId, setActiveInterviewId] = React.useState<string | null>(null);
  const [setupPrefillTopic, setSetupPrefillTopic] = React.useState<string | undefined>(undefined);
  const [setupPrefillJdId, setSetupPrefillJdId] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const handleNavigate = React.useCallback(
    (nextRoute: AppRoute, param?: string) => {
      if (nextRoute === "interview" || nextRoute === "voice") {
        if (param) setActiveInterviewId(param);
        else if (nextRoute === "voice") setActiveInterviewId(null);
      }
      if (nextRoute !== "setup") {
        setSetupPrefillTopic(undefined);
        setSetupPrefillJdId(undefined);
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    },
    []
  );

  const handleToggleTheme = React.useCallback(async () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (user) {
      try {
        const res = await apiFetch<{ user: User; profile: UserProfile }>("/api/auth/profile", {
          method: "PUT",
          body: JSON.stringify({ theme: next }),
        });
        setProfile(res.profile);
      } catch {
        // local theme still updates cleanly
      }
    }
  }, [theme, user]);

  const handleAuthenticated = React.useCallback(async (authedUser: User) => {
    setUser(authedUser);
    try {
      const me = await apiFetch<{ user: User; profile: UserProfile | null }>("/api/auth/me");
      if (me.profile) {
        setProfile(me.profile);
        if (me.profile.theme === "dark" || me.profile.theme === "light") {
          setTheme(me.profile.theme);
        }
      }
    } catch {
      // profile fallback handled gracefully
    }
    setRoute("dashboard");
  }, []);

  const handleLogout = React.useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setProfile(null);
    setActiveInterviewId(null);
    setRoute("landing");
  }, []);

  // Public routes
  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        {route === "login" ? (
          <AuthPage
            mode="login"
            onNavigate={handleNavigate}
            onAuthenticated={handleAuthenticated}
          />
        ) : route === "register" ? (
          <AuthPage
            mode="register"
            onNavigate={handleNavigate}
            onAuthenticated={handleAuthenticated}
          />
        ) : (
          <LandingPage
            onNavigate={handleNavigate}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        )}
      </MotionConfig>
    );
  }

  const resolvedRoute: AppRoute =
    route === "landing" || route === "login" || route === "register" ? "dashboard" : route;

  return (
    <MotionConfig reducedMotion="user">
      <WorkspaceShell
        route={resolvedRoute}
        onNavigate={handleNavigate}
        user={user}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        breadcrumb={BREADCRUMBS[resolvedRoute]}
      >
        {resolvedRoute === "dashboard" && (
          <DashboardPage user={user} onNavigate={handleNavigate} />
        )}

        {resolvedRoute === "setup" && (
          <InterviewSetupPage
            profile={profile}
            initialTopic={setupPrefillTopic}
            initialJdId={setupPrefillJdId}
            onCreated={(created: InterviewDetail, targetRoute: AppRoute) => {
              setActiveInterviewId(created.id);
              setRoute(targetRoute);
            }}
          />
        )}

        {resolvedRoute === "interview" && (
          <InterviewRoomPage
            interviewId={activeInterviewId}
            voiceFocused={false}
            onNavigate={handleNavigate}
            onSelectInterview={(id) => {
              setActiveInterviewId(id);
              setRoute("interview");
            }}
          />
        )}

        {resolvedRoute === "voice" && (
          <InterviewRoomPage
            interviewId={activeInterviewId}
            voiceFocused={true}
            onNavigate={handleNavigate}
            onSelectInterview={(id) => {
              setActiveInterviewId(id);
              setRoute("voice");
            }}
          />
        )}

        {resolvedRoute === "coding" && <CodingInterviewPage theme={theme} />}

        {resolvedRoute === "resume" && <ResumeAnalyzerPage />}

        {resolvedRoute === "jd" && (
          <JdAnalyzerPage
            onStartTargetedInterview={(jdId) => {
              setSetupPrefillJdId(jdId);
              setRoute("setup");
            }}
          />
        )}

        {resolvedRoute === "analytics" && <AnalyticsPage />}

        {resolvedRoute === "roadmap" && (
          <RoadmapPage
            onPracticeTopic={(topic) => {
              setSetupPrefillTopic(topic);
              setRoute("setup");
            }}
          />
        )}

        {resolvedRoute === "history" && (
          <HistoryPage
            onOpenInterview={(id) => {
              setActiveInterviewId(id);
              setRoute("interview");
            }}
          />
        )}

        {resolvedRoute === "profile" && (
          <ProfilePage
            user={user}
            profile={profile}
            onUpdated={(u, p) => {
              setUser(u);
              setProfile(p);
            }}
          />
        )}

        {resolvedRoute === "settings" && (
          <SettingsPage
            theme={theme}
            profile={profile}
            onToggleTheme={handleToggleTheme}
            onUpdated={(u, p) => {
              setUser(u);
              setProfile(p);
            }}
          />
        )}
      </WorkspaceShell>
    </MotionConfig>
  );
}
