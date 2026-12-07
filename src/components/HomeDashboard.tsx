'use client';

import React from 'react';
import {
  Award,
  Calendar,
  Check,
  ChevronRight,
  Flame,
  Play,
  TrendingUp,
  Utensils,
} from 'lucide-react';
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
  upcomingSchedule: ScheduleItem | null;
  attendance: AttendanceResponse | null;
  exerciseLibrary: Exercise[];
  totalSessions: number;
  lastWorkout: HistorySession | null;
  weeklyFrequency: Array<{ session_date: string; sessions_count: number; total_duration: number }>;
  personalRecords: PersonalRecord[];
  todayDate: string;
  onStartWorkout: (workoutDayId?: string, scheduleId?: string, customName?: string) => void;
  onResumeWorkout: () => void;
  onToggleTodayAttendance: () => void;
  onNavigateTab: (tab: 'home' | 'workout' | 'history' | 'progress' | 'profile') => void;
  onOpenSubView: (view: 'diet' | 'attendance' | 'planner' | 'settings') => void;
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

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  settings,
  activeSession,
  activeSplit,
  todaySchedule,
  upcomingSchedule,
  attendance,
  exerciseLibrary,
  totalSessions,
  lastWorkout,
  weeklyFrequency,
  personalRecords,
  todayDate,
  onStartWorkout,
  onResumeWorkout,
  onToggleTodayAttendance,
  onNavigateTab,
  onOpenSubView,
}) => {
  const w = settings.dashboard_widgets;
  const todayAtt = attendance?.records.find((r) => r.date === todayDate);
  const isPresentToday = todayAtt?.status === 'present';
  const defaultDay = activeSplit?.days[0];
  const last7 = getLast7Days(todayDate);
  const freqMap = new Map(weeklyFrequency.map((f) => [f.session_date, f.sessions_count]));

  const formatDuration = (sec: number) => {
    if (!sec) return '0m';
    const m = Math.round(sec / 60);
    if (m < 60) return `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  };

  return (
    <div className="space-y-6">
      {/* Motivational Greeting + Primary Focus */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-lime-600 dark:text-lime-400 tracking-wide">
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
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] mt-1">
            {activeSplit ? `Active Split: ${activeSplit.name}` : 'Custom Training Schedule'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeSession ? (
            <button
              onClick={onResumeWorkout}
              className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-[#0F1114] font-semibold text-sm px-5 py-3 rounded-xl transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume {activeSession.workout_day_name}</span>
            </button>
          ) : (
            <button
              onClick={() => {
                if (todaySchedule && todaySchedule.computedStatus === 'planned') {
                  onStartWorkout(
                    todaySchedule.workout_day_id || undefined,
                    todaySchedule.id,
                    todaySchedule.title
                  );
                } else if (
                  todaySchedule &&
                  (todaySchedule.computedStatus === 'rest' ||
                    todaySchedule.computedStatus === 'missed')
                ) {
                  onStartWorkout(undefined, undefined, 'Custom Workout');
                } else {
                  onStartWorkout(defaultDay?.id, undefined, defaultDay?.name);
                }
              }}
              className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm px-5 py-3 rounded-xl transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {todaySchedule && todaySchedule.computedStatus === 'planned'
                  ? `Start ${todaySchedule.title}`
                  : todaySchedule &&
                      (todaySchedule.computedStatus === 'rest' ||
                        todaySchedule.computedStatus === 'missed')
                    ? 'Start Custom Workout'
                    : defaultDay
                      ? `Start ${defaultDay.name}`
                      : 'Start Workout'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Hero Grid: Today's Workout + Attendance KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {w.todayWorkout && (
          <section className="lg:col-span-7 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden flex flex-col justify-between">
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                    Today&apos;s Workout
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] dark:text-white mt-0.5">
                    {todaySchedule
                      ? todaySchedule.computedStatus === 'rest'
                        ? 'Rest & Recovery Day'
                        : todaySchedule.computedStatus === 'missed'
                          ? `Absent · ${todaySchedule.title}`
                          : todaySchedule.computedStatus === 'completed'
                            ? `${todaySchedule.title} ✓`
                            : todaySchedule.title
                      : defaultDay
                        ? defaultDay.name
                        : 'Open Workout Session'}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => onOpenSubView('planner')}
                    className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:text-lime-600 dark:hover:text-lime-400 hover:underline whitespace-nowrap min-h-[44px] px-2 cursor-pointer"
                  >
                    Planner
                  </button>
                  <button
                    onClick={() => onNavigateTab('workout')}
                    className="text-xs font-medium text-lime-700 dark:text-lime-400 hover:underline whitespace-nowrap min-h-[44px] px-2 cursor-pointer"
                  >
                    Change Split / Day
                  </button>
                </div>
              </div>

              {todaySchedule?.computedStatus === 'rest' ? (
                <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] mb-4">
                  Scheduled as a recovery day. You can still start a custom workout anytime.
                </p>
              ) : todaySchedule?.computedStatus === 'missed' ? (
                <p className="text-sm text-orange-600 dark:text-orange-400 mb-4">
                  Marked absent today — your workout schedule shifted to the next training day. You can undo or edit this in the Planner.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932] mb-5">
                  {(todaySchedule
                    ? todaySchedule.assignedExercises
                    : defaultDay?.exercises || []
                  )
                    .map((ex, i) => {
                      const exerciseId =
                        'exercise_id' in ex && typeof ex.exercise_id === 'string' ? ex.exercise_id : ex.id;
                      const previous = exerciseLibrary.find((item) => item.id === exerciseId)?.latestSession;
                      const previousSets = previous?.sets
                        .filter((set) => set.weight !== null || set.reps !== null)
                        .map((set) => `Set ${set.set_number}: ${set.weight ?? 0} kg × ${set.reps ?? 0}`)
                        .join(' · ');
                      return (
                        <div key={exerciseId || i} className="py-2.5 text-sm">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-medium text-[#111315] dark:text-[#F4F5F6] truncate">
                              {ex.name}
                            </span>
                            <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF] whitespace-nowrap shrink-0">
                              {ex.muscle_group}
                              {'category' in ex && ex.category ? ` · ${ex.category}` : ''}
                              {'target_sets' in ex && ex.target_sets ? ` · ${ex.target_sets} sets` : ''}
                            </span>
                          </div>
                          {previous ? (
                            <div
                              className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mt-1 truncate"
                              title={`${previous.sessionDate} · ${previous.workoutDayName} · ${previousSets || 'No logged sets'}`}
                            >
                              Last time ({previous.sessionDate}): {previousSets || 'No logged sets'}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#9CA3AF] mt-1">No previous results yet</div>
                          )}
                        </div>
                      );
                    })}
                  {todaySchedule && todaySchedule.assignedExercises.length === 0 && (
                    <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] py-3">
                      No exercises added to this planned day yet — open Planner to customize exercises or add them during the workout.
                    </p>
                  )}
                  {!todaySchedule && !defaultDay?.exercises?.length && (
                    <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] py-3">
                      Select a workout day or build a custom session in the Workout tab.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 bg-[#F1F3F5] dark:bg-[#13161B] border-t border-[#E2E5E9] dark:border-[#242932] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                {activeSplit ? `${activeSplit.name} · ${activeSplit.days.length} days` : 'Ready when you are'}
              </div>
              <button
                onClick={() => {
                  if (activeSession) {
                    onResumeWorkout();
                  } else if (todaySchedule && todaySchedule.computedStatus === 'planned') {
                    onStartWorkout(
                      todaySchedule.workout_day_id || undefined,
                      todaySchedule.id,
                      todaySchedule.title
                    );
                  } else if (
                    todaySchedule &&
                    (todaySchedule.computedStatus === 'rest' ||
                      todaySchedule.computedStatus === 'missed')
                  ) {
                    onStartWorkout(undefined, undefined, 'Custom Workout');
                  } else {
                    onStartWorkout(defaultDay?.id, undefined, defaultDay?.name);
                  }
                }}
                className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm px-4 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {activeSession
                    ? 'Resume Session'
                    : todaySchedule &&
                        (todaySchedule.computedStatus === 'rest' ||
                          todaySchedule.computedStatus === 'missed')
                      ? 'Start Custom Workout'
                      : 'Start Workout'}
                </span>
              </button>
            </div>
          </section>
        )}

        {w.attendance && settings.attendance_tracking_enabled && (
          <section className="lg:col-span-5 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                  Gym Attendance
                </span>
                <button
                  onClick={() => onOpenSubView('attendance')}
                  className="text-xs font-medium text-lime-700 dark:text-lime-400 hover:underline min-h-[44px] px-1 cursor-pointer"
                >
                  Open Calendar
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Sessions</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-1">
                    {totalSessions}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Streak</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 flex items-center gap-1">
                    <span>{attendance?.stats.currentStreak ?? 0}d</span>
                    <Flame className="w-4 h-4" />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Visits</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-1">
                    {attendance?.stats.totalVisits ?? 0}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E2E5E9] dark:border-[#242932]">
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
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer ${
                  isPresentToday
                    ? 'bg-lime-400 text-[#0F1114] hover:bg-lime-300'
                    : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#2C323E]'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{isPresentToday ? 'Present ✓' : 'Mark Present'}</span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Quick Access Strip */}
      {w.quickAccess && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {settings.diet_tracker_enabled && (
            <button
              onClick={() => onOpenSubView('diet')}
              className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-500/50 transition-colors text-left min-h-[60px] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Utensils className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">Diet &amp; Macros</div>
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Meals &amp; water</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
            </button>
          )}

          {settings.attendance_tracking_enabled && (
            <button
              onClick={() => onOpenSubView('attendance')}
              className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-500/50 transition-colors text-left min-h-[60px] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Check className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">Attendance</div>
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Calendar &amp; streak</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
            </button>
          )}

          <button
            onClick={() => onOpenSubView('planner')}
            className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-500/50 transition-colors text-left min-h-[60px] cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Calendar className="w-5 h-5 text-lime-600 dark:text-lime-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">Planner</div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Weekly &amp; monthly</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          </button>

          <button
            onClick={() => onNavigateTab('progress')}
            className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-500/50 transition-colors text-left min-h-[60px] cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <TrendingUp className="w-5 h-5 text-orange-500 dark:text-orange-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">Progress</div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">PRs &amp; charts</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          </button>
        </section>
      )}

      {/* Middle Analytical Row: Last Workout Summary + Weekly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {w.lastWorkout && (
          <section className="lg:col-span-6 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
                Last Workout Summary
              </h3>
              <button
                onClick={() => onNavigateTab('history')}
                className="text-xs font-medium text-lime-700 dark:text-lime-400 hover:underline min-h-[44px] px-1 cursor-pointer"
              >
                Full History
              </button>
            </div>

            {lastWorkout ? (
              <div>
                <div className="text-sm font-semibold text-[#111315] dark:text-white">
                  {lastWorkout.workout_day_name}
                </div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mb-4">
                  {lastWorkout.session_date} · {formatDuration(lastWorkout.duration_seconds)} · {lastWorkout.exercises.length} exercises
                </div>

                <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                  {lastWorkout.exercises.map((ex) => {
                    const topSet = ex.sets.reduce(
                      (best, cur) => ((cur.weight ?? 0) > (best.weight ?? 0) ? cur : best),
                      ex.sets[0]
                    );
                    return (
                      <div key={ex.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-[#111315] dark:text-[#F4F5F6] truncate">
                          {ex.exercise_name}
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#5C6470] dark:text-[#D1D5DB] whitespace-nowrap shrink-0">
                          Weight: {topSet?.weight ?? 0} kg · Reps: {topSet?.reps ?? 0} · Sets: {ex.sets.length}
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
          <section className="lg:col-span-6 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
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
                              ? 'bg-lime-400 h-full'
                              : active
                              ? 'bg-lime-400/50 h-3/5'
                              : attRec?.status === 'rest'
                              ? 'bg-[#D1D5DB] dark:bg-[#2C323E] h-1/4'
                              : 'bg-[#E2E5E9] dark:bg-[#222730] h-2'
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
              <div className="mt-5 pt-4 border-t border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between gap-3">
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
                  className="text-xs font-medium text-lime-700 dark:text-lime-400 hover:underline whitespace-nowrap shrink-0 min-h-[44px] px-2 cursor-pointer"
                >
                  Manage Plan
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Personal Records Row */}
      {w.personalRecords && (
        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-orange-500 dark:text-orange-400" />
              <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
                Personal Records
              </h3>
            </div>
            <button
              onClick={() => onNavigateTab('progress')}
              className="text-xs font-medium text-lime-700 dark:text-lime-400 hover:underline min-h-[44px] px-1 cursor-pointer"
            >
              View Analytics
            </button>
          </div>

          {personalRecords.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {personalRecords.slice(0, 6).map((pr) => (
                <div
                  key={pr.id}
                  className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">
                      {pr.exercise_name}
                    </div>
                    <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                      {pr.muscle_group} · Est 1RM {pr.estimated_1rm} kg
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-sm font-bold text-orange-600 dark:text-orange-400">
                      {pr.max_weight} kg × {pr.reps_at_max_weight}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                      {pr.achieved_at.slice(0, 10)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Complete your first sets to record personal bests automatically.
            </p>
          )}
        </section>
      )}
    </div>
  );
};
