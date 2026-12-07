'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { analyzeProgressiveOverload } from '../lib/overload';
import { playFeedbackTone } from '../lib/sound';
import type {
  ComparisonMode,
  Exercise,
  SessionExercise,
  UserSettings,
  WorkoutSession,
} from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface ActiveWorkoutModeProps {
  session: WorkoutSession;
  allExercises: Exercise[];
  settings: UserSettings;
  onSessionChange: (updated: WorkoutSession) => void;
  onFinished: (newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>) => void;
  onDiscarded: () => void;
  onMinimize: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function formatTimer(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ActiveWorkoutMode: React.FC<ActiveWorkoutModeProps> = ({
  session,
  allExercises,
  settings,
  onSessionChange,
  onFinished,
  onDiscarded,
  onMinimize,
  onNotify,
}) => {
  const [selectedExIndex, setSelectedExIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    const startMs = new Date(session.started_at).getTime();
    const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    return Math.max(session.duration_seconds || 0, diff);
  });

  // Rest Timer
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restRunning, setRestRunning] = useState(false);

  // Overload comparison mode
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('combined');

  // Add Exercise Modal inside active session
  const [showAddEx, setShowAddEx] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [sessionNotes, setSessionNotes] = useState(session.notes || '');
  const [exNotesDraft, setExNotesDraft] = useState('');

  const currentExercise: SessionExercise | undefined =
    session.exercises[selectedExIndex] || session.exercises[0];

  useEffect(() => {
    if (selectedExIndex >= session.exercises.length && session.exercises.length > 0) {
      setSelectedExIndex(session.exercises.length - 1);
    }
  }, [session.exercises.length, selectedExIndex]);

  useEffect(() => {
    setExNotesDraft(currentExercise?.notes || '');
  }, [currentExercise?.id]);

  // Workout Elapsed Timer + Periodic Duration Autosave
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (elapsedSeconds > 0 && elapsedSeconds % 15 === 0) {
      api.patch(`/sessions/${session.id}`, { duration_seconds: elapsedSeconds }).catch(() => {});
    }
  }, [elapsedSeconds, session.id]);

  // Rest Countdown Timer
  useEffect(() => {
    if (!restRunning) return;
    const id = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          playFeedbackTone('timer', settings.sound_effects_enabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning, settings.sound_effects_enabled]);

  const startRest = (sec: number) => {
    setRestRemaining(sec);
    setRestRunning(true);
  };

  const handleUpdateSet = async (
    seId: string,
    setId: string,
    patch: { weight?: number | null; reps?: number | null; completed?: boolean }
  ) => {
    // Optimistically update local session state immediately so fast typing never glitches
    const updatedExercises = session.exercises.map((ex) => {
      if (ex.id !== seId) return ex;
      return {
        ...ex,
        sets: ex.sets.map((st) =>
          st.id === setId
            ? {
                ...st,
                ...patch,
                completed: patch.completed !== undefined ? (patch.completed ? 1 : 0) : st.completed,
              }
            : st
        ),
      };
    });
    onSessionChange({ ...session, exercises: updatedExercises });

    if (patch.completed) {
      playFeedbackTone('set', settings.sound_effects_enabled);
    }

    try {
      await api.patch(`/sessions/${session.id}/sets/${setId}`, patch);
    } catch (err: any) {
      onNotify(err.message || 'Autosave failed — check connection', 'error');
    }
  };

  const handleAddSet = async (seId: string) => {
    try {
      const createdSet = await api.post<any>(`/sessions/${session.id}/exercises/${seId}/sets`);
      const updatedExercises = session.exercises.map((ex) =>
        ex.id === seId ? { ...ex, sets: [...ex.sets, createdSet] } : ex
      );
      onSessionChange({ ...session, exercises: updatedExercises });
    } catch (err: any) {
      onNotify(err.message || 'Could not add set', 'error');
    }
  };

  const handleDeleteSet = async (seId: string, setId: string) => {
    try {
      await api.delete(`/sessions/${session.id}/sets/${setId}`);
      const updatedExercises = session.exercises.map((ex) => {
        if (ex.id !== seId) return ex;
        const remaining = ex.sets
          .filter((s) => s.id !== setId)
          .map((s, idx) => ({ ...s, set_number: idx + 1 }));
        return { ...ex, sets: remaining };
      });
      onSessionChange({ ...session, exercises: updatedExercises });
    } catch (err: any) {
      onNotify(err.message || 'Could not delete set', 'error');
    }
  };

  const handleReorderSet = async (seId: string, fromIdx: number, toIdx: number) => {
    const ex = session.exercises.find((e) => e.id === seId);
    if (!ex || toIdx < 0 || toIdx >= ex.sets.length) return;
    const copy = [...ex.sets];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const renumbered = copy.map((s, idx) => ({ ...s, set_number: idx + 1 }));

    onSessionChange({
      ...session,
      exercises: session.exercises.map((e) => (e.id === seId ? { ...e, sets: renumbered } : e)),
    });

    try {
      await api.put(`/sessions/${session.id}/exercises/${seId}/sets/reorder`, {
        orderedSetIds: renumbered.map((s) => s.id),
      });
    } catch (err: any) {
      onNotify(err.message || 'Could not reorder sets', 'error');
    }
  };

  const handleAddExerciseToSession = async (exerciseId: string) => {
    try {
      const updated = await api.post<WorkoutSession>(`/sessions/${session.id}/exercises`, {
        exercise_id: exerciseId,
        initialSets: 3,
      });
      onSessionChange(updated);
      setShowAddEx(false);
      setSelectedExIndex(updated.exercises.length - 1);
    } catch (err: any) {
      onNotify(err.message || 'Could not add exercise', 'error');
    }
  };

  const handleRemoveExerciseFromSession = async (seId: string) => {
    try {
      await api.delete(`/sessions/${session.id}/exercises/${seId}`);
      const nextExercises = session.exercises.filter((e) => e.id !== seId);
      onSessionChange({ ...session, exercises: nextExercises });
      setSelectedExIndex(0);
    } catch (err: any) {
      onNotify(err.message || 'Could not remove exercise', 'error');
    }
  };

  const handleSaveExerciseNotes = async (seId: string, notes: string) => {
    onSessionChange({
      ...session,
      exercises: session.exercises.map((e) => (e.id === seId ? { ...e, notes } : e)),
    });
    try {
      await api.patch(`/sessions/${session.id}/exercises/${seId}`, { notes });
    } catch {
      // ignore transient error
    }
  };

  const handleDismissReminder = async (exerciseId: string, previousSessionId: string) => {
    try {
      await api.post('/reminders/dismiss', { exerciseId, previousSessionId });
      onSessionChange({
        ...session,
        exercises: session.exercises.map((e) =>
          e.exercise_id === exerciseId ? { ...e, reminderDismissedForSessionId: previousSessionId } : e
        ),
      });
    } catch {
      // ignore
    }
  };

  const handleFinishWorkout = async () => {
    setFinishing(true);
    try {
      const res = await api.post<{
        session: WorkoutSession;
        newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>;
      }>(`/sessions/${session.id}/finish`, {
        duration_seconds: elapsedSeconds,
        notes: sessionNotes,
        workout_day_name: session.workout_day_name,
      });
      if (res.newPrs.length > 0 && settings.pr_notifications_enabled) {
        playFeedbackTone('pr', settings.sound_effects_enabled);
      }
      onFinished(res.newPrs);
    } catch (err: any) {
      onNotify(err.message || 'Failed to finish workout', 'error');
    } finally {
      setFinishing(false);
    }
  };

  const handleDiscard = async () => {
    try {
      await api.delete(`/sessions/${session.id}/discard`);
      onDiscarded();
    } catch (err: any) {
      onNotify(err.message || 'Failed to discard session', 'error');
    }
  };

  const overload = currentExercise
    ? analyzeProgressiveOverload(
        currentExercise.previousSession,
        currentExercise.sets,
        comparisonMode,
        settings.min_comparison_reps
      )
    : null;

  const isReminderVisible =
    Boolean(overload?.shouldShowReminder) &&
    settings.performance_reminders_enabled &&
    currentExercise?.previousSession &&
    (settings.persistent_reminders_enabled ||
      currentExercise.reminderDismissedForSessionId !== currentExercise.previousSession.sessionId) &&
    currentExercise.reminderDismissedForSessionId !== currentExercise.previousSession.sessionId;

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0F1114] text-[#111315] dark:text-[#F4F5F6] pb-24">
      {/* Focused Sticky Top Bar (compact <= 64px) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#14171C]/95 backdrop-blur-md border-b border-[#E2E5E9] dark:border-[#242932]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onMinimize}
              title="Minimize to browse app while keeping session active"
              className="p-2 rounded-xl bg-[#F1F3F5] dark:bg-[#1F242D] text-[#111315] dark:text-white min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="font-display text-lg sm:text-xl font-bold truncate">
                {session.workout_day_name}
              </div>
              <div className="font-mono tabular-nums text-xs text-lime-700 dark:text-lime-400 flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                <span>{formatTimer(elapsedSeconds)}</span>
                <span className="text-[#9CA3AF]">· Autosaving</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setConfirmDiscard(true)}
              className="px-3 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 min-h-[40px] whitespace-nowrap cursor-pointer"
            >
              Discard
            </button>
            <button
              onClick={handleFinishWorkout}
              disabled={finishing}
              className="inline-flex items-center gap-1.5 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors min-h-[42px] whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{finishing ? 'Saving...' : 'Finish Workout'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Exercise Switcher + Rest Timer Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {session.exercises.map((ex, idx) => {
              const allDone =
                ex.sets.length > 0 && ex.sets.every((s) => s.completed === 1 || (s.weight !== null && s.reps !== null));
              return (
                <button
                  key={ex.id}
                  onClick={() => setSelectedExIndex(idx)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] border cursor-pointer ${
                    idx === selectedExIndex
                      ? 'bg-lime-400 text-[#0F1114] border-lime-400'
                      : allDone
                      ? 'bg-white dark:bg-[#171A1F] text-lime-700 dark:text-lime-400 border-lime-500/40'
                      : 'bg-white dark:bg-[#171A1F] text-[#111315] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#2A2F38]'
                  }`}
                >
                  {idx + 1}. {ex.exercise_name}
                </button>
              );
            })}
            <button
              onClick={() => setShowAddEx(true)}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F5] dark:bg-[#1E222A] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#272D38] whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Exercise</span>
            </button>
          </div>

          {/* Built-in Rest Timer */}
          <div className="flex items-center gap-2 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl px-3 py-1.5 shrink-0">
            <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Rest:</span>
            <span className="font-mono tabular-nums text-sm font-bold text-[#111315] dark:text-white min-w-[46px]">
              {formatTimer(restRemaining)}
            </span>
            {[60, 90, 120].map((sec) => (
              <button
                key={sec}
                onClick={() => startRest(sec)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F1F3F5] dark:bg-[#222730] hover:bg-lime-400 hover:text-[#0F1114] transition-colors min-h-[32px] cursor-pointer"
              >
                {sec}s
              </button>
            ))}
            {restRemaining > 0 && (
              <>
                <button
                  onClick={() => setRestRunning(!restRunning)}
                  aria-label={restRunning ? 'Pause rest timer' : 'Resume rest timer'}
                  className="p-1.5 rounded-lg text-[#5C6470] dark:text-[#D1D5DB] hover:text-white min-h-[32px] min-w-[32px] flex items-center justify-center cursor-pointer"
                >
                  {restRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => {
                    setRestRunning(false);
                    setRestRemaining(0);
                  }}
                  aria-label="Reset rest timer"
                  className="p-1.5 rounded-lg text-[#5C6470] dark:text-[#D1D5DB] hover:text-white min-h-[32px] min-w-[32px] flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {currentExercise ? (
          <>
            {/* Top Exercise Banner: Name + Photo + Notes */}
            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={currentExercise.image_url || '/images/workout_strength_bench_1796577769543.jpg'}
                  alt={currentExercise.exercise_name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 bg-[#111317]"
                />
                <div className="min-w-0">
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                    {currentExercise.muscle_group} · {currentExercise.exercise_category}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] dark:text-white truncate">
                    {currentExercise.exercise_name}
                  </h2>
                  {currentExercise.personalRecord && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-orange-600 dark:text-orange-400 mt-0.5">
                      <Award className="w-3.5 h-3.5" />
                      <span>
                        PR: {currentExercise.personalRecord.max_weight} kg ×{' '}
                        {currentExercise.personalRecord.reps_at_max_weight}
                      </span>
                    </div>
                  )}
                  {currentExercise.library_notes && (
                    <p className="text-xs text-lime-700 dark:text-lime-400 mt-1">
                      Technique cue: {currentExercise.library_notes}
                    </p>
                  )}
                </div>
              </div>

              <button
                onClick={() => handleRemoveExerciseFromSession(currentExercise.id)}
                className="self-start sm:self-center text-xs text-[#5C6470] dark:text-[#9CA3AF] hover:text-red-500 px-3 py-2 rounded-lg min-h-[40px] whitespace-nowrap cursor-pointer"
              >
                Remove from Today
              </button>
            </div>

            {/* PREVIOUS SESSION | CURRENT SESSION Side-by-Side (stacked on mobile) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* PREVIOUS SESSION (Immutable Reference) */}
              <section className="lg:col-span-5 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9] dark:border-[#242932]">
                  <div>
                    <div className="text-xs font-semibold tracking-wide text-[#5C6470] dark:text-[#9CA3AF]">
                      PREVIOUS SESSION
                    </div>
                    {currentExercise.previousSession ? (
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                        {currentExercise.previousSession.sessionDate} ·{' '}
                        {currentExercise.previousSession.workoutDayName}
                      </div>
                    ) : null}
                  </div>
                  <span className="text-[11px] font-medium text-[#9CA3AF]">Read-only</span>
                </div>

                {currentExercise.previousSession ? (
                  <div className="mt-3 space-y-2">
                    {currentExercise.previousSession.sets.map((ps) => (
                      <div
                        key={ps.id}
                        className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] text-sm"
                      >
                        <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                          Set {ps.set_number}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#111315] dark:text-white">
                          {ps.weight ?? 0} kg × {ps.reps ?? 0} reps
                        </span>
                      </div>
                    ))}
                    {currentExercise.previousSession.notes && (
                      <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] pt-2">
                        Note: {currentExercise.previousSession.notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <div className="text-sm font-semibold text-[#111315] dark:text-white">
                      No Previous Session
                    </div>
                    <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-1">
                      Your completed sets today will become the benchmark for next time.
                    </p>
                  </div>
                )}
              </section>

              {/* CURRENT SESSION (Interactive Set Entry) */}
              <section className="lg:col-span-7 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9] dark:border-[#242932]">
                  <div className="text-xs font-semibold tracking-wide text-lime-700 dark:text-lime-400">
                    CURRENT SESSION
                  </div>
                  <button
                    onClick={() => handleAddSet(currentExercise.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-xs font-semibold min-h-[36px] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Set</span>
                  </button>
                </div>

                {/* Column Header */}
                <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                  <div className="col-span-2">Set</div>
                  <div className="col-span-4">Weight (kg)</div>
                  <div className="col-span-3">Reps</div>
                  <div className="col-span-3 text-right">Actions</div>
                </div>

                <div className="space-y-2.5">
                  {currentExercise.sets.map((st, idx) => (
                    <div
                      key={st.id}
                      className={`grid grid-cols-12 gap-2 items-center p-2 rounded-xl border transition-colors ${
                        st.completed
                          ? 'bg-lime-400/10 border-lime-500/40'
                          : 'bg-[#F8F9FA] dark:bg-[#111317] border-[#E2E5E9] dark:border-[#242932]'
                      }`}
                    >
                      <div className="col-span-2 flex items-center gap-1">
                        <span className="font-mono tabular-nums text-sm font-bold pl-1">
                          {st.set_number}
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => handleReorderSet(currentExercise.id, idx, idx - 1)}
                            disabled={idx === 0}
                            aria-label="Move set up"
                            className="text-[#9CA3AF] hover:text-white disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReorderSet(currentExercise.id, idx, idx + 1)}
                            disabled={idx === currentExercise.sets.length - 1}
                            aria-label="Move set down"
                            className="text-[#9CA3AF] hover:text-white disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="col-span-4">
                        <SmartNumberInput
                          value={st.weight}
                          allowDecimal={true}
                          placeholder="kg"
                          ariaLabel={`Set ${st.set_number} weight in kg`}
                          onChangeValue={(val) =>
                            handleUpdateSet(currentExercise.id, st.id, { weight: val })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#1A1E25] border border-[#E2E5E9] dark:border-[#2E3440] font-mono tabular-nums text-sm font-semibold text-[#111315] dark:text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
                        />
                      </div>

                      <div className="col-span-3">
                        <SmartNumberInput
                          value={st.reps}
                          allowDecimal={false}
                          placeholder="reps"
                          ariaLabel={`Set ${st.set_number} reps`}
                          onChangeValue={(val) =>
                            handleUpdateSet(currentExercise.id, st.id, { reps: val })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#1A1E25] border border-[#E2E5E9] dark:border-[#2E3440] font-mono tabular-nums text-sm font-semibold text-[#111315] dark:text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
                        />
                      </div>

                      <div className="col-span-3 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateSet(currentExercise.id, st.id, {
                              completed: st.completed !== 1,
                            })
                          }
                          aria-label={`Mark set ${st.set_number} complete`}
                          className={`p-2 rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center transition-colors cursor-pointer ${
                            st.completed
                              ? 'bg-lime-400 text-[#0F1114]'
                              : 'bg-white dark:bg-[#1D2129] border border-[#E2E5E9] dark:border-[#2E3440] text-[#5C6470] dark:text-[#9CA3AF]'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSet(currentExercise.id, st.id)}
                          aria-label={`Delete set ${st.set_number}`}
                          className="p-2 rounded-lg text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Exercise Notes */}
                <div className="pt-2">
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Session Notes (shown next time)
                  </label>
                  <input
                    type="text"
                    value={exNotesDraft}
                    onChange={(e) => setExNotesDraft(e.target.value)}
                    onBlur={() => handleSaveExerciseNotes(currentExercise.id, exNotesDraft)}
                    placeholder="Tempo, grip, RPE, or cues for next session..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs text-[#111315] dark:text-white min-h-[42px]"
                  />
                </div>
              </section>
            </div>

            {/* Intelligent Progressive Overload Comparison Card */}
            {overload && (
              <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                      Progressive Overload Analysis
                    </div>
                    <h3
                      className={`text-base font-bold mt-0.5 ${
                        overload.status === 'improved' || overload.status === 'heavier_fewer_reps'
                          ? 'text-lime-700 dark:text-lime-400'
                          : overload.status === 'needs_improvement'
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-[#111315] dark:text-white'
                      }`}
                    >
                      {overload.headline}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#F1F3F5] dark:bg-[#111317] rounded-xl border border-[#E2E5E9] dark:border-[#242932] overflow-x-auto">
                    {(
                      [
                        ['combined', 'Combined'],
                        ['reps', 'Reps'],
                        ['weight', 'Weight'],
                        ['matching_set', 'Matching Set'],
                      ] as const
                    ).map(([modeKey, label]) => (
                      <button
                        key={modeKey}
                        onClick={() => setComparisonMode(modeKey)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                          comparisonMode === modeKey
                            ? 'bg-white dark:bg-[#222730] text-[#111315] dark:text-white shadow-sm'
                            : 'text-[#5C6470] dark:text-[#9CA3AF]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-sm text-[#5C6470] dark:text-[#D1D5DB]">{overload.detail}</p>

                {overload.prevWeight !== null && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Previous</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.prevWeight} kg × {overload.prevReps}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Today</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.currWeight !== null ? `${overload.currWeight} kg × ${overload.currReps}` : '—'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Weight Diff</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.weightDiff !== null
                          ? `${overload.weightDiff > 0 ? '+' : ''}${overload.weightDiff} kg`
                          : '—'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Sets (Prev / Now)</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.prevSetsCount} / {overload.currSetsCount}
                      </div>
                    </div>
                  </div>
                )}

                {isReminderVisible && currentExercise.previousSession && (
                  <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-orange-800 dark:text-orange-200">
                      <AlertCircle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                      <span>{overload.detail}</span>
                    </div>
                    <button
                      onClick={() =>
                        handleDismissReminder(
                          currentExercise.exercise_id,
                          currentExercise.previousSession!.sessionId
                        )
                      }
                      className="text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-10 text-center">
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] mb-4">
              No exercises in this workout yet. Add an exercise from your library to begin logging sets.
            </p>
            <button
              onClick={() => setShowAddEx(true)}
              className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm px-5 py-2.5 rounded-xl min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Exercise</span>
            </button>
          </div>
        )}

        {/* Session Workout Notes */}
        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 sm:p-5">
          <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
            Overall Session Notes
          </label>
          <textarea
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            onBlur={() => api.patch(`/sessions/${session.id}`, { notes: sessionNotes }).catch(() => {})}
            rows={2}
            placeholder="Energy level, sleep, pump, or recovery notes..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white"
          />
        </section>
      </main>

      {/* Modal: Add Exercise to Active Workout */}
      {showAddEx && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">Add Exercise to Session</h3>
              <button onClick={() => setShowAddEx(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="flex items-center gap-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] min-h-[44px]">
                <Search className="w-4 h-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search exercise..."
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
              <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                {allExercises
                  .filter(
                    (ex) =>
                      !addSearch.trim() ||
                      ex.name.toLowerCase().includes(addSearch.trim().toLowerCase()) ||
                      ex.muscle_group.toLowerCase().includes(addSearch.trim().toLowerCase())
                  )
                  .map((ex) => (
                    <button
                      key={ex.id}
                      onClick={() => handleAddExerciseToSession(ex.id)}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-[#F8F9FA] dark:hover:bg-[#1E222A] cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-semibold">{ex.name}</div>
                        <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                          {ex.muscle_group} · {ex.category}
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-lime-500 shrink-0" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Discard Dialog */}
      {confirmDiscard && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold">Discard Unfinished Workout?</h3>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              All uncompleted sets from this active session will be discarded. Completed historical workouts are never affected.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDiscard(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Keep Training
              </button>
              <button
                onClick={handleDiscard}
                className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Discard Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
