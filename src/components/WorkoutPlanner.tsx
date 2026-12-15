'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CalendarCog,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  addIsoDays,
  buildRotatingScheduleEntries,
  formatShortDate,
  getSlotOccurrencePreview,
  getWeekdayIndex,
  parseAssignedExerciseIds,
  suggestExercisesForFocus,
  WEEKDAY_OPTIONS,
} from '../lib/planner-utils';
import type {
  Exercise,
  PlannerConfig,
  PlannerRotationSlot,
  ScheduleItem,
  UserSettings,
  WorkoutDay,
} from '../types';
import { ExercisePickerSection } from './ExercisePickerSection';

interface WorkoutPlannerProps {
  allDays: WorkoutDay[];
  exercises: Exercise[];
  schedules: ScheduleItem[];
  schedulesLoading?: boolean;
  settings: UserSettings;
  todayDate: string;
  initialEditDate?: string | null;
  onStartScheduledWorkout: (schedule: ScheduleItem) => void;
  onRefresh: () => Promise<void>;
  onSettingsUpdated: (s: UserSettings) => void;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface WeeklyWorkoutPattern {
  status: 'planned' | 'rest';
  workoutDayId: string;
  title: string;
  category: string;
  exerciseIds: string[];
  weekdays: number[];
}

const FOCUS_PRESETS = [
  { title: 'Chest & Triceps', category: 'Chest' },
  { title: 'Back & Biceps', category: 'Back' },
  { title: 'Shoulders & Core', category: 'Shoulders' },
  { title: 'Legs', category: 'Legs' },
  { title: 'Push', category: 'Push' },
  { title: 'Pull', category: 'Pull' },
  { title: 'Upper Body', category: 'Upper' },
  { title: 'Lower Body', category: 'Lower' },
];

function createDefaultSlot(
  index: number,
  allDays: WorkoutDay[],
  exercises: Exercise[]
): PlannerRotationSlot {
  const preset = FOCUS_PRESETS[index % FOCUS_PRESETS.length];
  const matchedDay = allDays[index];
  const title = matchedDay?.name || preset?.title || `Workout Day ${index + 1}`;
  const category = matchedDay?.category || preset?.category || 'Strength';
  const suggested = suggestExercisesForFocus(title, category, allDays, exercises);
  return {
    title,
    category,
    workoutDayId: matchedDay?.id || null,
    exerciseIds: suggested.exerciseIds,
    alternateEnabled: false,
    alternateTitle: '',
    alternateExerciseIds: [],
    notes: '',
  };
}

function cleanDisplayNotes(notes: string): string {
  return notes.replace(/\s*\[Absent -> shifted to \d{4}-\d{2}-\d{2}\]/g, '').trim();
}

export const WorkoutPlanner: React.FC<WorkoutPlannerProps> = ({
  allDays,
  exercises,
  schedules: rawSchedules,
  schedulesLoading = false,
  settings,
  todayDate,
  initialEditDate,
  onStartScheduledWorkout,
  onRefresh,
  onSettingsUpdated,
  onBack,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly' | 'custom'>('weekly');
  const [weekAnchor, setWeekAnchor] = useState<string>(todayDate);
  const [monthAnchor, setMonthAnchor] = useState<string>(todayDate.slice(0, 7));
  const [customStart, setCustomStart] = useState<string>(todayDate);
  const [customEnd, setCustomEnd] = useState<string>(() => addIsoDays(todayDate, 13));

  const [busyAction, setBusyAction] = useState(false);

  const schedules = useMemo(
    () => rawSchedules.filter((s) => s.scheduled_date >= todayDate),
    [rawSchedules, todayDate]
  );
  const loading = schedulesLoading && schedules.length === 0;

  const plannerConfig: PlannerConfig = settings.planner_config || {
    fixedRestWeekdays: [0],
    autoShiftOnAbsent: true,
    repeatDaysSpan: 90,
    cycleSlots: [],
  };
  const fixedRestWeekdays = plannerConfig.fixedRestWeekdays;

  // Single Day Add/Edit Modal
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [planDayId, setPlanDayId] = useState<string>('');
  const [planTitle, setPlanTitle] = useState('');
  const [planCategory, setPlanCategory] = useState('Strength');
  const [planStatus, setPlanStatus] = useState<'planned' | 'rest' | 'completed'>('planned');
  const [planMoveDate, setPlanMoveDate] = useState('');
  const [planExerciseIds, setPlanExerciseIds] = useState<string[]>([]);
  const [planNotes, setPlanNotes] = useState('');
  const [applyToUpcoming, setApplyToUpcoming] = useState(false);
  const lastHandledInitialDateRef = useRef<string | null>(null);

  // Custom Split Plan Builder Modal
  const [showPlanBuilder, setShowPlanBuilder] = useState(false);
  const [builderMode, setBuilderMode] = useState<'rotating' | 'fixed_weekly'>('rotating');
  const [builderStartDate, setBuilderStartDate] = useState<string>(todayDate);
  const [builderEndDate, setBuilderEndDate] = useState<string>(() => addIsoDays(todayDate, 89));
  const [builderFixedRest, setBuilderFixedRest] = useState<number[]>(fixedRestWeekdays);
  const [builderReplaceExisting, setBuilderReplaceExisting] = useState(true);
  const [builderSlots, setBuilderSlots] = useState<PlannerRotationSlot[]>([]);
  const [weeklyEntries, setWeeklyEntries] = useState<WeeklyWorkoutPattern[]>([]);

  useEffect(() => {
    if (!initialEditDate) {
      lastHandledInitialDateRef.current = null;
      return;
    }
    if (!loading && lastHandledInitialDateRef.current !== initialEditDate) {
      lastHandledInitialDateRef.current = initialEditDate;
      openCreateForDate(initialEditDate);
    }
  }, [loading, initialEditDate, schedules]);

  const syncAll = async () => {
    await onRefresh();
  };

  // --- Single Day Modal Helpers ---
  const openCreateForDate = (rawDate: string) => {
    const date = rawDate < todayDate ? todayDate : rawDate;
    // If the date already has an uncompleted planned/rest item, edit it directly to avoid shadow duplicates
    const existingEditable = schedules.find(
      (s) => s.scheduled_date === date && (s.status === 'planned' || s.status === 'rest')
    );
    if (existingEditable) {
      openEditSchedule(existingEditable);
      return;
    }
    const existingMissed = schedules.find(
      (s) => s.scheduled_date === date && s.status === 'missed'
    );
    if (existingMissed) {
      openEditSchedule(existingMissed);
      return;
    }
    const isFixedRest = fixedRestWeekdays.includes(getWeekdayIndex(date));
    setEditingSchedule(null);
    setModalDate(date);
    setPlanMoveDate(date);
    setPlanStatus(isFixedRest ? 'rest' : 'planned');
    setPlanDayId('');
    setPlanTitle(isFixedRest ? 'Rest & Recovery' : 'Chest & Triceps');
    setPlanCategory(isFixedRest ? 'Rest' : 'Chest');
    setPlanExerciseIds(
      isFixedRest ? [] : suggestExercisesForFocus('Chest & Triceps', 'Chest', allDays, exercises).exerciseIds
    );
    setPlanNotes('');
    setApplyToUpcoming(false);
  };

  const openEditSchedule = (item: ScheduleItem) => {
    setEditingSchedule(item);
    setModalDate(item.scheduled_date);
    setPlanMoveDate(item.scheduled_date);
    setPlanStatus(
      item.status === 'rest' ? 'rest' : item.status === 'completed' ? 'completed' : 'planned'
    );
    setPlanDayId(item.workout_day_id || '');
    setPlanTitle(item.title);
    setPlanCategory(item.category || 'Strength');
    const explicitIds = parseAssignedExerciseIds(item.assigned_exercise_ids_json);
    const resolvedIds =
      explicitIds.length > 0 ? explicitIds : item.assignedExercises.map((e) => e.id);
    setPlanExerciseIds(item.status === 'rest' ? [] : resolvedIds);
    setPlanNotes(cleanDisplayNotes(item.notes || ''));
    // Default "apply to upcoming" to true if upcoming same-named planned days currently have 0 exercises
    const itemTitleLower = item.title.trim().toLowerCase();
    const hasEmptyUpcoming = schedules.some(
      (other) =>
        other.id !== item.id &&
        other.status === 'planned' &&
        other.scheduled_date >= item.scheduled_date &&
        other.title.trim().toLowerCase() === itemTitleLower &&
        other.assignedExercises.length === 0
    );
    setApplyToUpcoming(hasEmptyUpcoming);
  };

  const handleLoadTemplateForSingleDay = (dayId: string) => {
    setPlanDayId(dayId);
    const found = allDays.find((d) => d.id === dayId);
    if (found) {
      setPlanTitle(found.name);
      setPlanCategory(found.category || 'Strength');
      setPlanExerciseIds(found.exercises.map((e) => e.exercise_id));
    }
  };

  const handleSaveSinglePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeMoveDate = !planMoveDate || planMoveDate < todayDate ? todayDate : planMoveDate;
    if (busyAction) return;
    setBusyAction(true);
    try {
      const payload = {
        scheduled_date: safeMoveDate,
        workout_day_id: planStatus === 'rest' ? null : planDayId || null,
        title: planStatus === 'rest' ? 'Rest & Recovery' : planTitle.trim() || 'Planned Workout',
        category: planStatus === 'rest' ? 'Rest' : planCategory.trim() || 'Strength',
        status: planStatus,
        assigned_exercise_ids: planStatus === 'rest' ? [] : planExerciseIds,
        notes: planNotes,
        apply_to_upcoming: planStatus === 'planned' ? applyToUpcoming : false,
      };
      if (editingSchedule) {
        const res = await api.patch<{ propagatedCount?: number }>(
          `/schedules/${editingSchedule.id}`,
          payload
        );
        onNotify(
          res.propagatedCount && res.propagatedCount > 0
            ? `Updated "${payload.title}" & synced ${res.propagatedCount} upcoming ${payload.title} day(s)`
            : 'Updated workout plan'
        );
      } else {
        await api.post('/schedules', payload);
        onNotify(
          `Scheduled ${planStatus === 'rest' ? 'Rest Day' : payload.title} for ${planMoveDate}`
        );
      }
      setModalDate(null);
      await syncAll();
    } catch (err: any) {
      onNotify(err.message || 'Could not save plan', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await api.delete(`/schedules/${id}`);
      setModalDate(null);
      await syncAll();
      onNotify('Removed planned workout');
    } catch (err: any) {
      onNotify(err.message || 'Could not remove plan', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  // --- Absent & Shift +1 Day / Undo ---
  const handleMarkAbsentAndShift = async (date: string, scheduleId?: string) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await api.post<{
        shiftedCount: number;
        absentDate: string;
        shiftedToDate: string;
      }>('/schedules/shift', {
        action: 'mark_absent',
        date,
        scheduleId,
        fixed_rest_weekdays: fixedRestWeekdays,
        sync_attendance: true,
      });
      setModalDate(null);
      await syncAll();
      onNotify(
        `Marked ${res.absentDate} absent — shifted ${res.shiftedCount} day(s) forward (next: ${res.shiftedToDate}, skipping fixed rest days)`
      );
    } catch (err: any) {
      onNotify(err.message || 'Could not shift workout planner', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUndoAbsent = async (date: string, scheduleId?: string) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await api.post('/schedules/shift', {
        action: 'undo_absent',
        date,
        scheduleId,
        fixed_rest_weekdays: fixedRestWeekdays,
        sync_attendance: true,
      });
      setModalDate(null);
      await syncAll();
      onNotify(`Restored ${date} and pulled upcoming workouts back`);
    } catch (err: any) {
      onNotify(err.message || 'Could not undo absent shift', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  // --- Custom Split Plan Builder Helpers ---
  const openPlanBuilder = () => {
    const start = todayDate;
    const span = Math.max(7, Math.min(366, plannerConfig.repeatDaysSpan || 90));
    setBuilderStartDate(start);
    setBuilderEndDate(addIsoDays(start, span - 1));
    setBuilderFixedRest(
      plannerConfig.fixedRestWeekdays.length < 7 ? [...plannerConfig.fixedRestWeekdays] : [0]
    );
    setBuilderReplaceExisting(true);

    if (plannerConfig.cycleSlots && plannerConfig.cycleSlots.length > 0) {
      setBuilderSlots(
        plannerConfig.cycleSlots.map((slot) => {
          const suggested =
            slot.exerciseIds.length === 0
              ? suggestExercisesForFocus(slot.title, slot.category, allDays, exercises).exerciseIds
              : slot.exerciseIds;
          const resolvedAltIds =
            slot.alternateEnabled && slot.alternateExerciseIds.length === 0
              ? [...suggested]
              : [...slot.alternateExerciseIds];
          return {
            ...slot,
            exerciseIds: [...suggested],
            alternateExerciseIds: resolvedAltIds,
          };
        })
      );
    } else {
      setBuilderSlots([
        createDefaultSlot(0, allDays, exercises),
        createDefaultSlot(1, allDays, exercises),
        createDefaultSlot(2, allDays, exercises),
        createDefaultSlot(3, allDays, exercises),
      ]);
    }

    setWeeklyEntries([
      {
        status: 'planned',
        workoutDayId: allDays[0]?.id || '',
        title: 'Chest & Triceps',
        category: 'Chest',
        exerciseIds: [],
        weekdays: [1, 5],
      },
      {
        status: 'rest',
        workoutDayId: '',
        title: 'Rest & Recovery',
        category: 'Rest',
        exerciseIds: [],
        weekdays: [0],
      },
    ]);

    setBuilderMode('rotating');
    setShowPlanBuilder(true);
  };

  const setCycleLength = (nextLength: number) => {
    const clamped = Math.max(1, Math.min(7, nextLength));
    setBuilderSlots((curr) => {
      if (curr.length === clamped) return curr;
      if (curr.length > clamped) return curr.slice(0, clamped);
      const added = Array.from({ length: clamped - curr.length }, (_, idx) =>
        createDefaultSlot(curr.length + idx, allDays, exercises)
      );
      return [...curr, ...added];
    });
  };

  const toggleBuilderFixedRest = (weekday: number) => {
    setBuilderFixedRest((curr) => {
      if (curr.includes(weekday)) {
        return curr.filter((d) => d !== weekday);
      }
      if (curr.length >= 6) {
        onNotify('Leave at least one training day per week', 'error');
        return curr;
      }
      return [...curr, weekday];
    });
  };

  const updateSlot = (index: number, patch: Partial<PlannerRotationSlot>) => {
    setBuilderSlots((curr) =>
      curr.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const slotOccurrences = useMemo(
    () => getSlotOccurrencePreview(builderStartDate, builderFixedRest, builderSlots.length),
    [builderStartDate, builderFixedRest, builderSlots.length]
  );

  // Compute dynamic cycle length options showing exact Day 1 repeat pairing (e.g. "Mon & Fri")
  const cycleOptions = useMemo(() => {
    return [2, 3, 4, 5, 6].map((len) => {
      const occ = getSlotOccurrencePreview(builderStartDate, builderFixedRest, len);
      const first = occ[0]?.firstShort || '';
      const second = occ[0]?.secondShort || '';
      const pairHint =
        len === 6
          ? `${first}–${occ[len - 1]?.firstShort || ''}`
          : first && second
            ? `${first} & ${second}`
            : `${len} Days`;
      return { len, pairHint };
    });
  }, [builderStartDate, builderFixedRest]);

  const builderPreviewEntries = useMemo(() => {
    if (!showPlanBuilder || builderMode !== 'rotating') return [];
    const previewEnd = addIsoDays(builderStartDate, 13);
    const cappedEnd = builderEndDate < previewEnd ? builderEndDate : previewEnd;
    return buildRotatingScheduleEntries({
      startDate: builderStartDate,
      endDate: cappedEnd,
      fixedRestWeekdays: builderFixedRest,
      slots: builderSlots,
    });
  }, [showPlanBuilder, builderMode, builderStartDate, builderEndDate, builderFixedRest, builderSlots]);

  const handleSavePlanBuilder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;

    if (builderMode === 'rotating') {
      if (builderSlots.some((s) => !s.title.trim())) {
        onNotify('Give every workout day in your split a name', 'error');
        return;
      }
      setBusyAction(true);
      try {
        const res = await api.post<{ created: number; planner_config?: PlannerConfig }>(
          '/schedules',
          {
            mode: 'rotating_plan',
            start_date: builderStartDate,
            repeat_until: builderEndDate,
            fixed_rest_weekdays: builderFixedRest,
            replace_existing: builderReplaceExisting,
            auto_shift_on_absent: true,
            slots: builderSlots.map((s) => ({
              title: s.title.trim(),
              category: s.category.trim() || 'Strength',
              workout_day_id: s.workoutDayId,
              exercise_ids: s.exerciseIds,
              alternate_enabled: s.alternateEnabled,
              alternate_title: s.alternateTitle.trim(),
              alternate_exercise_ids: s.alternateExerciseIds,
              notes: s.notes,
            })),
          }
        );
        if (res.planner_config) {
          onSettingsUpdated({ ...settings, planner_config: res.planner_config });
        }
        setShowPlanBuilder(false);
        await syncAll();
        onNotify(`Applied ${builderSlots.length}-day customizable split (${res.created} calendar days)`);
      } catch (err: any) {
        onNotify(err.message || 'Could not apply rotating plan', 'error');
      } finally {
        setBusyAction(false);
      }
      return;
    }

    // Fixed Weekly Mode
    if (weeklyEntries.some((entry) => entry.weekdays.length === 0)) {
      onNotify('Choose at least one weekday for each pattern', 'error');
      return;
    }
    setBusyAction(true);
    try {
      const res = await api.post<{ created?: number }>('/schedules', {
        scheduled_date: builderStartDate,
        repeat_until: builderEndDate,
        replace_existing: builderReplaceExisting,
        fixed_rest_weekdays: builderFixedRest,
        repeat_weekly: weeklyEntries.map((entry) => ({
          status: entry.status,
          workout_day_id: entry.status === 'rest' ? null : entry.workoutDayId || null,
          title: entry.status === 'rest' ? 'Rest & Recovery' : entry.title.trim(),
          category: entry.status === 'rest' ? 'Rest' : entry.category.trim() || 'Strength',
          assigned_exercise_ids: entry.status === 'rest' ? [] : entry.exerciseIds,
          weekdays: entry.weekdays,
        })),
      });
      setShowPlanBuilder(false);
      await syncAll();
      onNotify(`Scheduled ${res.created || 1} weekly entries`);
    } catch (err: any) {
      onNotify(err.message || 'Could not save weekly plan', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  // Build visible dates (strictly from todayDate forward — never prior dates)
  const visibleDates = useMemo(() => {
    if (viewMode === 'weekly') {
      const effectiveStart = weekAnchor < todayDate ? todayDate : weekAnchor;
      return Array.from({ length: 7 }, (_, i) => addIsoDays(effectiveStart, i));
    }
    if (viewMode === 'monthly') {
      const minMonth = todayDate.slice(0, 7);
      const effectiveMonth = monthAnchor < minMonth ? minMonth : monthAnchor;
      const [y, m] = effectiveMonth.split('-').map(Number);
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return Array.from({ length: daysInMonth }, (_, i) => {
        return `${effectiveMonth}-${String(i + 1).padStart(2, '0')}`;
      }).filter((d) => d >= todayDate);
    }
    const clampedStart = customStart < todayDate ? todayDate : customStart;
    const clampedEnd = customEnd < clampedStart ? clampedStart : customEnd;
    const start = new Date(`${clampedStart}T12:00:00Z`);
    const end = new Date(`${clampedEnd}T12:00:00Z`);
    const list: string[] = [];
    for (let d = new Date(start); d <= end && list.length < 367; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      if (iso >= todayDate) list.push(iso);
    }
    return list;
  }, [viewMode, weekAnchor, monthAnchor, customStart, customEnd, todayDate]);

  const statusTextClass = (item: ScheduleItem) => {
    if (item.computedStatus === 'completed') return 'text-lime-700 dark:text-lime-400';
    if (item.computedStatus === 'missed') return 'text-red-600 dark:text-red-400';
    if (item.computedStatus === 'rest') return 'text-[#5C6470] dark:text-[#9CA3AF]';
    return 'text-orange-600 dark:text-orange-400';
  };

  const fixedRestLabel =
    fixedRestWeekdays.length > 0
      ? fixedRestWeekdays
          .map((d) => WEEKDAY_OPTIONS.find((w) => w.value === d)?.short)
          .filter(Boolean)
          .join(', ')
      : 'None';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
              Workout Planner
            </h1>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Set a customizable rotating or weekly split, customize exercises per day, keep fixed rest days, and shift forward if absent.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={openPlanBuilder}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-xs font-bold min-h-[44px] whitespace-nowrap cursor-pointer"
          >
            <CalendarCog className="w-4 h-4" />
            <span>Set Custom Plan</span>
          </button>

          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#E9ECEF] dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl w-full sm:w-auto">
            {(
              [
                ['weekly', 'Weekly'],
                ['monthly', 'Monthly'],
                ['custom', 'Custom'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setViewMode(key)}
                className={`px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap cursor-pointer ${
                  viewMode === key
                    ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                    : 'text-[#5C6470] dark:text-[#9CA3AF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Plan Summary Strip */}
      <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F1F3F5] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] font-semibold">
            Fixed Rest: <span className="text-lime-700 dark:text-lime-400">{fixedRestLabel}</span>
          </span>
          {plannerConfig.cycleSlots.length > 0 ? (
            <span className="text-[#5C6470] dark:text-[#D1D5DB]">
              <strong className="text-[#111315] dark:text-white">
                {plannerConfig.cycleSlots.length}-Day Split:
              </strong>{' '}
              {plannerConfig.cycleSlots.map((s) => s.title).join(' → ')}
            </span>
          ) : (
            <span className="text-[#5C6470] dark:text-[#9CA3AF]">
              No recurring split configured yet — click &ldquo;Set Custom Plan&rdquo; or plan individual days below.
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={openPlanBuilder}
          className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
        >
          {plannerConfig.cycleSlots.length > 0 ? 'Customize Split / Rest Days' : 'Open Plan Builder'}
        </button>
      </div>

      {/* Period Navigator */}
      <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        {viewMode === 'weekly' && (
          <>
            <button
              disabled={weekAnchor <= todayDate}
              onClick={() => {
                const prev = addIsoDays(weekAnchor, -7);
                setWeekAnchor(prev < todayDate ? todayDate : prev);
              }}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] text-xs font-medium min-h-[40px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" /> <span className="sm:hidden">Prev</span><span className="hidden sm:inline">Previous Week</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums">
                {visibleDates[0]} to {visibleDates[visibleDates.length - 1]}
              </span>
              {!visibleDates.includes(todayDate) && (
                <button
                  onClick={() => setWeekAnchor(todayDate)}
                  className="px-2.5 py-1 rounded-lg bg-lime-400/15 text-lime-700 dark:text-lime-400 text-[11px] font-semibold cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
            <button
              onClick={() => setWeekAnchor(addIsoDays(weekAnchor < todayDate ? todayDate : weekAnchor, 7))}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] text-xs font-medium min-h-[40px] cursor-pointer"
            >
              <span className="sm:hidden">Next</span><span className="hidden sm:inline">Next Week</span> <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {viewMode === 'monthly' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <span className="text-sm font-semibold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-lime-500" />
              Select Month
            </span>
            <input
              type="month"
              value={monthAnchor < todayDate.slice(0, 7) ? todayDate.slice(0, 7) : monthAnchor}
              min={todayDate.slice(0, 7)}
              onChange={(e) => {
                const minMonth = todayDate.slice(0, 7);
                setMonthAnchor(e.target.value < minMonth ? minMonth : e.target.value);
              }}
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[42px]"
            />
          </div>
        )}

        {viewMode === 'custom' && (
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2.5 w-full">
            <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">Date Range:</span>
            <input
              type="date"
              value={customStart < todayDate ? todayDate : customStart}
              min={todayDate}
              onChange={(e) => {
                const nextStart = !e.target.value || e.target.value < todayDate ? todayDate : e.target.value;
                setCustomStart(nextStart);
                if (customEnd < nextStart) setCustomEnd(nextStart);
              }}
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[42px]"
            />
            <span className="text-xs text-center hidden sm:inline">to</span>
            <input
              type="date"
              value={customEnd < (customStart < todayDate ? todayDate : customStart) ? (customStart < todayDate ? todayDate : customStart) : customEnd}
              min={customStart < todayDate ? todayDate : customStart}
              onChange={(e) => {
                const minAllowed = customStart < todayDate ? todayDate : customStart;
                setCustomEnd(e.target.value < minAllowed ? minAllowed : e.target.value);
              }}
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[42px]"
            />
          </div>
        )}
      </div>

      {/* Calendar Grid */}
      {loading ? (
        <div className="h-48 rounded-2xl bg-white dark:bg-[#171A1F] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {visibleDates.map((dateStr) => {
            const dayItems = schedules.filter((s) => s.scheduled_date === dateStr);
            const isToday = dateStr === todayDate;
            const isFixedRestDay = fixedRestWeekdays.includes(getWeekdayIndex(dateStr));
            const dayLabel = formatShortDate(dateStr);

            return (
              <div
                key={dateStr}
                className={`bg-white dark:bg-[#171A1F] border rounded-2xl p-3.5 flex flex-col justify-between min-h-[210px] ${
                  isToday
                    ? 'border-lime-500/80 ring-1 ring-lime-500/20'
                    : isFixedRestDay
                      ? 'border-[#E2E5E9] dark:border-[#242932] bg-[#FAFBFB] dark:bg-[#14171C]'
                      : 'border-[#E2E5E9] dark:border-[#2A2F38]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2.5">
                    <span className="text-xs font-semibold text-[#111315] dark:text-white">
                      {dayLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      {isFixedRestDay && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E9ECEF] dark:bg-[#222730] text-[#5C6470] dark:text-[#9CA3AF]">
                          Fixed Rest
                        </span>
                      )}
                      {isToday && (
                        <span className="text-[11px] font-bold text-lime-700 dark:text-lime-400">
                          Today
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {dayItems.map((item) => {
                      const cleanNotes = cleanDisplayNotes(item.notes || '');
                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] space-y-2"
                        >
                          <button
                            onClick={() => openEditSchedule(item)}
                            className="w-full text-left cursor-pointer space-y-1"
                          >
                            <div
                              className={`text-[10px] font-bold uppercase tracking-wide ${statusTextClass(item)}`}
                            >
                              {item.status === 'missed'
                                ? 'Absent · Shifted'
                                : item.computedStatus === 'planned' && dateStr >= todayDate
                                  ? 'Upcoming'
                                  : item.computedStatus}
                            </div>
                            <div className="text-xs font-bold text-[#111315] dark:text-white leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] truncate">
                              {item.category}
                              {item.assignedExercises.length > 0
                                ? ` · ${item.assignedExercises.length} ex`
                                : ''}
                            </div>

                            {item.assignedExercises.length > 0 && item.status !== 'rest' && (
                              <ul className="pt-1 space-y-0.5 border-t border-[#E2E5E9] dark:border-[#20252E]">
                                {item.assignedExercises.slice(0, 4).map((ex) => (
                                  <li
                                    key={ex.id}
                                    className="text-[11px] text-[#374151] dark:text-[#D1D5DB] truncate"
                                  >
                                    • {ex.name}
                                  </li>
                                ))}
                                {item.assignedExercises.length > 4 && (
                                  <li className="text-[10px] text-lime-700 dark:text-lime-400 font-medium">
                                    +{item.assignedExercises.length - 4} more
                                  </li>
                                )}
                              </ul>
                            )}

                            {cleanNotes && (
                              <div className="text-[10px] text-[#5C6470] dark:text-[#9CA3AF] truncate italic">
                                {cleanNotes}
                              </div>
                            )}
                          </button>

                          {item.status === 'planned' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => onStartScheduledWorkout(item)}
                                className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-lime-400/20 hover:bg-lime-400 text-lime-800 dark:text-lime-300 hover:text-[#0F1114] text-xs font-semibold min-h-[38px] transition-colors cursor-pointer"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Start</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyAction}
                                title="Mark Absent & Shift Planner +1 Day"
                                onClick={() => handleMarkAbsentAndShift(item.scheduled_date, item.id)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold min-h-[38px] transition-colors cursor-pointer"
                              >
                                <SkipForward className="w-3 h-3" />
                                <span>Absent</span>
                              </button>
                            </div>
                          )}

                          {item.status === 'missed' && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleUndoAbsent(item.scheduled_date, item.id)}
                              className="w-full inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#E9ECEF] dark:bg-[#222730] hover:bg-[#DDE2E7] dark:hover:bg-[#2C323E] text-xs font-semibold text-[#111315] dark:text-white min-h-[38px] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Undo Absent</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={() => openCreateForDate(dateStr)}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:border-lime-400 hover:text-lime-600 dark:hover:text-lime-400 min-h-[40px] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{dayItems.some((i) => i.status === 'planned' || i.status === 'rest') ? 'Edit Plan' : 'Plan'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: Custom Split Plan Builder */}
      {showPlanBuilder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSavePlanBuilder}
            className="w-full max-w-3xl max-h-[92dvh] bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Header */}
            <div className="px-5 py-4 border-b border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-lime-500" />
                  <span>Set Customizable Workout Plan</span>
                </h2>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Choose your cycle (e.g. Mon &amp; Fri or Mon &amp; Thu), customize exercises per day/repeat, lock your fixed rest day, and shift anytime you&apos;re absent.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanBuilder(false)}
                className="p-2 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Mode Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F3F5] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                <button
                  type="button"
                  onClick={() => setBuilderMode('rotating')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                    builderMode === 'rotating'
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'text-[#5C6470] dark:text-[#9CA3AF]'
                  }`}
                >
                  Rotating Split Cycle (Auto-Shifts Around Rest)
                </button>
                <button
                  type="button"
                  onClick={() => setBuilderMode('fixed_weekly')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                    builderMode === 'fixed_weekly'
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'text-[#5C6470] dark:text-[#9CA3AF]'
                  }`}
                >
                  Fixed Weekdays Schedule
                </button>
              </div>

              {/* Start / Duration / Fixed Rest Days */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                        Plan Start Date
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setBuilderStartDate(todayDate);
                          if (builderEndDate < todayDate) setBuilderEndDate(addIsoDays(todayDate, 89));
                        }}
                        className="text-[11px] font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                      >
                        Use Today
                      </button>
                    </div>
                    <input
                      type="date"
                      value={builderStartDate < todayDate ? todayDate : builderStartDate}
                      min={todayDate}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const d = !raw || raw < todayDate ? todayDate : raw;
                        setBuilderStartDate(d);
                        if (builderEndDate < d) setBuilderEndDate(addIsoDays(d, 89));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                      Repeat Through
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {[
                        { label: '4 Wks', days: 27 },
                        { label: '8 Wks', days: 55 },
                        { label: '3 Mos', days: 89 },
                        { label: '6 Mos', days: 180 },
                        { label: '1 Yr', days: 365 },
                      ].map((preset) => {
                        const targetEnd = addIsoDays(builderStartDate, preset.days);
                        const active = builderEndDate === targetEnd;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setBuilderEndDate(targetEnd)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-lime-400 text-[#0F1114]'
                                : 'bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-[#5C6470] dark:text-[#D1D5DB]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="date"
                      value={builderEndDate}
                      min={builderStartDate}
                      max={addIsoDays(builderStartDate, 366)}
                      onChange={(e) => setBuilderEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                      Fixed Rest Day(s) (Never Shifts)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_OPTIONS.map((w) => {
                        const isRest = builderFixedRest.includes(w.value);
                        return (
                          <button
                            key={w.value}
                            type="button"
                            onClick={() => toggleBuilderFixedRest(w.value)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              isRest
                                ? 'bg-lime-400 text-[#0F1114] border-lime-400'
                                : 'bg-white dark:bg-[#171A1F] text-[#5C6470] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#2A2F38]'
                            }`}
                          >
                            {w.short}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mt-1.5">
                      Fixed rest days stay anchored (e.g. Sunday). Rotations and absent shifts automatically skip over them.
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={builderReplaceExisting}
                      onChange={(e) => setBuilderReplaceExisting(e.target.checked)}
                      className="w-4 h-4 accent-lime-400"
                    />
                    <span>Replace existing upcoming planned/rest entries in range</span>
                  </label>
                </div>
              </div>

              {builderMode === 'rotating' ? (
                <>
                  {/* Cycle Length / Repeat Pairing Selector */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#111315] dark:text-white">
                          How many workout days before Day 1 repeats?
                        </div>
                        <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                          Pick e.g. <strong>Mon &amp; Fri</strong> (4-day cycle) or{' '}
                          <strong>Mon &amp; Thu</strong> (3-day cycle) — remaining days pair automatically!
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCycleLength(builderSlots.length - 1)}
                          disabled={builderSlots.length <= 1}
                          className="px-2.5 py-1 rounded-lg bg-[#F1F3F5] dark:bg-[#222730] text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono font-bold px-2">
                          {builderSlots.length} Days
                        </span>
                        <button
                          type="button"
                          onClick={() => setCycleLength(builderSlots.length + 1)}
                          disabled={builderSlots.length >= 7}
                          className="px-2.5 py-1 rounded-lg bg-[#F1F3F5] dark:bg-[#222730] text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {cycleOptions.map((opt) => {
                        const active = builderSlots.length === opt.len;
                        return (
                          <button
                            key={opt.len}
                            type="button"
                            onClick={() => setCycleLength(opt.len)}
                            className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                              active
                                ? 'bg-lime-400 text-[#0F1114] border-lime-400'
                                : 'bg-[#F8F9FA] dark:bg-[#111317] text-[#111315] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-400/50'
                            }`}
                          >
                            {opt.len} Days ({opt.pairHint})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-Slot Configuration */}
                  <div className="space-y-3">
                    {builderSlots.map((slot, index) => {
                      const occ = slotOccurrences[index];
                      const pairBadge =
                        occ?.firstShort && occ?.secondShort
                          ? `${occ.firstShort} (${occ.firstDate.slice(5)}) & ${occ.secondShort} (${occ.secondDate.slice(5)})`
                          : `Day ${index + 1}`;
                      return (
                        <div
                          key={index}
                          className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-lime-400/20 text-lime-800 dark:text-lime-300 text-xs font-bold">
                                Day {index + 1}
                              </span>
                              <span className="text-xs font-semibold text-[#5C6470] dark:text-[#D1D5DB]">
                                {pairBadge}
                              </span>
                            </div>

                            <select
                              aria-label={`Load template for Day ${index + 1}`}
                              value={slot.workoutDayId || ''}
                              onChange={(e) => {
                                const dayId = e.target.value;
                                const found = allDays.find((d) => d.id === dayId);
                                if (found) {
                                  updateSlot(index, {
                                    workoutDayId: found.id,
                                    title: found.name,
                                    category: found.category || 'Strength',
                                    exerciseIds: found.exercises.map((ex) => ex.exercise_id),
                                  });
                                } else {
                                  updateSlot(index, { workoutDayId: null });
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                            >
                              <option value="">Load from Template (optional)...</option>
                              {allDays.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name} ({d.exercises.length} ex)
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                                Muscle Group / Workout Name
                              </label>
                              <input
                                type="text"
                                value={slot.title}
                                onChange={(e) => updateSlot(index, { title: e.target.value })}
                                placeholder="e.g. Chest & Triceps"
                                required
                                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                                Category
                              </label>
                              <input
                                type="text"
                                value={slot.category}
                                onChange={(e) => updateSlot(index, { category: e.target.value })}
                                placeholder="Chest, Back, Legs..."
                                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                              />
                            </div>
                          </div>

                          {/* Quick Focus Chips */}
                          <div className="flex flex-wrap gap-1">
                            {FOCUS_PRESETS.map((p) => (
                              <button
                                key={p.title}
                                type="button"
                                onClick={() => {
                                  const suggested =
                                    slot.exerciseIds.length === 0
                                      ? suggestExercisesForFocus(p.title, p.category, allDays, exercises).exerciseIds
                                      : slot.exerciseIds;
                                  updateSlot(index, {
                                    title: p.title,
                                    category: p.category,
                                    exerciseIds: suggested,
                                  });
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                                  slot.title.toLowerCase() === p.title.toLowerCase()
                                    ? 'bg-lime-400 text-[#0F1114]'
                                    : 'bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#242932] text-[#5C6470] dark:text-[#9CA3AF]'
                                }`}
                              >
                                {p.title}
                              </button>
                            ))}
                          </div>

                          {/* Session A Exercises */}
                          <div className="p-3 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#242932]">
                            <ExercisePickerSection
                              label={`Session A Exercises (${occ?.firstShort || `Day ${index + 1}`})`}
                              helperText="Set the customizable exercises for the 1st occurrence."
                              selectedIds={slot.exerciseIds}
                              onChange={(ids) => updateSlot(index, { exerciseIds: ids })}
                              exercises={exercises}
                              onExerciseCreated={() => onRefresh()}
                              onNotify={onNotify}
                            />
                          </div>

                          {/* Optional Session B Different Exercises */}
                          <div className="p-3 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#242932] space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={slot.alternateEnabled}
                                  onChange={(e) =>
                                    updateSlot(index, {
                                      alternateEnabled: e.target.checked,
                                      alternateExerciseIds:
                                        e.target.checked && slot.alternateExerciseIds.length === 0
                                          ? [...slot.exerciseIds]
                                          : slot.alternateExerciseIds,
                                    })
                                  }
                                  className="w-4 h-4 accent-lime-400"
                                />
                                <span>
                                  Use different customizable exercises on repeat day (
                                  {occ?.secondShort || 'Session B'})
                                </span>
                              </label>

                              {slot.alternateEnabled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSlot(index, {
                                      alternateExerciseIds: [...slot.exerciseIds],
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" /> Copy Session A
                                </button>
                              )}
                            </div>

                            {slot.alternateEnabled && (
                              <div className="space-y-2.5 pt-1">
                                <input
                                  type="text"
                                  value={slot.alternateTitle}
                                  onChange={(e) =>
                                    updateSlot(index, { alternateTitle: e.target.value })
                                  }
                                  placeholder={`Repeat day title (leave blank for "${slot.title}")`}
                                  className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                                />
                                <ExercisePickerSection
                                  label={`Session B Exercises (${occ?.secondShort || 'Repeat Day'})`}
                                  helperText="Different exercises used on the repeat day (alternates A / B)."
                                  selectedIds={slot.alternateExerciseIds}
                                  onChange={(ids) =>
                                    updateSlot(index, { alternateExerciseIds: ids })
                                  }
                                  exercises={exercises}
                                  onExerciseCreated={() => onRefresh()}
                                  onNotify={onNotify}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Live 14-Day Preview */}
                  {builderPreviewEntries.length > 0 && (
                    <div className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] space-y-2.5">
                      <div className="text-xs font-bold text-[#111315] dark:text-white">
                        Live 14-Day Preview (from {builderStartDate})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                        {builderPreviewEntries.map((entry) => (
                          <div
                            key={entry.scheduled_date}
                            className={`p-2 rounded-xl border text-[11px] ${
                              entry.status === 'rest'
                                ? 'bg-[#E9ECEF]/60 dark:bg-[#171A1F] border-[#E2E5E9] dark:border-[#242932] text-[#5C6470] dark:text-[#9CA3AF]'
                                : 'bg-white dark:bg-[#171A1F] border-[#E2E5E9] dark:border-[#2A2F38]'
                            }`}
                          >
                            <div className="font-semibold text-[10px] text-[#5C6470] dark:text-[#9CA3AF]">
                              {formatShortDate(entry.scheduled_date)}
                            </div>
                            <div className="font-bold text-[#111315] dark:text-white truncate mt-0.5">
                              {entry.status === 'rest' ? 'Rest Day' : entry.title}
                            </div>
                            {entry.status !== 'rest' && (
                              <div className="text-[10px] text-lime-700 dark:text-lime-400">
                                {entry.isAlternate ? 'Session B' : 'Session A'} ·{' '}
                                {entry.exercise_ids.length} ex
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* Fixed Weekdays Mode */
                <div className="space-y-3">
                  {weeklyEntries.map((entry, index) => {
                    const weekdaysUsedElsewhere = new Set(
                      weeklyEntries.flatMap((otherEntry, otherIndex) =>
                        otherIndex === index ? [] : otherEntry.weekdays
                      )
                    );
                    return (
                      <div
                        key={index}
                        className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Weekly pattern ${index + 1}`}
                            value={entry.status === 'rest' ? 'rest' : entry.workoutDayId || 'custom'}
                            onChange={(e) => {
                              const value = e.target.value;
                              const selectedDay = allDays.find((item) => item.id === value);
                              setWeeklyEntries((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex !== index
                                    ? item
                                    : value === 'rest'
                                      ? {
                                          ...item,
                                          status: 'rest',
                                          workoutDayId: '',
                                          title: 'Rest & Recovery',
                                          category: 'Rest',
                                          exerciseIds: [],
                                        }
                                      : {
                                          ...item,
                                          status: 'planned',
                                          workoutDayId: selectedDay?.id || '',
                                          title:
                                            selectedDay?.name ||
                                            (item.status === 'rest' ? 'Custom Workout' : item.title),
                                          category: selectedDay?.category || 'Strength',
                                          exerciseIds: selectedDay
                                            ? selectedDay.exercises.map((ex) => ex.exercise_id)
                                            : item.exerciseIds,
                                        }
                                )
                              );
                            }}
                            className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                          >
                            <option value="rest">Rest day</option>
                            <option value="custom">Custom workout</option>
                            {allDays.map((workoutDay) => (
                              <option key={workoutDay.id} value={workoutDay.id}>
                                Template: {workoutDay.name}
                              </option>
                            ))}
                          </select>
                          {weeklyEntries.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setWeeklyEntries((current) =>
                                  current.filter((_, itemIndex) => itemIndex !== index)
                                )
                              }
                              className="p-2 text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {entry.status === 'planned' && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={entry.title}
                              onChange={(e) =>
                                setWeeklyEntries((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, title: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Workout name (e.g. Chest & Triceps)"
                              required
                              className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                            />
                            <input
                              type="text"
                              value={entry.category}
                              onChange={(e) =>
                                setWeeklyEntries((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, category: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Category"
                              className="px-3 py-2 rounded-xl bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          {WEEKDAY_OPTIONS.map((weekday) => {
                            const checked = entry.weekdays.includes(weekday.value);
                            const usedElsewhere = weekdaysUsedElsewhere.has(weekday.value);
                            return (
                              <label
                                key={weekday.value}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                                  usedElsewhere
                                    ? 'opacity-40 cursor-not-allowed border-[#E2E5E9] dark:border-[#2A2F38]'
                                    : checked
                                      ? 'bg-lime-400/20 border-lime-500 font-semibold cursor-pointer'
                                      : 'bg-white dark:bg-[#171A1F] cursor-pointer border-[#E2E5E9] dark:border-[#2A2F38]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={usedElsewhere}
                                  onChange={() =>
                                    setWeeklyEntries((current) =>
                                      current.map((item, itemIndex) =>
                                        itemIndex !== index
                                          ? item
                                          : {
                                              ...item,
                                              weekdays: checked
                                                ? item.weekdays.filter((d) => d !== weekday.value)
                                                : [...item.weekdays, weekday.value],
                                            }
                                      )
                                    )
                                  }
                                  className="accent-lime-400"
                                />
                                {weekday.short}
                              </label>
                            );
                          })}
                        </div>

                        {entry.status === 'planned' && (
                          <div className="p-3 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#242932]">
                            <ExercisePickerSection
                              label="Exercises for these weekdays"
                              selectedIds={entry.exerciseIds}
                              onChange={(ids) =>
                                setWeeklyEntries((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, exerciseIds: ids } : item
                                  )
                                )
                              }
                              exercises={exercises}
                              onExerciseCreated={() => onRefresh()}
                              onNotify={onNotify}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {weeklyEntries.length < 7 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWeeklyEntries((current) => [
                          ...current,
                          {
                            status: 'planned',
                            workoutDayId: '',
                            title: 'Planned Workout',
                            category: 'Strength',
                            exerciseIds: [],
                            weekdays: [],
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add another weekday pattern
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-4 border-t border-[#E2E5E9] dark:border-[#242932] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPlanBuilder(false)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-bold min-h-[44px] cursor-pointer"
              >
                {busyAction ? 'Applying Plan...' : 'Apply Plan to Calendar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Single Day Plan / Exercise Customization */}
      {modalDate && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveSinglePlan}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold">
                  {editingSchedule ? 'Customize Planned Day' : 'Schedule Day'}
                </h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Changes here apply to this day only.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalDate(null)}
                className="p-2 text-[#9CA3AF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Scheduled Date
              </label>
              <input
                type="date"
                value={planMoveDate < todayDate ? todayDate : planMoveDate}
                min={todayDate}
                onChange={(e) => {
                  const d = e.target.value;
                  setPlanMoveDate(!d || d < todayDate ? todayDate : d);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                required
              />
            </div>

            {/* Quick Absent Shift / Undo Banner inside Edit Modal */}
            {editingSchedule && editingSchedule.status === 'planned' && (
              <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between gap-3">
                <div className="text-xs text-[#111315] dark:text-[#F4F5F6]">
                  Absent on this day? Shift this workout &amp; all following days +1 day.
                </div>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleMarkAbsentAndShift(editingSchedule.scheduled_date, editingSchedule.id)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-[#0F1114] text-xs font-bold shrink-0 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Absent &amp; Shift</span>
                </button>
              </div>
            )}

            {editingSchedule && editingSchedule.status === 'missed' && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3">
                <div className="text-xs text-red-600 dark:text-red-400 font-medium">
                  Marked Absent &amp; Shifted forward.
                </div>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleUndoAbsent(editingSchedule.scheduled_date, editingSchedule.id)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs font-bold shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo Absent</span>
                </button>
              </div>
            )}

            {editingSchedule && editingSchedule.status === 'completed' ? (
              <div className="p-3 rounded-xl bg-lime-500/10 border border-lime-500/30 flex items-center gap-2.5 text-xs text-lime-700 dark:text-lime-300 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Completed workout day — status stays completed so historical records remain intact.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlanStatus('planned')}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer ${
                    planStatus === 'planned'
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'bg-[#F1F3F5] dark:bg-[#222730]'
                  }`}
                >
                  Workout Day
                </button>
                <button
                  type="button"
                  onClick={() => setPlanStatus('rest')}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer ${
                    planStatus === 'rest'
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'bg-[#F1F3F5] dark:bg-[#222730]'
                  }`}
                >
                  Rest Day
                </button>
              </div>
            )}

            {planStatus !== 'rest' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Load from Template (optional)
                  </label>
                  <select
                    value={planDayId}
                    onChange={(e) => handleLoadTemplateForSingleDay(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                  >
                    <option value="">Custom Workout (Set exercises below)</option>
                    {allDays.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                      Title / Muscle Focus
                    </label>
                    <input
                      type="text"
                      value={planTitle}
                      onChange={(e) => setPlanTitle(e.target.value)}
                      placeholder="e.g. Chest & Triceps"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      value={planCategory}
                      onChange={(e) => setPlanCategory(e.target.value)}
                      placeholder="Chest"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {FOCUS_PRESETS.map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => {
                        setPlanTitle(p.title);
                        setPlanCategory(p.category);
                        if (planExerciseIds.length === 0) {
                          setPlanExerciseIds(
                            suggestExercisesForFocus(p.title, p.category, allDays, exercises).exerciseIds
                          );
                        }
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                        planTitle.toLowerCase() === p.title.toLowerCase()
                          ? 'bg-lime-400 text-[#0F1114]'
                          : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#5C6470] dark:text-[#9CA3AF]'
                      }`}
                    >
                      {p.title}
                    </button>
                  ))}
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-3">
                  <ExercisePickerSection
                    label="Exercises for This Day"
                    helperText="Selected exercises automatically load when you click Start Workout."
                    selectedIds={planExerciseIds}
                    onChange={setPlanExerciseIds}
                    exercises={exercises}
                    onExerciseCreated={() => onRefresh()}
                    onNotify={onNotify}
                    defaultOpen={true}
                  />
                  {editingSchedule && (
                    <label className="flex items-center gap-2 pt-2 border-t border-[#E2E5E9] dark:border-[#242932] text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyToUpcoming}
                        onChange={(e) => setApplyToUpcoming(e.target.checked)}
                        className="w-4 h-4 accent-lime-400"
                      />
                      <span>
                        Also apply these exercises to all upcoming &ldquo;{planTitle || editingSchedule.title}&rdquo; days in Planner
                      </span>
                    </label>
                  )}
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Notes
              </label>
              <input
                type="text"
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Optional focus or time..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {editingSchedule ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleDeleteSchedule(editingSchedule.id)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 min-h-[40px] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalDate(null)}
                  className="px-4 py-2.5 rounded-xl text-sm text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
                >
                  {busyAction
                    ? 'Saving...'
                    : planStatus === 'rest'
                      ? 'Save Rest Day'
                      : `Save Day (${planExerciseIds.length} ex)`}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
