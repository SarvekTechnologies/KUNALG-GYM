'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Clock,
  Copy,
  Edit3,
  GripVertical,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import type { Exercise, WorkoutDay } from '@/types';
import { SmartNumberInput } from './SmartNumberInput';

const MAX_QUICK_ROUTINES = 10;
const ROUTINE_CATEGORIES = [
  'Strength',
  'Push',
  'Pull',
  'Legs',
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Upper',
  'Lower',
  'Full Body',
  'Cardio',
  'Core',
];

interface RoutineExerciseDraft {
  exercise_id: string;
  name: string;
  muscle_group: string;
  category: string;
  target_sets: number;
  target_reps: number | null;
  target_weight: number | null;
  target_duration_seconds: number | null;
  notes: string;
}

interface DailyRoutinesSectionProps {
  routines: WorkoutDay[];
  exercises: Exercise[];
  todayDate: string;
  onRefresh: () => Promise<void>;
  onStartWorkout: (workoutDayId?: string, customName?: string, exerciseIds?: string[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function estimateRoutineDurationMinutes(items: RoutineExerciseDraft[]): number {
  if (items.length === 0) return 30;
  let totalSeconds = 0;
  for (const item of items) {
    const sets = Math.max(1, item.target_sets || 3);
    const workSec =
      item.target_duration_seconds && item.target_duration_seconds > 0
        ? item.target_duration_seconds
        : 45;
    const restSec = 90;
    totalSeconds += sets * (workSec + restSec);
  }
  // Add 5 min warmup buffer, round to nearest 5 min
  return Math.max(10, Math.round((totalSeconds / 60 + 5) / 5) * 5);
}

export const DailyRoutinesSection: React.FC<DailyRoutinesSectionProps> = ({
  routines,
  exercises,
  todayDate,
  onRefresh,
  onStartWorkout,
  onNotify,
}) => {
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkoutDay | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Strength');
  const [estDuration, setEstDuration] = useState<number | null>(45);
  const [notes, setNotes] = useState('');
  const [draftExercises, setDraftExercises] = useState<RoutineExerciseDraft[]>([]);
  const [exSearch, setExSearch] = useState('');
  const debouncedExSearch = useDebouncedValue(exSearch, 200);
  const [muscleFilter, setMuscleFilter] = useState('All');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Quick Apply-to-Day modal
  const [applyingRoutine, setApplyingRoutine] = useState<WorkoutDay | null>(null);
  const [applyDate, setApplyDate] = useState(todayDate);
  const [applyingDateBusy, setApplyingDateBusy] = useState(false);

  // Delete confirmation
  const [deletingRoutine, setDeletingRoutine] = useState<WorkoutDay | null>(null);
  const [busyRoutineId, setBusyRoutineId] = useState<string | null>(null);

  const atLimit = routines.length >= MAX_QUICK_ROUTINES;

  const filteredLibrary = useMemo(() => {
    const q = debouncedExSearch.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchesMuscle = muscleFilter === 'All' || ex.muscle_group === muscleFilter;
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle_group.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q);
      return matchesMuscle && matchesQuery;
    });
  }, [exercises, muscleFilter, debouncedExSearch]);

  const openCreateModal = () => {
    if (atLimit) {
      onNotify(
        `You have reached the ${MAX_QUICK_ROUTINES}-routine template limit. Edit or delete one first.`,
        'error'
      );
      return;
    }
    setEditingRoutine(null);
    setName('');
    setCategory('Strength');
    setEstDuration(45);
    setNotes('');
    setDraftExercises([]);
    setExSearch('');
    setMuscleFilter('All');
    setShowBuilder(true);
  };

  const openEditModal = (routine: WorkoutDay) => {
    setEditingRoutine(routine);
    setName(routine.name);
    setCategory(routine.category || 'Strength');
    setNotes(routine.notes || '');
    const mapped: RoutineExerciseDraft[] = routine.exercises.map((link) => ({
      exercise_id: link.exercise_id,
      name: link.name,
      muscle_group: link.muscle_group,
      category: link.category,
      target_sets: link.target_sets || 3,
      target_reps: link.target_reps ?? null,
      target_weight: link.target_weight ?? null,
      target_duration_seconds: link.target_duration_seconds ?? null,
      notes: link.notes || '',
    }));
    setDraftExercises(mapped);
    setEstDuration(
      routine.estimated_duration_minutes ?? estimateRoutineDurationMinutes(mapped)
    );
    setExSearch('');
    setMuscleFilter('All');
    setShowBuilder(true);
  };

  const toggleExerciseInDraft = (ex: Exercise) => {
    setDraftExercises((curr) => {
      const exists = curr.some((item) => item.exercise_id === ex.id);
      if (exists) {
        return curr.filter((item) => item.exercise_id !== ex.id);
      }
      const prevSet = ex.latestSession?.sets?.[0];
      return [
        ...curr,
        {
          exercise_id: ex.id,
          name: ex.name,
          muscle_group: ex.muscle_group,
          category: ex.category,
          target_sets: 3,
          target_reps: prevSet?.reps ?? 10,
          target_weight: prevSet?.weight ?? null,
          target_duration_seconds: null,
          notes: '',
        },
      ];
    });
  };

  const moveDraftExercise = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= draftExercises.length || fromIdx === toIdx) return;
    setDraftExercises((curr) => {
      const next = [...curr];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const updateDraftExercise = (
    exerciseId: string,
    patch: Partial<RoutineExerciseDraft>
  ) => {
    setDraftExercises((curr) =>
      curr.map((item) => (item.exercise_id === exerciseId ? { ...item, ...patch } : item))
    );
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        split_id: null,
        name: name.trim(),
        category: category.trim() || 'Strength',
        notes: notes.trim(),
        estimated_duration_minutes:
          estDuration && estDuration > 0
            ? estDuration
            : estimateRoutineDurationMinutes(draftExercises),
        exercises: draftExercises.map((ex) => ({
          exercise_id: ex.exercise_id,
          target_sets: ex.target_sets,
          target_reps: ex.target_reps,
          target_weight: ex.target_weight,
          target_duration_seconds: ex.target_duration_seconds,
          notes: ex.notes.trim(),
        })),
      };

      if (editingRoutine) {
        await api.patch(`/days/${editingRoutine.id}`, payload);
      } else {
        await api.post('/days', payload);
      }
      await onRefresh();
      setShowBuilder(false);
      onNotify(
        editingRoutine
          ? `Updated routine "${payload.name}"`
          : `Created routine "${payload.name}"`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Could not save routine', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (routine: WorkoutDay) => {
    if (atLimit) {
      onNotify(`Limit of ${MAX_QUICK_ROUTINES} routines reached.`, 'error');
      return;
    }
    if (busyRoutineId) return;
    setBusyRoutineId(routine.id);
    try {
      await api.post(`/days/${routine.id}/duplicate`);
      await onRefresh();
      onNotify(`Duplicated "${routine.name}"`);
    } catch (err: any) {
      onNotify(err?.message || 'Could not duplicate routine', 'error');
    } finally {
      setBusyRoutineId(null);
    }
  };

  const handleDeleteRoutine = async () => {
    if (!deletingRoutine || busyRoutineId) return;
    setBusyRoutineId(deletingRoutine.id);
    try {
      await api.delete(`/days/${deletingRoutine.id}`);
      await onRefresh();
      onNotify(
        `Deleted template "${deletingRoutine.name}". Completed workout history preserved.`
      );
      setDeletingRoutine(null);
    } catch (err: any) {
      onNotify(err?.message || 'Could not delete routine', 'error');
    } finally {
      setBusyRoutineId(null);
    }
  };

  const handleApplyToDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingRoutine || !applyDate || applyingDateBusy) return;
    setApplyingDateBusy(true);
    try {
      await api.post('/schedules', {
        scheduled_date: applyDate,
        workout_day_id: applyingRoutine.id,
        title: applyingRoutine.name,
        category: applyingRoutine.category || 'Strength',
        status: 'planned',
        assigned_exercise_ids: applyingRoutine.exercises.map((ex) => ex.exercise_id),
        notes: applyingRoutine.notes || '',
        replace_existing: true,
      });
      await onRefresh();
      setApplyingRoutine(null);
      onNotify(
        `Applied "${applyingRoutine.name}" to ${applyDate}. Day edits won't modify the template.`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Could not apply routine to day', 'error');
    } finally {
      setApplyingDateBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
              Quick Daily Routine Templates
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                atLimit
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-lime-400/15 text-lime-700 dark:text-lime-400'
              }`}
            >
              {routines.length} / {MAX_QUICK_ROUTINES} Routines
            </span>
          </div>
          <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
            Build reusable daily templates with sets, reps, weights, duration, and order. Templates remain completely separate from workout history and day-specific edits.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={atLimit}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0B0D10] text-xs font-bold min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{atLimit ? 'Limit Reached (10/10)' : 'Create Routine Instantly'}</span>
        </button>
      </div>

      {/* Routines Grid */}
      {routines.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {routines.map((routine) => {
            const estMins =
              routine.estimated_duration_minutes ??
              Math.max(
                15,
                routine.exercises.reduce((acc, ex) => acc + (ex.target_sets || 3) * 2.5, 5)
              );
            const isBusy = busyRoutineId === routine.id;

            return (
              <section
                key={routine.id}
                className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl flex flex-col justify-between overflow-hidden"
              >
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                        <span className="px-2 py-0.5 rounded-md bg-[#F1F3F5] dark:bg-[#1C2129] font-semibold text-[#111315] dark:text-[#D1D5DB]">
                          {routine.category || 'Strength'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" /> ~{Math.round(estMins)}m
                        </span>
                        <span>· {routine.exercises.length} exercises</span>
                      </div>
                      <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white truncate mt-1">
                        {routine.name}
                      </h3>
                      {routine.notes && (
                        <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5 line-clamp-2">
                          {routine.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(routine)}
                        title="Edit routine & exercises"
                        aria-label={`Edit ${routine.name}`}
                        className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white hover:bg-[#F1F3F5] dark:hover:bg-[#1E242E] min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={atLimit || isBusy}
                        onClick={() => handleDuplicate(routine)}
                        title={atLimit ? 'Max 10 routines reached' : 'Duplicate routine'}
                        aria-label={`Duplicate ${routine.name}`}
                        className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white hover:bg-[#F1F3F5] dark:hover:bg-[#1E242E] disabled:opacity-35 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeletingRoutine(routine)}
                        title="Delete routine"
                        aria-label={`Delete ${routine.name}`}
                        className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Exercise list */}
                  {routine.exercises.length > 0 ? (
                    <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                      {routine.exercises.map((ex, idx) => {
                        const targetParts: string[] = [`${ex.target_sets} sets`];
                        if (ex.target_reps) targetParts.push(`${ex.target_reps} reps`);
                        if (ex.target_weight !== null && ex.target_weight !== undefined) {
                          targetParts.push(`${ex.target_weight} kg`);
                        }
                        if (ex.target_duration_seconds) {
                          targetParts.push(
                            ex.target_duration_seconds >= 60
                              ? `${Math.round(ex.target_duration_seconds / 60)}m`
                              : `${ex.target_duration_seconds}s`
                          );
                        }
                        return (
                          <div
                            key={ex.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#111315] dark:text-[#F4F5F6] truncate">
                                <span className="font-mono text-[#9CA3AF] mr-1.5">{idx + 1}.</span>
                                {ex.name}
                              </div>
                              {ex.notes && (
                                <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] truncate pl-4">
                                  {ex.notes}
                                </div>
                              )}
                            </div>
                            <span className="font-mono tabular-nums text-[11px] text-[#5C6470] dark:text-[#D1D5DB] shrink-0">
                              {targetParts.join(' · ')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                      No exercises added yet — click Edit to add exercises.
                    </p>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="px-4 sm:px-5 py-3 bg-[#F8F9FA] dark:bg-[#0E1116] border-t border-[#E2E5E9] dark:border-[#212630] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setApplyingRoutine(routine);
                      setApplyDate(todayDate);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#171B23] border border-[#E2E5E9] dark:border-[#252B36] hover:border-lime-500/50 text-xs font-semibold min-h-[40px] cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-lime-600 dark:text-lime-400" />
                    <span>Apply to Day</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onStartWorkout(
                        routine.id,
                        routine.name,
                        routine.exercises.map((e) => e.exercise_id)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-xs font-bold min-h-[40px] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start Routine</span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-lime-500 mx-auto" />
          <div className="text-base font-bold text-[#111315] dark:text-white">
            Create Your First Instant Daily Routine
          </div>
          <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] max-w-md mx-auto">
            Save up to 10 ready-to-launch routine templates with custom exercises, sets, reps, target weights, durations, and notes.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-xs font-bold min-h-[44px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Routine Now</span>
          </button>
        </div>
      )}

      {/* Instant Routine Create / Edit Modal */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <form
            onSubmit={handleSaveRoutine}
            className="w-full max-w-3xl max-h-[92dvh] bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-[#E2E5E9] dark:border-[#212630] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                  {editingRoutine ? 'Edit Routine Template' : 'Instant Daily Routine Creator'}
                </h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Configure routine details, select exercises, and set target sets, reps, weight &amp; duration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="p-2 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              {/* Top Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Routine Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Heavy Push Express"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
                  >
                    {ROUTINE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                      Est. Min
                    </label>
                    <button
                      type="button"
                      onClick={() => setEstDuration(estimateRoutineDurationMinutes(draftExercises))}
                      className="text-[10px] font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                    >
                      Auto
                    </button>
                  </div>
                  <SmartNumberInput
                    value={estDuration}
                    allowDecimal={false}
                    placeholder="45"
                    ariaLabel="Estimated duration minutes"
                    onChangeValue={setEstDuration}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Optional Routine Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Warmup guidance, tempo, or supersets..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
                />
              </div>

              {/* Selected Exercises Order + Targets */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111315] dark:text-white">
                    Routine Exercises ({draftExercises.length})
                  </span>
                  <span className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                    Drag or use arrows to reorder
                  </span>
                </div>

                {draftExercises.length > 0 ? (
                  <div className="space-y-2.5">
                    {draftExercises.map((ex, idx) => (
                      <div
                        key={ex.exercise_id}
                        draggable
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx !== null) moveDraftExercise(dragIdx, idx);
                          setDragIdx(null);
                        }}
                        className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-4 h-4 text-[#9CA3AF] hidden sm:block shrink-0 cursor-grab" />
                            <span className="font-mono text-xs font-bold text-lime-700 dark:text-lime-400">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#111315] dark:text-white truncate">
                                {ex.name}
                              </div>
                              <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                                {ex.muscle_group} · {ex.category}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveDraftExercise(idx, idx - 1)}
                              disabled={idx === 0}
                              aria-label={`Move ${ex.name} up`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveDraftExercise(idx, idx + 1)}
                              disabled={idx === draftExercises.length - 1}
                              aria-label={`Move ${ex.name} down`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftExercises((curr) =>
                                  curr.filter((item) => item.exercise_id !== ex.exercise_id)
                                )
                              }
                              aria-label={`Remove ${ex.name}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-red-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] text-[#5C6470] dark:text-[#9CA3AF] mb-0.5">
                              Sets
                            </label>
                            <SmartNumberInput
                              value={ex.target_sets}
                              allowDecimal={false}
                              ariaLabel={`${ex.name} sets`}
                              onChangeValue={(v) =>
                                updateDraftExercise(ex.exercise_id, {
                                  target_sets: Math.max(1, Math.min(12, v ?? 3)),
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono text-xs min-h-[38px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#5C6470] dark:text-[#9CA3AF] mb-0.5">
                              Target Reps
                            </label>
                            <SmartNumberInput
                              value={ex.target_reps}
                              allowDecimal={false}
                              placeholder="10"
                              ariaLabel={`${ex.name} reps`}
                              onChangeValue={(v) =>
                                updateDraftExercise(ex.exercise_id, { target_reps: v })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono text-xs min-h-[38px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#5C6470] dark:text-[#9CA3AF] mb-0.5">
                              Weight (kg)
                            </label>
                            <SmartNumberInput
                              value={ex.target_weight}
                              allowDecimal={true}
                              placeholder="kg"
                              ariaLabel={`${ex.name} weight`}
                              onChangeValue={(v) =>
                                updateDraftExercise(ex.exercise_id, { target_weight: v })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono text-xs min-h-[38px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#5C6470] dark:text-[#9CA3AF] mb-0.5">
                              Duration (sec)
                            </label>
                            <SmartNumberInput
                              value={ex.target_duration_seconds}
                              allowDecimal={false}
                              placeholder="optional"
                              ariaLabel={`${ex.name} duration seconds`}
                              onChangeValue={(v) =>
                                updateDraftExercise(ex.exercise_id, {
                                  target_duration_seconds: v,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono text-xs min-h-[38px]"
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={ex.notes}
                          onChange={(e) =>
                            updateDraftExercise(ex.exercise_id, { notes: e.target.value })
                          }
                          placeholder="Optional exercise cue or tempo note..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] text-xs"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-center text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                    Pick exercises from your library below to include them in this routine.
                  </div>
                )}
              </div>

              {/* Exercise Library Picker */}
              <div className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] space-y-2.5">
                <div className="text-xs font-bold text-[#111315] dark:text-white">
                  Add / Remove Exercises
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex-1 flex items-center gap-2 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-xl px-3 min-h-[42px]">
                    <Search className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                    <input
                      type="text"
                      value={exSearch}
                      onChange={(e) => setExSearch(e.target.value)}
                      placeholder="Search exercises..."
                      className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                  <select
                    value={muscleFilter}
                    onChange={(e) => setMuscleFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] text-xs min-h-[42px]"
                  >
                    <option value="All">All Muscles</option>
                    {['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core', 'Full Body', 'Cardio'].map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-[#E2E5E9] dark:divide-[#212630] rounded-xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36]">
                  {filteredLibrary.map((ex) => {
                    const selected = draftExercises.some((d) => d.exercise_id === ex.id);
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => toggleExerciseInDraft(ex)}
                        className={`w-full px-3 py-2.5 min-h-[42px] flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                          selected
                            ? 'bg-lime-400/10 text-[#111315] dark:text-white'
                            : 'hover:bg-[#F8F9FA] dark:hover:bg-[#181D26]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{ex.name}</div>
                          <div className="text-[10px] text-[#5C6470] dark:text-[#9CA3AF]">
                            {ex.muscle_group} · {ex.category}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            selected
                              ? 'bg-lime-400 text-[#0B0D10]'
                              : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#5C6470] dark:text-[#D1D5DB]'
                          }`}
                        >
                          {selected ? (
                            <>
                              <Check className="w-3 h-3" /> Added
                            </>
                          ) : (
                            '+ Add'
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2E5E9] dark:border-[#212630] flex items-center justify-end gap-2 bg-[#F8F9FA] dark:bg-[#0E1116]">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0B0D10] text-xs font-bold min-h-[42px] cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : editingRoutine
                    ? 'Save Routine Changes'
                    : 'Create Routine'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Apply Saved Routine to a Particular Date */}
      {applyingRoutine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleApplyToDate}
            className="w-full max-w-sm bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
                  Apply Routine to Calendar Day
                </h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                  Schedule <strong>{applyingRoutine.name}</strong> ({applyingRoutine.exercises.length} exercises). Modifying that day later won&apos;t change this template.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingRoutine(null)}
                className="p-1.5 text-[#9CA3AF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Select Date
              </label>
              <input
                type="date"
                value={applyDate}
                min={todayDate}
                onChange={(e) => setApplyDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyingRoutine(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] min-h-[40px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={applyingDateBusy || !applyDate}
                className="px-4 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-60 text-[#0B0D10] text-xs font-bold min-h-[40px] cursor-pointer"
              >
                {applyingDateBusy ? 'Applying...' : 'Apply to Date'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Routine */}
      {deletingRoutine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-xl font-bold text-[#111315] dark:text-white">
              Delete Routine Template?
            </h3>
            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
              Remove template <strong>{deletingRoutine.name}</strong>? All completed workouts and exercise history are safely preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingRoutine(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] min-h-[40px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyRoutineId === deletingRoutine.id}
                onClick={handleDeleteRoutine}
                className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-400 disabled:opacity-60 text-white text-xs font-bold min-h-[40px] cursor-pointer"
              >
                {busyRoutineId === deletingRoutine.id ? 'Deleting...' : 'Delete Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
