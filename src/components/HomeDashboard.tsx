'use client';

import React, { useMemo } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Play,
  TrendingUp,
  Trophy,
  Utensils,
} from 'lucide-react';
import {
  computeExerciseSetStats,
  formatDurationCompact,
  formatVolumeKg,
  isValidPerformanceSet,
} from '../lib/performance';
import type {
  AttendanceResponse,
  Exercise,
  HistorySession,
  PersonalRecord,
  ScheduleItem,
  UserProfile,
  UserSettings,
  WorkoutSession,
  WorkoutSplit,
} from '../types';

interface HomeDashboardProps {
  user: UserProfile;
  settings: UserSettings;
  activeSession: WorkoutSession | null;
  activeSplit: WorkoutSplit | null;
  todaySchedule: ScheduleItem | null;
  todayCompletedWorkout?: HistorySession | null;
  upcomingSchedule: ScheduleItem | null;
  attendance: AttendanceResponse | null;
  attendanceTogglePending?: boolean;
  exerciseLibrary: Exercise[];
  totalSessions: number;
  lastWorkout: HistorySession | null;
  weeklyFrequency: Array<{ session_date: string; sessions_count: number; total_duration: number }>;
  personalRecords: PersonalRecord[];
  todayDate: string;
  onStartWorkout: (
    workoutDayId?: string,
    scheduleId?: string,
    customName?: string,
    exerciseIds?: string[]
  ) => void;
  onResumeWorkout: () => void;
  onResolveMismatch?: () => void;
  onToggleTodayAttendance: () => void;
  onNavigateTab: (tab: 'home' | 'workout' | 'history' | 'progress' | 'profile') => void;
  onOpenExerciseProgress?: (exerciseId: string) => void;
  onOpenSubView: (view: 'diet' | 'attendance' | 'planner' | 'settings') => void;
  onPlanToday?: () => void;
}

function getLast7Days(todayStr: string): Array<{ date: string; label: string }> {
  const base = new Date(`${todayStr}T12:00:00Z`);
  const days: Array<{ date: string; label: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    days.push({ date: iso, label });
  }
  return days;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = React.memo(({
  user,
  settings,
  activeSession,
  activeSplit,
  todaySchedule,
  todayCompletedWorkout = null,
  upcomingSchedule,
  attendance,
  attendanceTogglePending = false,
  exerciseLibrary,
  totalSessions,
  lastWorkout,
  weeklyFrequency,
  personalRecords,
  todayDate,
  onStartWorkout,
  onResumeWorkout,
  onResolveMismatch,
  onToggleTodayAttendance,
  onNavigateTab,
  onOpenExerciseProgress,
  onOpenSubView,
  onPlanToday,
}) => {
  const w = settings.dashboard_widgets;
  const todayAtt = attendance?.records.find((r) => r.date === todayDate);
  const isPresentToday = todayAtt?.status === 'present';
  const defaultDay = activeSplit?.days[0];
  const splitDaysWithExercises = useMemo(
    () => (activeSplit?.days || []).filter((d) => d.exercises.length > 0),
    [activeSplit?.days]
  );
  const fallbackDay = splitDaysWithExercises[0] || defaultDay || null;
  const fallbackUpcoming =
    upcomingSchedule && upcomingSchedule.assignedExercises.length > 0 ? upcomingSchedule : null;
  const isCompletedToday =
    todaySchedule?.computedStatus === 'completed' ||
    (!todaySchedule && Boolean(todayCompletedWorkout));
  const isPlannedToday = todaySchedule?.computedStatus === 'planned';
  const plannedWithExercises = Boolean(
    isPlannedToday && todaySchedule && todaySchedule.assignedExercises.length > 0
  );
  const plannedEmpty = Boolean(
    isPlannedToday && todaySchedule && todaySchedule.assignedExercises.length === 0
  );
  const openTodayPlanner = () => {
    if (onPlanToday) onPlanToday();
    else onOpenSubView('planner');
  };
  const handleSmartPrimaryStart = () => {
    if (isCompletedToday) {
      onNavigateTab('history');
      return;
    }
    if (plannedWithExercises && todaySchedule) {
      onStartWorkout(
        todaySchedule.workout_day_id || undefined,
        todaySchedule.id,
        todaySchedule.title,
        todaySchedule.assignedExercises.map((e) => e.id)
      );
      return;
    }
    if (plannedEmpty) {
      openTodayPlanner();
      return;
    }
    if (todaySchedule?.computedStatus === 'missed' && fallbackUpcoming) {
      onStartWorkout(
        fallbackUpcoming.workout_day_id || undefined,
        undefined,
        fallbackUpcoming.title,
        fallbackUpcoming.assignedExercises.map((e) => e.id)
      );
      return;
    }
    if (fallbackDay) {
      onStartWorkout(fallbackDay.id, undefined, fallbackDay.name);
      return;
    }
    openTodayPlanner();
  };
  const primaryStartLabel = isCompletedToday
    ? 'Completed Today · View Log'
    : plannedWithExercises && todaySchedule
      ? `Start ${todaySchedule.title}`
      : plannedEmpty
        ? "Plan Today's Exercises"
        : todaySchedule?.computedStatus === 'missed' && fallbackUpcoming
          ? `Start ${fallbackUpcoming.title}`
          : fallbackDay
            ? `Start ${fallbackDay.name}`
            : "Plan Today's Exercises";
  const last7 = useMemo(() => getLast7Days(todayDate), [todayDate]);
  const exerciseLookup = useMemo(
    () => new Map(exerciseLibrary.map((item) => [item.id, item])),
    [exerciseLibrary]
  );
  const freqMap = useMemo(
    () => new Map(weeklyFrequency.map((f) => [f.session_date, f.sessions_count])),
    [weeklyFrequency]
  );
  const validPersonalRecords = useMemo(
    () => personalRecords.filter((pr) => pr.reps_at_max_weight > 0),
    [personalRecords]
  );
  const renderFallbackActions = (blankCustomName?: string, blankSchedId?: string, includeSplitPills = true) => (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={openTodayPlanner}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-lime-400/15 border border-lime-500/35 text-xs font-semibold text-lime-700 dark:text-lime-300 hover:bg-lime-400/25 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
        <span>Plan Today&apos;s Exercises</span>
      </button>
      {includeSplitPills &&
        splitDaysWithExercises.slice(0, 4).map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => onStartWorkout(d.id, undefined, d.name)}
            className="px-3 py-2 rounded-xl bg-[#F1F3F5] dark:bg-[#1A2029] border border-[#E2E5E9] dark:border-[#252B36] text-xs font-semibold hover:border-lime-500/40 cursor-pointer"
          >
            {d.name} · {d.exercises.length} ex
          </button>
        ))}
      <button
        type="button"
        onClick={() =>
          onStartWorkout(
            blankSchedId ? todaySchedule?.workout_day_id || undefined : undefined,
            blankSchedId,
            blankCustomName || 'Custom Workout',
            blankSchedId ? [] : undefined
          )
        }
        className="px-3 py-2 rounded-xl text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:underline cursor-pointer"
      >
        Blank Session
      </button>
    </div>
  );
  const _legacyFreqPlaceholder = null;

  return (
    <div className="space-y-6">
      {/* Motivational Greeting + Primary Focus */}
      <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] p-4 sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-lime-400/10 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-lime-600 dark:text-lime-400 tracking-wide uppercase">
              {new Date(`${todayDate}T12:00:00`).toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111315] dark:text-white mt-0.5">
              {settings.motivational_visuals_enabled
                ? `CHAL ${user.name.toUpperCase()}, TU KAR LEGA!`
                : `Ready to Train, ${user.name}`}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-2 text-xs text-[#5C6470] dark:text-[#9CA3AF]">
              <span className="px-2.5 py-0.5 rounded-md bg-[#F1F3F5] dark:bg-[#1C2129] font-medium text-[#111315] dark:text-[#D1D5DB]">
                {activeSplit ? `Split: ${activeSplit.name}` : 'Custom Schedule'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#F8F9FA] dark:bg-[#0E1116]">
                {validPersonalRecords.length} PRs logged
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#F8F9FA] dark:bg-[#0E1116]">
                {totalSessions} workouts completed
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto shrink-0">
            {activeSession ? (
              <button
                onClick={onResumeWorkout}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-400 text-[#0B0D10] font-bold text-sm px-5 py-3 rounded-xl transition-colors min-h-[44px] cursor-pointer shadow-sm shadow-orange-500/20"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="truncate">Resume {activeSession.workout_day_name}</span>
              </button>
            ) : (
              <button
                onClick={handleSmartPrimaryStart}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0B0D10] font-bold text-sm px-5 py-3 rounded-xl transition-colors min-h-[44px] cursor-pointer shadow-sm shadow-lime-400/20"
              >
                {plannedEmpty ? (
                  <Calendar className="w-4 h-4 shrink-0" />
                ) : isCompletedToday ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Play className="w-4 h-4 fill-current shrink-0" />
                )}
                <span className="truncate">{primaryStartLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Primary Hero Grid: Today's Workout + Attendance KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {w.todayWorkout && (
          <section className="lg:col-span-7 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden flex flex-col justify-between">
            <div className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 mb-4">
                <div className="min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#5C6470] dark:text-[#9CA3AF]">
                    Today&apos;s Workout
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] dark:text-white mt-0.5 break-words">
                    {todaySchedule
                      ? todaySchedule.computedStatus === 'rest'
                        ? 'Rest & Recovery Day'
                        : todaySchedule.computedStatus === 'missed'
                          ? `Absent · ${todaySchedule.title}`
                          : todaySchedule.computedStatus === 'completed'
                            ? `${todaySchedule.title} ✓`
                            : todaySchedule.title
                      : todayCompletedWorkout
                        ? `${todayCompletedWorkout.workout_day_name} ✓`
                        : defaultDay
                          ? defaultDay.name
                          : 'Open Workout Session'}
                  </h2>
                </div>
                <div className="flex items-center gap-3 shrink-0 -mx-2 sm:mx-0">
                  <button
                    onClick={() => onOpenSubView('planner')}
                    className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:text-lime-600 dark:hover:text-lime-400 hover:underline whitespace-nowrap min-h-[40px] px-2 cursor-pointer"
                  >
                    Planner
                  </button>
                  <button
                    onClick={() => onNavigateTab('workout')}
                    className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline whitespace-nowrap min-h-[40px] px-2 cursor-pointer"
                  >
                    Change Split / Day
                  </button>
                </div>
              </div>

              {isPlannedToday && todayCompletedWorkout && onResolveMismatch && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      You completed <strong>{todayCompletedWorkout.workout_day_name}</strong> today while{' '}
                      <strong>{todaySchedule?.title}</strong> is still planned.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onResolveMismatch}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0D10] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Resolve / Reschedule
                  </button>
                </div>
              )}

              {todaySchedule?.computedStatus === 'rest' ? (
                <div className="space-y-3 mb-4">
                  <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
                    Scheduled as a recovery day. Pick a workout below if you decide to train today.
                  </p>
                  {renderFallbackActions()}
                </div>
              ) : todaySchedule?.computedStatus === 'missed' ? (
                <div className="space-y-3 mb-4">
                  <p className="text-sm text-orange-600 dark:text-orange-400">
                    Marked absent today — your workout schedule shifted to the next training day. You can still plan today or start any split day below.
                  </p>
                  {renderFallbackActions()}
                </div>
              ) : isCompletedToday ? (
                <div className="space-y-3 mb-4">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-lime-400/15 text-lime-700 dark:text-lime-400 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Completed Today — Logged in Workout History</span>
                  </div>
                  {todayCompletedWorkout && todayCompletedWorkout.exercises.length > 0 ? (
                    <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                      {todayCompletedWorkout.exercises.map((ex) => {
                        const stats = computeExerciseSetStats(ex.sets);
                        return (
                          <div key={ex.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                            <span className="font-semibold text-[#111315] dark:text-[#F4F5F6] truncate">
                              {ex.exercise_name}
                            </span>
                            <span className="font-mono tabular-nums text-xs text-[#5C6470] dark:text-[#D1D5DB] shrink-0">
                              {stats.bestSet
                                ? `${stats.bestSet.weight ?? 0} kg × ${stats.bestSet.reps ?? 0}`
                                : `${stats.totalSets} sets`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : todaySchedule && todaySchedule.assignedExercises.length > 0 ? (
                    <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                      {todaySchedule.assignedExercises.map((ex, i) => (
                        <div key={ex.id || i} className="py-2 flex items-center justify-between gap-3 text-sm">
                          <span className="font-semibold text-[#111315] dark:text-[#F4F5F6] truncate">
                            {ex.name}
                          </span>
                          <span className="text-xs text-lime-700 dark:text-lime-400 font-semibold shrink-0">
                            Done ✓
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630] mb-5">
                  {(todaySchedule
                    ? todaySchedule.assignedExercises
                    : defaultDay?.exercises || []
                  ).map((ex, i) => {
                    const exerciseId =
                      'exercise_id' in ex && typeof ex.exercise_id === 'string' ? ex.exercise_id : ex.id;
                    const libEntry = exerciseLookup.get(exerciseId);
                    const previous = libEntry?.latestSession;
                    const previousSets = previous?.sets
                      .filter(isValidPerformanceSet)
                      .map((set) => `${set.weight ?? 0} kg × ${set.reps ?? 0}`)
                      .join(' · ');
                    const pb = libEntry?.personalRecord;
                    return (
                      <div key={exerciseId || i} className="py-2.5 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-[#111315] dark:text-[#F4F5F6] truncate">
                            {ex.name}
                          </span>
                          <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF] whitespace-nowrap shrink-0">
                            {ex.muscle_group}
                            {'category' in ex && ex.category ? ` · ${ex.category}` : ''}
                            {'target_sets' in ex && ex.target_sets ? ` · ${ex.target_sets} sets` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                          {previous ? (
                            <div
                              className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] truncate"
                              title={`${previous.sessionDate} · ${previous.workoutDayName} · ${previousSets || 'No completed sets'}`}
                            >
                              Last ({previous.sessionDate}): {previousSets || 'No completed sets'}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#9CA3AF]">No previous results yet</div>
                          )}
                          {pb && pb.reps_at_max_weight > 0 && (
                            <span className="text-[11px] font-mono font-semibold text-amber-600 dark:text-amber-400">
                              PB: {pb.max_weight} kg × {pb.reps_at_max_weight}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {plannedEmpty && (
                    <div className="py-3 space-y-3">
                      <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
                        No exercises assigned to this planned day yet — pick exercises in the Planner or start a split day below.
                      </p>
                      {renderFallbackActions(todaySchedule?.title || 'Custom Workout', todaySchedule?.id)}
                    </div>
                  )}
                  {!todaySchedule && !defaultDay?.exercises?.length && (
                    <div className="py-3 space-y-3">
                      <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
                        Plan today&apos;s exercises in the Planner or build a custom session in the Workout tab.
                      </p>
                      {renderFallbackActions('Custom Workout', undefined, false)}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F1F3F5] dark:bg-[#0E1116] border-t border-[#E2E5E9] dark:border-[#212630] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                {activeSplit ? `${activeSplit.name} · ${activeSplit.days.length} days` : 'Ready when you are'}
              </div>
              {isCompletedToday && !activeSession ? (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('history')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-[#E2E5E9] dark:bg-[#1E242E] hover:bg-[#D5DAE0] dark:hover:bg-[#28303C] text-[#111315] dark:text-white font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[42px] cursor-pointer"
                  >
                    <span>View Log</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartWorkout(undefined, undefined, 'Extra Workout')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-lime-400 hover:bg-lime-300 text-[#0B0D10] font-bold text-xs px-4 py-2.5 rounded-xl min-h-[42px] cursor-pointer"
                  >
                    <PlusIconFallback />
                    <span>Log Extra</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    if (activeSession) {
                      onResumeWorkout();
                    } else {
                      handleSmartPrimaryStart();
                    }
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0B0D10] font-bold text-sm px-4 py-2.5 rounded-xl transition-colors min-h-[44px] cursor-pointer"
                >
                  {activeSession ? (
                    <Play className="w-4 h-4 fill-current shrink-0" />
                  ) : plannedEmpty ? (
                    <Calendar className="w-4 h-4 shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 fill-current shrink-0" />
                  )}
                  <span className="truncate">
                    {activeSession ? 'Resume Session' : primaryStartLabel}
                  </span>
                </button>
              )}
            </div>
          </section>
        )}

        {w.attendance && settings.attendance_tracking_enabled && (
          <section className="lg:col-span-5 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5C6470] dark:text-[#9CA3AF]">
                  Gym Attendance
                </span>
                <button
                  onClick={() => onOpenSubView('attendance')}
                  className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline min-h-[40px] px-1 cursor-pointer"
                >
                  Open Calendar
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-3 mb-5">
                <div className="p-2 sm:p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] min-w-0">
                  <div className="text-[10px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Sessions</div>
                  <div className="font-mono tabular-nums text-lg sm:text-2xl font-bold text-[#111315] dark:text-white mt-1 truncate">
                    {totalSessions}
                  </div>
                </div>
                <div className="p-2 sm:p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] min-w-0">
                  <div className="text-[10px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Streak</div>
                  <div className="font-mono tabular-nums text-lg sm:text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 flex items-center gap-1 min-w-0">
                    <span className="truncate">{attendance?.stats.currentStreak ?? 0}d</span>
                    <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  </div>
                </div>
                <div className="p-2 sm:p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] min-w-0">
                  <div className="text-[10px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Visits</div>
                  <div className="font-mono tabular-nums text-lg sm:text-2xl font-bold text-[#111315] dark:text-white mt-1 truncate">
                    {attendance?.stats.totalVisits ?? 0}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E2E5E9] dark:border-[#212630]">
              <div>
                <div className="text-sm font-semibold text-[#111315] dark:text-white">
                  {isPresentToday
                    ? 'Checked in today'
                    : todayAtt?.status === 'rest'
                      ? 'Rest day marked'
                      : 'Not checked in yet'}
                </div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Tap to {isPresentToday ? 'untick' : 'mark'} today&apos;s attendance
                </div>
              </div>
              <button
                onClick={onToggleTodayAttendance}
                disabled={attendanceTogglePending}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  isPresentToday
                    ? 'bg-lime-400 text-[#0B0D10] hover:bg-lime-300'
                    : 'bg-[#F1F3F5] dark:bg-[#1E242E] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#28303C]'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>
                  {attendanceTogglePending
                    ? 'Updating...'
                    : isPresentToday
                      ? 'Present'
                      : 'Mark Present'}
                </span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Quick Access Strip */}
      {w.quickAccess && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          {settings.diet_tracker_enabled && (
            <button
              onClick={() => onOpenSubView('diet')}
              className="flex items-center justify-between gap-2 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/50 transition-colors text-left min-h-[64px] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <Utensils className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111315] dark:text-white">Diet</div>
                  <div className="text-[11px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF]">Meals &amp; water</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
            </button>
          )}

          {settings.attendance_tracking_enabled && (
            <button
              onClick={() => onOpenSubView('attendance')}
              className="flex items-center justify-between gap-2 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/50 transition-colors text-left min-h-[64px] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <Check className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111315] dark:text-white">Attendance</div>
                  <div className="text-[11px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF]">Streak &amp; logs</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
            </button>
          )}

          <button
            onClick={() => onOpenSubView('planner')}
            className="flex items-center justify-between gap-2 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/50 transition-colors text-left min-h-[64px] cursor-pointer"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <Calendar className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111315] dark:text-white">Planner</div>
                <div className="text-[11px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF]">Plan &amp; shift</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          </button>

          <button
            onClick={() => onNavigateTab('progress')}
            className="flex items-center justify-between gap-2 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] hover:border-amber-500/50 transition-colors text-left min-h-[64px] cursor-pointer"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <TrendingUp className="w-5 h-5 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111315] dark:text-white">Progress</div>
                <div className="text-[11px] sm:text-xs text-[#5C6470] dark:text-[#9CA3AF]">PRs &amp; charts</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          </button>
        </section>
      )}

      {/* Middle Analytical Row: Last Workout Summary + Weekly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {w.lastWorkout && (
          <section className="lg:col-span-6 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
                Last Workout Summary
              </h3>
              <button
                onClick={() => onNavigateTab('history')}
                className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline min-h-[40px] px-1 cursor-pointer"
              >
                Full History
              </button>
            </div>

            {lastWorkout ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="text-base font-bold text-[#111315] dark:text-white">
                      {lastWorkout.workout_day_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                      <span>{lastWorkout.session_date}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {formatDurationCompact(lastWorkout.duration_seconds)}
                      </span>
                      <span>·</span>
                      <span>{lastWorkout.exercises.length} exercises</span>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                  {lastWorkout.exercises.map((ex) => {
                    const stats = computeExerciseSetStats(ex.sets);
                    const hasPr = ex.sets.some((s) => s.is_pr === 1 && isValidPerformanceSet(s));
                    return (
                      <div
                        key={ex.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3 text-sm"
                      >
                        <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                          <span className="font-semibold text-[#111315] dark:text-[#F4F5F6] truncate">
                            {ex.exercise_name}
                          </span>
                          {hasPr && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold shrink-0">
                              <Award className="w-3 h-3" /> PR
                            </span>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-xs text-[#5C6470] dark:text-[#D1D5DB] sm:text-right">
                          Best: {stats.bestSet?.weight ?? 0} kg × {stats.bestSet?.reps ?? 0} · {stats.totalSets} sets · {formatVolumeKg(stats.totalVolume)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] mb-3">
                  No completed workouts logged yet.
                </p>
                <button
                  onClick={() => onStartWorkout(defaultDay?.id)}
                  className="text-sm font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                >
                  Log your first session
                </button>
              </div>
            )}
          </section>
        )}

        {w.weeklyActivity && (
          <section className="lg:col-span-6 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
                  Weekly Activity
                </h3>
                <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Last 7 days</span>
              </div>

              <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
                {last7.map((d) => {
                  const count = freqMap.get(d.date) || 0;
                  const attRec = attendance?.records.find((r) => r.date === d.date);
                  const active = count > 0 || attRec?.status === 'present';
                  return (
                    <div key={d.date} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div className="w-full max-w-[32px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-lg transition-all ${
                            count > 0
                              ? 'bg-lime-400 h-full shadow-sm shadow-lime-400/20'
                              : active
                                ? 'bg-lime-400/50 h-3/5'
                                : attRec?.status === 'rest'
                                  ? 'bg-[#D1D5DB] dark:bg-[#2C323E] h-1/4'
                                  : 'bg-[#E2E5E9] dark:bg-[#212630] h-2'
                          }`}
                          title={`${d.date}: ${count} workout(s)`}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                        {d.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {w.upcomingWorkout && (
              <div className="mt-5 pt-4 border-t border-[#E2E5E9] dark:border-[#212630] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Upcoming Planned Workout</div>
                  <div className="text-sm font-semibold text-[#111315] dark:text-white truncate mt-0.5">
                    {upcomingSchedule
                      ? `${upcomingSchedule.title} · ${upcomingSchedule.scheduled_date}`
                      : 'No upcoming workout scheduled'}
                  </div>
                </div>
                <button
                  onClick={() => onOpenSubView('planner')}
                  className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline whitespace-nowrap shrink-0 min-h-[40px] px-2 cursor-pointer"
                >
                  Manage Plan
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Personal Best Trophy Showcase */}
      {w.personalRecords && (
        <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-6">
          <div className="flex items-start sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-amber-500" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white leading-tight">
                  Personal Bests (All-Time PRs)
                </h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                  Tap any exercise to inspect its progression
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigateTab('progress')}
              className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline min-h-[40px] px-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All
            </button>
          </div>

          {validPersonalRecords.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {validPersonalRecords.slice(0, 6).map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() =>
                    onOpenExerciseProgress
                      ? onOpenExerciseProgress(pr.exercise_id)
                      : onNavigateTab('progress')
                  }
                  className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] hover:border-amber-500/50 transition-all flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#111315] dark:text-white group-hover:text-amber-500 transition-colors truncate">
                      {pr.exercise_name}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                      {pr.muscle_group} · Est 1RM {pr.estimated_1rm} kg
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-sm font-bold text-amber-600 dark:text-amber-400">
                      {pr.max_weight} kg × {pr.reps_at_max_weight}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                      {pr.achieved_at.slice(0, 10)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Complete your first sets with reps to record personal bests automatically.
            </p>
          )}
        </section>
      )}
    </div>
  );
});

const PlusIconFallback = () => <Play className="w-3.5 h-3.5 fill-current shrink-0" />;
