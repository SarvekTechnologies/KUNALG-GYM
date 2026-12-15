"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Calendar,
  Check,
  CheckCircle2,
  Database,
  Dumbbell,
  History,
  Home,
  Play,
  RefreshCw,
  Trophy,
  User,
  X,
} from "lucide-react";
import { api, getAuthToken, setAuthToken } from "@/lib/api";
import {
  invalidateWorkoutRelatedQueries,
  queryKeys,
} from "@/lib/query-client";
import type {
  AttendanceResponse,
  Exercise,
  FinishWorkoutResponse,
  HistorySession,
  PersonalRecord,
  ScheduleItem,
  UserProfile,
  UserSettings,
  WorkoutDay,
  WorkoutMismatchInfo,
  WorkoutSession,
  WorkoutSplit,
} from "@/types";
import { AuthGate } from "./AuthGate";
import { HomeDashboard } from "./HomeDashboard";
import { WelcomeScreen } from "./WelcomeScreen";

const PanelSkeleton = () => (
  <div className="space-y-4 py-2">
    <div className="h-12 w-64 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="h-44 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse" />
      <div className="h-44 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse" />
    </div>
  </div>
);

const ActiveWorkoutMode = dynamic(
  () => import("./ActiveWorkoutMode").then((m) => m.ActiveWorkoutMode),
  { loading: () => <div className="min-h-screen bg-[#0B0D10] p-6"><PanelSkeleton /></div> }
);
const WorkoutHub = dynamic(
  () => import("./WorkoutHub").then((m) => m.WorkoutHub),
  { loading: () => <PanelSkeleton /> }
);
const CompleteHistory = dynamic(
  () => import("./CompleteHistory").then((m) => m.CompleteHistory),
  { loading: () => <PanelSkeleton /> }
);
const ProgressAnalytics = dynamic(
  () => import("./ProgressAnalytics").then((m) => m.ProgressAnalytics),
  { loading: () => <PanelSkeleton /> }
);
const ProfileSettings = dynamic(
  () => import("./ProfileSettings").then((m) => m.ProfileSettings),
  { loading: () => <PanelSkeleton /> }
);
const AttendanceTracker = dynamic(
  () => import("./AttendanceTracker").then((m) => m.AttendanceTracker),
  { loading: () => <PanelSkeleton /> }
);
const DietTracker = dynamic(
  () => import("./DietTracker").then((m) => m.DietTracker),
  { loading: () => <PanelSkeleton /> }
);
const WorkoutPlanner = dynamic(
  () => import("./WorkoutPlanner").then((m) => m.WorkoutPlanner),
  { loading: () => <PanelSkeleton /> }
);
const WorkoutMismatchModal = dynamic(
  () => import("./WorkoutMismatchModal").then((m) => m.WorkoutMismatchModal),
  { loading: () => null }
);

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

const WELCOME_SESSION_KEY = "kunal_gym_welcome_dismissed";

type SetupState = null | "env_missing" | "schema_missing" | "permission_denied";

interface ProgressSummaryPayload {
  personalRecords: PersonalRecord[];
  totalSessions: number;
  weeklyFrequency: Array<{
    session_date: string;
    sessions_count: number;
    total_duration: number;
  }>;
  lastWorkout: HistorySession | null;
}

interface SplitsPayload {
  splits: WorkoutSplit[];
  standaloneDays: WorkoutDay[];
  allDays: WorkoutDay[];
}

export function GymTrackerApp() {
  const queryClient = useQueryClient();

  const [authReady, setAuthReady] = useState(false);
  const [setupState, setSetupState] = useState<SetupState>(null);
  const [setupMessage, setSetupMessage] = useState("");
  const [retrying, setRetrying] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authAccounts, setAuthAccounts] = useState<any[]>([]);

  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(WELCOME_SESSION_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<
    "home" | "workout" | "history" | "progress" | "profile"
  >("home");
  const [progressExerciseId, setProgressExerciseId] = useState<string | null>(null);
  const [subView, setSubView] = useState<
    null | "diet" | "attendance" | "planner"
  >(null);

  const [inWorkoutMode, setInWorkoutMode] = useState(false);
  const [pendingMismatch, setPendingMismatch] = useState<WorkoutMismatchInfo | null>(null);

  const [prBanner, setPrBanner] = useState<
    Array<{ exerciseName: string; maxWeight: number; reps: number }>
  >([]);
  const [toast, setToast] = useState<{
    msg: string;
    tone: "success" | "error";
  } | null>(null);

  const [pendingStartRequest, setPendingStartRequest] = useState<{
    workoutDayId?: string;
    customName?: string;
    exerciseIds?: string[];
    scheduleId?: string;
  } | null>(null);
  const [plannerInitialDate, setPlannerInitialDate] = useState<string | null>(null);
  const [showStartChooser, setShowStartChooser] = useState(false);
  const [startingSession, setStartingSession] = useState(false);

  const todayDate = getTodayDateString();
  const userId = user?.id || "";

  const notify = useCallback((msg: string, tone: "success" | "error" = "success") => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  // TanStack Queries (enabled once authenticated)
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings(userId),
    queryFn: () => api.get<UserSettings>("/settings"),
    enabled: Boolean(userId),
    staleTime: 120_000,
  });

  const exercisesQuery = useQuery({
    queryKey: queryKeys.exercises(userId),
    queryFn: () => api.get<Exercise[]>("/exercises"),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const splitsQuery = useQuery({
    queryKey: queryKeys.splits(userId),
    queryFn: () => api.get<SplitsPayload>("/splits"),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const activeSessionQuery = useQuery({
    queryKey: queryKeys.activeSession(userId),
    queryFn: () => api.get<WorkoutSession | null>("/sessions/active"),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const schedulesQuery = useQuery({
    queryKey: queryKeys.schedules(userId),
    queryFn: () => api.get<ScheduleItem[]>("/schedules"),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const attendanceQuery = useQuery({
    queryKey: queryKeys.attendance(userId),
    queryFn: () => api.get<AttendanceResponse>("/attendance"),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const progressSummaryQuery = useQuery({
    queryKey: queryKeys.progressSummary(userId),
    queryFn: () => api.get<ProgressSummaryPayload>("/progress-summary"),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const settings = settingsQuery.data ?? null;
  const exercises = exercisesQuery.data ?? [];
  const splits = splitsQuery.data?.splits ?? [];
  const standaloneDays = splitsQuery.data?.standaloneDays ?? [];
  const allDays = splitsQuery.data?.allDays ?? [];
  const activeSession = activeSessionQuery.data ?? null;
  const schedules = schedulesQuery.data ?? [];
  const attendance = attendanceQuery.data ?? null;
  const progressSummary: ProgressSummaryPayload = progressSummaryQuery.data ?? {
    personalRecords: [],
    totalSessions: 0,
    weeklyFrequency: [],
    lastWorkout: null,
  };

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
    setWelcomeDismissed(true);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(WELCOME_SESSION_KEY, "1");
      } catch {
        // ignore
      }
    }
    if (userId && settings && !settings.dashboard_widgets?.welcomeDismissed) {
      const nextWidgets = { ...settings.dashboard_widgets, welcomeDismissed: true };
      queryClient.setQueryData<UserSettings>(queryKeys.settings(userId), {
        ...settings,
        dashboard_widgets: nextWidgets,
      });
      api
        .patch<UserSettings>("/settings", { dashboard_widgets: nextWidgets })
        .then((updated) => {
          queryClient.setQueryData<UserSettings>(queryKeys.settings(userId), updated);
        })
        .catch(() => {});
    }
  }, [queryClient, settings, userId]);

  const refreshAllData = useCallback(async () => {
    if (!userId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.settings(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.exercises(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.splits(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.activeSession(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.attendance(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.progressSummary(userId) }),
    ]);
  }, [queryClient, userId]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [activeTab, subView, inWorkoutMode]);

  // Sync theme to documentElement
  useEffect(() => {
    const theme = settings?.theme || "dark";
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)",
      ).matches;
      root.classList.toggle("dark", prefersDark);
    }
  }, [settings?.theme]);

  // Show welcome screen once if enabled in settings and not permanently dismissed
  useEffect(() => {
    if (
      settings?.welcome_screen_enabled &&
      !settings?.dashboard_widgets?.welcomeDismissed &&
      !welcomeDismissed &&
      !inWorkoutMode
    ) {
      setShowWelcome(true);
    }
  }, [
    settings?.welcome_screen_enabled,
    settings?.dashboard_widgets?.welcomeDismissed,
    welcomeDismissed,
    inWorkoutMode,
  ]);

  const bootstrapApp = useCallback(async () => {
    setRetrying(true);
    try {
      const status = await api.get<{ configured?: boolean; users: any[] }>(
        "/auth/status",
      );
      if (status.configured === false) {
        setSetupState("env_missing");
        setSetupMessage(
          "Add your Supabase environment variables so Kunal’s Gym Tracker can persist workouts, history, attendance, and nutrition.",
        );
        return;
      }

      setSetupState(null);
      setSetupMessage("");
      setAuthAccounts(status.users);

      const existingToken = getAuthToken();
      if (existingToken) {
        try {
          const me = await api.get<{ user: UserProfile }>("/auth/me");
          setUser(me.user);
          return;
        } catch (err: any) {
          if (err?.status === 401 || err?.status === 404) {
            setAuthToken(null);
          } else {
            throw err;
          }
        }
      }

      try {
        const auto = await api.post<{ token: string; user: UserProfile }>(
          "/auth/auto-session",
        );
        setAuthToken(auto.token);
        setUser(auto.user);
      } catch (err: any) {
        if (err?.code === "SESSION_SECRET_NOT_CONFIGURED") {
          setSetupState("env_missing");
          setSetupMessage(err.message);
        }
      }
    } catch (err: any) {
      if (err?.code === "SUPABASE_NOT_CONFIGURED") {
        setSetupState("env_missing");
        setSetupMessage(err.message);
      } else if (err?.code === "SUPABASE_SCHEMA_MISSING") {
        setSetupState("schema_missing");
        setSetupMessage(err.message);
      } else if (err?.code === "SUPABASE_PERMISSION_DENIED") {
        setSetupState("permission_denied");
        setSetupMessage(err.message);
      } else {
        setSetupState("env_missing");
        setSetupMessage(
          err?.message || "Unable to connect to database.",
        );
      }
    } finally {
      setRetrying(false);
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    bootstrapApp();
  }, [bootstrapApp]);

  const handleAuthenticated = useCallback(
    async (authedUser: UserProfile) => {
      queryClient.clear();
      setUser(authedUser);
    },
    [queryClient]
  );

  const handleSignOut = useCallback(async () => {
    setAuthToken(null);
    queryClient.clear();
    setUser(null);
    setInWorkoutMode(false);
    setShowWelcome(false);
    setWelcomeDismissed(false);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(WELCOME_SESSION_KEY);
      } catch {
        // ignore
      }
    }
    setActiveTab("home");
    setSubView(null);
    setProgressExerciseId(null);
    setPendingMismatch(null);
    setPrBanner([]);
    try {
      const status = await api.get<{ users: any[] }>("/auth/status");
      setAuthAccounts(status.users);
    } catch {
      // ignore
    }
  }, [queryClient]);

  const toggleTodayAttendanceMutation = useMutation({
    mutationFn: async (currentlyPresent: boolean) => {
      if (currentlyPresent) {
        await api.delete(`/attendance/${todayDate}`);
        return false;
      }
      await api.put(`/attendance/${todayDate}`, { status: "present" });
      return true;
    },
    onSuccess: async (markedPresent) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.attendance(userId) });
      notify(markedPresent ? "Marked present for today ✓" : "Today attendance unticked");
    },
    onError: (err: any) => {
      notify(err?.message || "Could not update today's attendance", "error");
    },
  });

  const discardSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.delete(`/sessions/${sessionId}/discard`);
    },
    onSuccess: async () => {
      queryClient.setQueryData(queryKeys.activeSession(userId), null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.activeSession(userId) });
      notify("Unfinished session discarded");
    },
    onError: (err: any) => {
      notify(err?.message || "Could not discard active session", "error");
    },
  });

  const startFreshSession = useCallback(
    async (
      workoutDayId?: string,
      customName?: string,
      exerciseIds?: string[],
      scheduleId?: string,
    ) => {
      if (startingSession) return;
      setStartingSession(true);
      try {
        const started = await api.post<WorkoutSession>("/sessions/start", {
          workoutDayId,
          scheduleId,
          customName,
          exerciseIds,
          sessionDate: todayDate,
        });
        queryClient.setQueryData(queryKeys.activeSession(userId), started);
        setInWorkoutMode(true);
        dismissWelcome();
      } catch (err: any) {
        if (err?.status === 409) {
          try {
            const recovered = await api.get<WorkoutSession | null>("/sessions/active");
            if (recovered) {
              queryClient.setQueryData(queryKeys.activeSession(userId), recovered);
              setInWorkoutMode(true);
              dismissWelcome();
              return;
            }
          } catch {
            // fall through to toast
          }
        }
        notify(err?.message || "Could not start workout session", "error");
      } finally {
        setStartingSession(false);
      }
    },
    [dismissWelcome, notify, queryClient, startingSession, todayDate, userId]
  );

  const handleStartWorkout = useCallback(
    async (
      workoutDayId?: string,
      customName?: string,
      exerciseIds?: string[],
      scheduleId?: string,
    ) => {
      if (activeSession) {
        const hasExplicitTarget = Boolean(
          scheduleId || workoutDayId || (exerciseIds && exerciseIds.length > 0),
        );
        if (!hasExplicitTarget) {
          setInWorkoutMode(true);
          dismissWelcome();
          return;
        }

        const activeHasLoggedSets = activeSession.exercises.some((ex) =>
          ex.sets.some(
            (s) => s.weight !== null || s.reps !== null || s.completed === 1,
          ),
        );

        if (!activeHasLoggedSets) {
          try {
            await api.delete(`/sessions/${activeSession.id}/discard`);
            queryClient.setQueryData(queryKeys.activeSession(userId), null);
            await startFreshSession(workoutDayId, customName, exerciseIds, scheduleId);
            return;
          } catch {
            // fall through to prompt
          }
        }

        setPendingStartRequest({ workoutDayId, customName, exerciseIds, scheduleId });
        return;
      }

      await startFreshSession(workoutDayId, customName, exerciseIds, scheduleId);
    },
    [activeSession, dismissWelcome, queryClient, startFreshSession, userId]
  );

  const activeSplit = useMemo(
    () => splits.find((s) => s.is_active) || splits[0] || null,
    [splits]
  );

  const todaySchedules = useMemo(
    () => schedules.filter((s) => s.scheduled_date === todayDate),
    [schedules, todayDate]
  );

  const todaySchedule = useMemo(() => {
    const plannedList = todaySchedules.filter((s) => s.status === "planned");
    return (
      plannedList.find((s) => s.assignedExercises.length > 0) ||
      plannedList[plannedList.length - 1] ||
      todaySchedules.find((s) => s.status === "completed") ||
      todaySchedules[0] ||
      null
    );
  }, [todaySchedules]);

  const upcomingSchedule = useMemo(
    () =>
      schedules.find(
        (s) => s.scheduled_date > todayDate && s.computedStatus === "planned",
      ) || null,
    [schedules, todayDate]
  );

  const todayCompletedWorkout = useMemo(() => {
    if (progressSummary.lastWorkout?.session_date === todayDate) {
      return progressSummary.lastWorkout;
    }
    return null;
  }, [progressSummary.lastWorkout, todayDate]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex items-center justify-center">
        <div className="font-display text-2xl font-bold tracking-wide">
          KUNAL&apos;S GYM TRACKER
        </div>
      </div>
    );
  }

  if (setupState) {
    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl bg-[#171A1F] border border-[#2A2F38] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
              <Database className="w-6 h-6 text-lime-400" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-lime-400">
                CHAL KUNAL, TU KAR LEGA! 🔥
              </p>
              <h1 className="font-display text-3xl font-bold text-white mt-1">
                {setupState === "schema_missing"
                  ? "Initialize Your Supabase Tables"
                  : setupState === "permission_denied"
                    ? "Grant Supabase Table Permissions"
                    : "Connect Your Supabase Database"}
              </h1>
              <p className="text-sm text-[#9CA3AF] mt-1.5">
                {setupMessage ||
                  "Add your Supabase credentials and run the SQL schema once to launch directly into your training dashboard."}
              </p>
            </div>
          </div>

          <div className="bg-[#111317] border border-[#262B34] rounded-xl p-4 space-y-3 text-xs text-[#D1D5DB]">
            {setupState === "permission_denied" ? (
              <div>
                <div className="font-semibold text-white mb-1.5">
                  Run this once in your Supabase SQL Editor to grant{" "}
                  <code className="text-lime-400">service_role</code> table access:
                </div>
                <pre className="bg-[#0B0D10] border border-[#222730] rounded-lg p-3 overflow-x-auto font-mono text-[11px] text-lime-300 leading-relaxed">
                  {`GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;`}
                </pre>
              </div>
            ) : (
              <>
                <div>
                  <div className="font-semibold text-white mb-1.5">
                    1. Add these environment variables (e.g. in{" "}
                    <code className="text-lime-400">.env.local</code> or your host
                    Secrets):
                  </div>
                  <pre className="bg-[#0B0D10] border border-[#222730] rounded-lg p-3 overflow-x-auto font-mono text-[11px] text-lime-300 leading-relaxed">
                    {`NEXT_PUBLIC_SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="YOUR_SUPABASE_SERVICE_ROLE_KEY"
SESSION_SECRET="YOUR_RANDOM_SESSION_SECRET"`}
                  </pre>
                  <p className="text-[#9CA3AF] mt-2">
                    In Vercel, add all three under Project Settings → Environment
                    Variables for Production, then redeploy. Generate a long random
                    session secret. Keep both secrets server-only; never prefix
                    either with NEXT_PUBLIC_.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-white mb-1">
                    2. Run{" "}
                    <code className="text-lime-400">supabase/schema.sql</code> in
                    your Supabase SQL Editor
                  </div>
                  <p className="text-[#9CA3AF]">
                    This creates all 15 workout, exercise library, attendance,
                    schedule, and nutrition tables.
                  </p>
                </div>
              </>
            )}
          </div>

          <button
            onClick={bootstrapApp}
            disabled={retrying}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-60 text-[#0F1114] text-sm font-semibold min-h-[48px] transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${retrying ? "animate-spin" : ""}`}
            />
            <span>
              {retrying
                ? "Checking Database Connection..."
                : "Check Connection & Launch Dashboard"}
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate accounts={authAccounts} onAuthenticated={handleAuthenticated} />
    );
  }

  const bootstrapDataError =
    settingsQuery.error ||
    exercisesQuery.error ||
    splitsQuery.error ||
    schedulesQuery.error ||
    attendanceQuery.error ||
    progressSummaryQuery.error;

  if (!settings) {
    if (bootstrapDataError) {
      return (
        <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#171A1F] border border-[#2A2F38] rounded-2xl p-6 text-center space-y-4">
            <div className="text-base font-bold text-white">
              Could not load your training log
            </div>
            <p className="text-xs text-[#9CA3AF]">
              {(bootstrapDataError as Error)?.message || "Transient connection error."}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => refreshAllData()}
                className="px-4 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-xs font-bold cursor-pointer"
              >
                Retry Loading
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2.5 rounded-xl bg-[#222730] text-xs font-semibold cursor-pointer"
              >
                Switch Account
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex items-center justify-center p-4">
        <div className="w-full max-w-lg space-y-4">
          <div className="h-24 rounded-2xl bg-[#171A1F] border border-[#252B36] animate-pulse" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-36 rounded-2xl bg-[#171A1F] border border-[#252B36] animate-pulse" />
            <div className="h-36 rounded-2xl bg-[#171A1F] border border-[#252B36] animate-pulse" />
          </div>
          <div className="text-center text-xs text-[#9CA3AF]">
            Loading your training log...
          </div>
        </div>
      </div>
    );
  }

  const handleTriggerQuickStart = () => {
    dismissWelcome();
    if (activeSession) {
      setInWorkoutMode(true);
      return;
    }
    if (
      todaySchedule &&
      todaySchedule.computedStatus === "planned" &&
      todaySchedule.assignedExercises.length > 0
    ) {
      handleStartWorkout(
        todaySchedule.workout_day_id || undefined,
        todaySchedule.title,
        todaySchedule.assignedExercises.map((e) => e.id),
        todaySchedule.id,
      );
      return;
    }
    setShowStartChooser(true);
  };

  if (showWelcome) {
    return (
      <WelcomeScreen
        userName={user.name}
        motivationalVisuals={settings.motivational_visuals_enabled}
        todayWorkoutName={todaySchedule?.title || activeSplit?.days[0]?.name}
        onEnterDashboard={dismissWelcome}
        onQuickStartWorkout={handleTriggerQuickStart}
      />
    );
  }

  if (inWorkoutMode && activeSession) {
    return (
      <>
        <ActiveWorkoutMode
          session={activeSession}
          allExercises={exercises}
          plannedTodayExercises={todaySchedule?.assignedExercises || []}
          settings={settings}
          onSessionChange={(updated) => {
            queryClient.setQueryData(queryKeys.activeSession(userId), updated);
          }}
          onFinished={async (res: FinishWorkoutResponse) => {
            queryClient.setQueryData(queryKeys.activeSession(userId), null);
            setInWorkoutMode(false);
            await invalidateWorkoutRelatedQueries(queryClient, userId);
            if (res.newPrs.length > 0 && settings.pr_notifications_enabled) {
              setPrBanner(res.newPrs);
            }
            if (res.mismatch) {
              setPendingMismatch(res.mismatch);
            }
            notify("Workout saved permanently!");
          }}
          onDiscarded={async () => {
            queryClient.setQueryData(queryKeys.activeSession(userId), null);
            setInWorkoutMode(false);
            await invalidateWorkoutRelatedQueries(queryClient, userId);
            notify("Unfinished workout discarded");
          }}
          onMinimize={() => setInWorkoutMode(false)}
          onNotify={notify}
        />
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-xs font-semibold shadow-lg ${
              toast.tone === "error"
                ? "bg-red-500 text-white"
                : "bg-lime-400 text-[#0F1114]"
            }`}
          >
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  const navItems: Array<{
    id: typeof activeTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "home", label: "Home", icon: <Home className="w-5 h-5" /> },
    { id: "workout", label: "Workout", icon: <Dumbbell className="w-5 h-5" /> },
    { id: "history", label: "History", icon: <History className="w-5 h-5" /> },
    {
      id: "progress",
      label: "Progress",
      icon: <Activity className="w-5 h-5" />,
    },
    { id: "profile", label: "Profile", icon: <User className="w-5 h-5" /> },
  ];

  const handleOpenMismatchForToday = () => {
    if (
      !todaySchedule ||
      todaySchedule.computedStatus !== "planned" ||
      !todayCompletedWorkout
    ) {
      return;
    }
    const matchingUpcoming = schedules.find(
      (s) =>
        s.scheduled_date > todayDate &&
        s.status === "planned" &&
        s.title.trim().toLowerCase() ===
          todayCompletedWorkout.workout_day_name.trim().toLowerCase()
    );
    setPendingMismatch({
      scheduleId: todaySchedule.id,
      scheduledDate: todaySchedule.scheduled_date,
      plannedTitle: todaySchedule.title,
      plannedCategory: todaySchedule.category,
      plannedWorkoutDayId: todaySchedule.workout_day_id,
      plannedExerciseCount: todaySchedule.assignedExercises.length,
      performedSessionId: todayCompletedWorkout.id,
      performedTitle: todayCompletedWorkout.workout_day_name,
      performedCategory: todayCompletedWorkout.category,
      performedWorkoutDayId: todayCompletedWorkout.workout_day_id,
      performedExerciseIds: todayCompletedWorkout.exercises.map((e) => e.exercise_id),
      performedExerciseNames: todayCompletedWorkout.exercises.map((e) => e.exercise_name),
      matchingUpcomingSchedule: matchingUpcoming
        ? {
            id: matchingUpcoming.id,
            scheduled_date: matchingUpcoming.scheduled_date,
            title: matchingUpcoming.title,
          }
        : null,
    });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8F9FA] dark:bg-[#0B0D10] text-[#111315] dark:text-[#F4F5F6] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#111419]/95 backdrop-blur-md border-b border-[#E2E5E9] dark:border-[#232832]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          <button
            onClick={() => {
              setActiveTab("home");
              setSubView(null);
            }}
            className="inline-flex items-center gap-2 sm:gap-2.5 font-display text-base sm:text-xl font-bold tracking-tight text-[#111315] dark:text-white min-w-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-lime-400 text-[#0B0D10] flex items-center justify-center shrink-0 shadow-sm shadow-lime-400/25">
              <Dumbbell className="w-4 h-4" />
            </span>
            <span className="truncate">KUNAL&apos;S GYM TRACKER</span>
          </button>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-[#F1F3F5] dark:bg-[#171B23] border border-[#E2E5E9] dark:border-[#252B36] text-xs font-semibold">
            {navItems.map((item) => {
              const active = activeTab === item.id && !subView;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === "progress" && activeTab !== "progress") {
                      setProgressExerciseId(null);
                    }
                    setActiveTab(item.id);
                    setSubView(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white dark:bg-[#232A36] text-lime-700 dark:text-lime-400 shadow-sm"
                      : "text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              title="All workouts, sets, attendance, and settings save automatically"
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-lime-400/10 border border-lime-500/25 text-[11px] font-semibold text-lime-700 dark:text-lime-400"
            >
              <Check className="w-3 h-3" /> Auto-Save On
            </span>
            <button
              onClick={handleTriggerQuickStart}
              disabled={startingSession}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer disabled:opacity-60 ${
                activeSession
                  ? "bg-orange-500 hover:bg-orange-400 text-[#0B0D10] shadow-sm shadow-orange-500/20"
                  : "bg-lime-400 hover:bg-lime-300 text-[#0B0D10] shadow-sm shadow-lime-400/20"
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="sm:hidden">{activeSession ? "Resume" : "Start"}</span>
              <span className="hidden sm:inline">
                {activeSession ? "Resume Workout" : "Start Workout"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
        {bootstrapDataError && (
          <div className="bg-red-500/10 border border-red-500/35 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-red-700 dark:text-red-300 font-medium">
              Sync warning: {(bootstrapDataError as Error)?.message || "Some data could not refresh."}
            </span>
            <button
              type="button"
              onClick={() => refreshAllData()}
              className="px-3 py-1.5 rounded-lg bg-red-500 text-white font-semibold cursor-pointer"
            >
              Retry Sync
            </button>
          </div>
        )}

        {activeSession && !inWorkoutMode && (
          <div className="bg-orange-500/10 border border-orange-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                Unfinished Workout Recovered
              </div>
              <div className="text-sm font-bold">
                {activeSession.workout_day_name} ·{" "}
                {activeSession.exercises.length} exercises in progress
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={discardSessionMutation.isPending}
                onClick={() => discardSessionMutation.mutate(activeSession.id)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 min-h-[40px] cursor-pointer disabled:opacity-50"
              >
                {discardSessionMutation.isPending ? "Discarding..." : "Discard"}
              </button>
              <button
                onClick={() => setInWorkoutMode(true)}
                className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-[#0F1114] text-xs font-semibold min-h-[40px] cursor-pointer"
              >
                Resume Workout
              </button>
            </div>
          </div>
        )}

        {prBanner.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[#111315] dark:text-white">
                  New Personal Best{prBanner.length > 1 ? "s" : ""} Achieved!
                </div>
                <div className="text-xs text-[#5C6470] dark:text-[#D1D5DB] mt-0.5 font-mono">
                  {prBanner
                    .map(
                      (p) =>
                        `${p.exerciseName}: ${p.maxWeight} kg × ${p.reps} reps`,
                    )
                    .join(" · ")}
                </div>
              </div>
            </div>
            <button
              onClick={() => setPrBanner([])}
              className="p-1 text-[#9CA3AF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {subView === "diet" ? (
          <DietTracker
            userId={userId}
            todayDate={todayDate}
            settings={settings}
            onBack={() => setSubView(null)}
            onNotify={notify}
          />
        ) : subView === "attendance" ? (
          <AttendanceTracker
            attendance={attendance}
            schedules={schedules}
            todayDate={todayDate}
            onRefresh={refreshAllData}
            onBack={() => setSubView(null)}
            onNotify={notify}
          />
        ) : subView === "planner" ? (
          <WorkoutPlanner
            allDays={allDays}
            exercises={exercises}
            schedules={schedules}
            schedulesLoading={schedulesQuery.isLoading}
            settings={settings}
            todayDate={todayDate}
            initialEditDate={plannerInitialDate}
            onStartScheduledWorkout={(sched) =>
              handleStartWorkout(
                sched.workout_day_id || undefined,
                sched.title,
                sched.assignedExercises.map((e) => e.id),
                sched.id,
              )
            }
            onRefresh={refreshAllData}
            onSettingsUpdated={(updated) => {
              queryClient.setQueryData(queryKeys.settings(userId), updated);
            }}
            onBack={() => {
              setSubView(null);
              setPlannerInitialDate(null);
            }}
            onNotify={notify}
          />
        ) : activeTab === "home" ? (
          <HomeDashboard
            user={user}
            settings={settings}
            activeSession={activeSession}
            activeSplit={activeSplit}
            todaySchedule={todaySchedule}
            todayCompletedWorkout={todayCompletedWorkout}
            upcomingSchedule={upcomingSchedule}
            attendance={attendance}
            attendanceTogglePending={toggleTodayAttendanceMutation.isPending}
            exerciseLibrary={exercises}
            totalSessions={progressSummary.totalSessions}
            lastWorkout={progressSummary.lastWorkout}
            weeklyFrequency={progressSummary.weeklyFrequency}
            personalRecords={progressSummary.personalRecords}
            todayDate={todayDate}
            onStartWorkout={(dayId, schedId, customName, exIds) =>
              handleStartWorkout(dayId, customName, exIds, schedId)
            }
            onResumeWorkout={() => setInWorkoutMode(true)}
            onResolveMismatch={handleOpenMismatchForToday}
            onToggleTodayAttendance={() => {
              const isPresent =
                attendance?.records.find((r) => r.date === todayDate)
                  ?.status === "present";
              toggleTodayAttendanceMutation.mutate(isPresent);
            }}
            onNavigateTab={(t) => {
              if (t === "progress") setProgressExerciseId(null);
              setActiveTab(t);
              setSubView(null);
            }}
            onOpenExerciseProgress={(exId) => {
              setProgressExerciseId(exId);
              setActiveTab("progress");
              setSubView(null);
            }}
            onOpenSubView={(v) => {
              if (v === "settings") {
                setActiveTab("profile");
                setSubView(null);
              } else {
                setPlannerInitialDate(null);
                setSubView(v);
              }
            }}
            onPlanToday={() => {
              setPlannerInitialDate(todayDate);
              setSubView("planner");
            }}
          />
        ) : activeTab === "workout" ? (
          <WorkoutHub
            splits={splits}
            standaloneDays={standaloneDays}
            allDays={allDays}
            exercises={exercises}
            todayDate={todayDate}
            onRefresh={refreshAllData}
            onStartWorkout={(dayId, customName, exIds) =>
              handleStartWorkout(dayId, customName, exIds)
            }
            onNotify={notify}
          />
        ) : activeTab === "history" ? (
          <CompleteHistory
            userId={userId}
            exercises={exercises}
            onDataChanged={refreshAllData}
            onNotify={notify}
          />
        ) : activeTab === "progress" ? (
          <ProgressAnalytics
            userId={userId}
            exercises={exercises}
            personalRecords={progressSummary.personalRecords}
            weeklyFrequency={progressSummary.weeklyFrequency}
            initialExerciseId={progressExerciseId}
            onNotify={notify}
          />
        ) : (
          <ProfileSettings
            user={user}
            settings={settings}
            onUserUpdated={setUser}
            onSettingsUpdated={(updated) => {
              queryClient.setQueryData(queryKeys.settings(userId), updated);
            }}
            onDataRestored={refreshAllData}
            onSignOut={handleSignOut}
            onShowWelcome={() => setShowWelcome(true)}
            onNotify={notify}
          />
        )}
      </main>

      <nav
        aria-label="Primary Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#14171C]/95 backdrop-blur-md border-t border-[#E2E5E9] dark:border-[#242932] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id && !subView;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === "progress" && activeTab !== "progress") {
                    setProgressExerciseId(null);
                  }
                  setActiveTab(item.id);
                  setSubView(null);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] px-1 rounded-xl transition-colors cursor-pointer ${
                  isActive
                    ? "text-lime-700 dark:text-lime-400 font-semibold"
                    : "text-[#5C6470] dark:text-[#9CA3AF]"
                }`}
              >
                {item.icon}
                <span className="text-[10px] sm:text-[11px] tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {pendingMismatch && (
        <WorkoutMismatchModal
          mismatch={pendingMismatch}
          onResolved={async ({ message, startPlannedAfter }) => {
            const targetMismatch = pendingMismatch;
            setPendingMismatch(null);
            await invalidateWorkoutRelatedQueries(queryClient, userId);
            notify(message);
            if (startPlannedAfter) {
              await handleStartWorkout(
                targetMismatch.plannedWorkoutDayId || undefined,
                targetMismatch.plannedTitle,
                undefined,
                targetMismatch.scheduleId,
              );
            }
          }}
          onClose={() => setPendingMismatch(null)}
        />
      )}

      {pendingStartRequest && activeSession && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold">
              Workout Already in Progress
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              You have logged sets in{" "}
              <strong className="text-[#111315] dark:text-white">
                {activeSession.workout_day_name}
              </strong>
              . Would you like to sync exercises from{" "}
              <strong className="text-lime-600 dark:text-lime-400">
                {pendingStartRequest.customName || "the selected workout"}
              </strong>{" "}
              into it, start fresh, or resume as-is?
            </p>
            <div className="space-y-2 pt-1">
              {pendingStartRequest.exerciseIds &&
                pendingStartRequest.exerciseIds.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const updated = await api.post<WorkoutSession>(
                          `/sessions/${activeSession.id}/exercises`,
                          {
                            exercise_ids: pendingStartRequest.exerciseIds,
                            initialSets: 3,
                          },
                        );
                        queryClient.setQueryData(
                          queryKeys.activeSession(userId),
                          updated,
                        );
                        setPendingStartRequest(null);
                        setInWorkoutMode(true);
                        notify("Added planned exercises to your active workout");
                      } catch (err: any) {
                        notify(err.message || "Could not sync exercises", "error");
                      }
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-sm font-bold cursor-pointer"
                  >
                    Add Planned Exercises to Active Workout
                  </button>
                )}
              <button
                type="button"
                onClick={async () => {
                  const req = pendingStartRequest;
                  setPendingStartRequest(null);
                  try {
                    await api.delete(`/sessions/${activeSession.id}/discard`);
                    queryClient.setQueryData(queryKeys.activeSession(userId), null);
                    await startFreshSession(
                      req.workoutDayId,
                      req.customName,
                      req.exerciseIds,
                      req.scheduleId,
                    );
                  } catch (err: any) {
                    notify(err.message || "Could not start new workout", "error");
                  }
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-[#0B0D10] text-sm font-bold cursor-pointer"
              >
                Replace &amp; Start {pendingStartRequest.customName || "New Workout"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingStartRequest(null);
                  setInWorkoutMode(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F1F3F5] dark:bg-[#1E242E] text-sm font-semibold cursor-pointer"
              >
                Resume Existing Workout
              </button>
              <button
                type="button"
                onClick={() => setPendingStartRequest(null)}
                className="w-full py-2 text-xs text-[#9CA3AF] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showStartChooser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold">Start Today&apos;s Workout</h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-1">
                  {todaySchedule?.computedStatus === "completed"
                    ? `Today's scheduled workout "${todaySchedule.title}" is already completed! Start an extra session below if desired.`
                    : todaySchedule?.computedStatus === "planned"
                      ? `Your planned workout "${todaySchedule.title}" does not have exercises assigned yet.`
                      : todaySchedule?.computedStatus === "rest"
                        ? "Today is scheduled as a Rest & Recovery Day."
                        : todaySchedule?.computedStatus === "missed"
                          ? "Today was marked Absent and shifted in your Planner."
                          : "Pick exercises in the Planner or choose a workout day below."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStartChooser(false)}
                className="p-1.5 text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowStartChooser(false);
                  setActiveTab("home");
                  setPlannerInitialDate(todayDate);
                  setSubView("planner");
                }}
                className="w-full py-3 px-4 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>Plan Today&apos;s Exercises</span>
              </button>

              {upcomingSchedule && upcomingSchedule.assignedExercises.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowStartChooser(false);
                    handleStartWorkout(
                      upcomingSchedule.workout_day_id || undefined,
                      upcomingSchedule.title,
                      upcomingSchedule.assignedExercises.map((e) => e.id),
                      undefined,
                    );
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/40 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-[#111315] dark:text-white">
                      Train Next: {upcomingSchedule.title}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                      Scheduled {upcomingSchedule.scheduled_date} · {upcomingSchedule.assignedExercises.length} exercises
                    </div>
                  </div>
                  <Play className="w-3.5 h-3.5 text-lime-500 shrink-0 fill-current" />
                </button>
              )}

              {standaloneDays
                .filter((d) => d.exercises.length > 0)
                .slice(0, 4)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setShowStartChooser(false);
                      handleStartWorkout(d.id, d.name, d.exercises.map((e) => e.exercise_id));
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-lime-400/5 border border-lime-500/25 hover:border-lime-500/50 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#111315] dark:text-white">
                        Routine: {d.name}
                      </div>
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                        {d.exercises.length} exercises
                      </div>
                    </div>
                    <Play className="w-3.5 h-3.5 text-lime-500 shrink-0" />
                  </button>
                ))}

              {((activeSplit?.days?.length ? activeSplit.days : allDays) || [])
                .filter((d) => d.exercises.length > 0)
                .slice(0, 6)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setShowStartChooser(false);
                      handleStartWorkout(d.id, d.name);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/40 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#111315] dark:text-white">
                        {d.name}
                      </div>
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                        {d.exercises.length} exercises
                      </div>
                    </div>
                    <Play className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                  </button>
                ))}
            </div>

            <div className="pt-2 border-t border-[#E2E5E9] dark:border-[#212630] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowStartChooser(false);
                  handleStartWorkout(undefined, "Custom Workout");
                }}
                className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white hover:underline cursor-pointer"
              >
                Start Blank Custom Session
              </button>
              <button
                type="button"
                onClick={() => setShowStartChooser(false)}
                className="text-xs font-medium text-[#9CA3AF] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-3 right-3 sm:left-auto sm:right-6 z-50 px-4 py-3 rounded-xl text-xs font-semibold shadow-lg flex items-center justify-center sm:justify-start gap-2 ${
            toast.tone === "error"
              ? "bg-red-500 text-white"
              : "bg-lime-400 text-[#0F1114]"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
