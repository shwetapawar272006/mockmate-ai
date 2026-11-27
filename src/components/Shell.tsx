import React from "react";
import {
  BarChart3,
  Briefcase,
  Code2,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Mic,
  Moon,
  Plus,
  Settings,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";
import type { User } from "../types";

export type AppRoute =
  | "landing"
  | "login"
  | "register"
  | "dashboard"
  | "setup"
  | "interview"
  | "voice"
  | "coding"
  | "resume"
  | "jd"
  | "analytics"
  | "roadmap"
  | "history"
  | "profile"
  | "settings";

interface ShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute, param?: string) => void;
  user: User;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onLogout: () => void;
  breadcrumb: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  route: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { route: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { route: "setup", label: "Interview Setup", icon: Plus },
  { route: "voice", label: "Voice Room", icon: Mic },
  { route: "coding", label: "Coding Studio", icon: Code2 },
  { route: "resume", label: "Resume Analyzer", icon: FileText },
  { route: "jd", label: "JD Skill Gap", icon: Briefcase },
  { route: "analytics", label: "Analytics", icon: BarChart3 },
  { route: "roadmap", label: "Learning Roadmap", icon: Map },
  { route: "history", label: "Interview History", icon: History },
  { route: "profile", label: "Profile", icon: UserIcon },
  { route: "settings", label: "Settings", icon: Settings },
];

export function WorkspaceShell({
  route,
  onNavigate,
  user,
  theme,
  onToggleTheme,
  onLogout,
  breadcrumb,
  children,
}: ShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between py-5 px-3">
      <div>
        <button
          type="button"
          onClick={() => {
            onNavigate("dashboard");
            setMobileOpen(false);
          }}
          className="flex items-center px-3 pb-6 text-left font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          MockMate
        </button>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              route === item.route || (route === "interview" && item.route === "setup");
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  onNavigate(item.route);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 px-1">
        <div className="flex items-center gap-3 px-2 py-2">
          <img
            src="/src/assets/images/candidate_default_avatar_1795800048820.jpg"
            alt={user.fullName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.fullName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] sticky top-0 h-screen overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-[#0E1420] h-full border-r border-slate-200 dark:border-slate-800 z-10 overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute top-4 right-3 p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1420]/95 backdrop-blur flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-900 dark:text-slate-100">MockMate</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("setup")}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Start Interview</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
