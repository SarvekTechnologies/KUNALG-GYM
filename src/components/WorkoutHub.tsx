'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Copy,
  Edit3,
  GripVertical,
  ImagePlus,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { getBestWorkingSet, isValidPerformanceSet } from '../lib/performance';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import type { Exercise, WorkoutDay, WorkoutSplit } from '../types';
import { DailyRoutinesSection } from './DailyRoutinesSection';

interface WorkoutHubProps {
  splits: WorkoutSplit[];
  standaloneDays: WorkoutDay[];
  allDays: WorkoutDay[];
  exercises: Exercise[];
  todayDate: string;
  onRefresh: () => Promise<void>;
  onStartWorkout: (workoutDayId?: string, customName?: string, exerciseIds?: string[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core', 'Full Body', 'Cardio'];
const CATEGORIES = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Other'];
const PRESET_IMAGES = [
  { label: 'Barbell Bench', url: '/images/workout_strength_bench_1796577769543.jpg' },
  { label: 'Dumbbell Rack', url: '/images/workout_dumbbell_rack_1796577769649.jpg' },
  { label: 'Pull & Cable', url: '/images/workout_pull_back_1796577770506.jpg' },
  { label: 'Squat & Legs', url: '/images/workout_legs_squat_1796577769993.jpg' },
];

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const WorkoutHub: React.FC<WorkoutHubProps> = ({
  splits,
  standaloneDays,
  allDays,
  exercises,
  todayDate,
  onRefresh,
  onStartWorkout,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'splits' | 'routines' | 'library'>('splits');
  const [selectedSplitId, setSelectedSplitId] = useState<string>(
    splits.find((s) => s.is_active)?.id || splits[0]?.id || 'standalone'
  );
  const [submitting, setSubmitting] = useState(false);
  const busyRef = useRef(false);

  // Split & Day modals
  const [showNewSplit, setShowNewSplit] = useState(false);
  const [splitName, setSplitName] = useState('');
  const [splitDesc, setSplitDesc] = useState('');

  const [showNewDay, setShowNewDay] = useState(false);
  const [dayName, setDayName] = useState('');
  const [dayCategory, setDayCategory] = useState('Strength');

  const [editingDay, setEditingDay] = useState<WorkoutDay | null>(null);
  const [editDayName, setEditDayName] = useState('');
  const [editDayCat, setEditDayCat] = useState('');

  // Smart Add Exercise + Repeat Modal
  const [addTargetDay, setAddTargetDay] = useState<WorkoutDay | null>(null);
  const [exSearch, setExSearch] = useState('');
  const debouncedExSearch = useDebouncedValue(exSearch, 200);
  const [chosenExercise, setChosenExercise] = useState<Exercise | null>(null);
  const [wantRepeat, setWantRepeat] = useState<'ask' | 'yes' | 'no'>('ask');
  const [repeatDayIds, setRepeatDayIds] = useState<string[]>([]);
  const [scheduleDates, setScheduleDates] = useState<string[]>([]);
  const [newScheduleDate, setNewScheduleDate] = useState('');
  const [targetSets, setTargetSets] = useState(3);

  // Drag state for exercise reordering inside a day
  const [dragInfo, setDragInfo] = useState<{ dayId: string; index: number } | null>(null);

  // Central Exercise Library Create/Edit Modal
  const [libSearch, setLibSearch] = useState('');
  const debouncedLibSearch = useDebouncedValue(libSearch, 200);
  const [libMuscleFilter, setLibMuscleFilter] = useState('All');
  const [showExModal, setShowExModal] = useState(false);
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [exFormName, setExFormName] = useState('');
  const [exFormCat, setExFormCat] = useState('Barbell');
  const [exFormMuscle, setExFormMuscle] = useState('Chest');
  const [exFormImg, setExFormImg] = useState(PRESET_IMAGES[0].url);
  const [exFormNotes, setExFormNotes] = useState('');

  useEffect(() => {
    if (
      selectedSplitId !== 'standalone' &&
      splits.length > 0 &&
      !splits.some((s) => s.id === selectedSplitId)
    ) {
      setSelectedSplitId(splits.find((s) => s.is_active)?.id || splits[0].id);
    }
  }, [splits, selectedSplitId]);

  const currentSplit = splits.find((s) => s.id === selectedSplitId) || splits[0] || null;
  const displayedDays = selectedSplitId === 'standalone' ? standaloneDays : currentSplit?.days || [];

  const handleCreateSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitName.trim() || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      const created = await api.post<WorkoutSplit>('/splits', {
        name: splitName.trim(),
        description: splitDesc.trim(),
        is_active: true,
      });
      setSplitName('');
      setSplitDesc('');
      setShowNewSplit(false);
      await onRefresh();
      setSelectedSplitId(created.id);
      onNotify(`Created split "${created.name}"`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to create split', 'error');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSetActiveSplit = async (splitId: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.patch(`/splits/${splitId}`, { is_active: true });
      await onRefresh();
      onNotify('Active workout split updated');
    } catch (err: any) {
      onNotify(err.message || 'Failed to update active split', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleDuplicateSplit = async (split: WorkoutSplit) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const res = await api.post<{ id: string }>(`/splits/${split.id}/duplicate`);
      await onRefresh();
      setSelectedSplitId(res.id);
      onNotify(`Duplicated "${split.name}"`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to duplicate split', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleDeleteSplit = async (split: WorkoutSplit) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.delete(`/splits/${split.id}`);
      await onRefresh();
      setSelectedSplitId(splits.find((s) => s.id !== split.id)?.id || 'standalone');
      onNotify(`Deleted template "${split.name}". Workout history preserved.`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete split', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleCreateDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dayName.trim() || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      await api.post('/days', {
        split_id: selectedSplitId === 'standalone' ? null : currentSplit?.id || null,
        name: dayName.trim(),
        category: dayCategory.trim() || 'Strength',
      });
      setDayName('');
      setShowNewDay(false);
      await onRefresh();
      onNotify('Workout day created');
    } catch (err: any) {
      onNotify(err.message || 'Failed to create workout day', 'error');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSaveEditDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDay || !editDayName.trim() || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      await api.patch(`/days/${editingDay.id}`, {
        name: editDayName.trim(),
        category: editDayCat.trim() || 'Strength',
      });
      setEditingDay(null);
      await onRefresh();
      onNotify('Workout day updated');
    } catch (err: any) {
      onNotify(err.message || 'Failed to update workout day', 'error');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDuplicateDay = async (day: WorkoutDay) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.post(`/days/${day.id}/duplicate`);
      await onRefresh();
      onNotify(`Duplicated "${day.name}"`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to duplicate day', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleDeleteDay = async (day: WorkoutDay) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.delete(`/days/${day.id}`);
      await onRefresh();
      onNotify(`Removed "${day.name}". Historical workout records remain intact.`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete day', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleRemoveExerciseFromDay = async (dayId: string, linkId: string, exName: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.delete(`/days/${dayId}/exercises/${linkId}`);
      await onRefresh();
      onNotify(`Removed ${exName} from this day. Exercise history preserved.`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to remove exercise', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleReorderExercises = async (day: WorkoutDay, fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= day.exercises.length || fromIdx === toIdx || busyRef.current) return;
    busyRef.current = true;
    const copy = [...day.exercises];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    try {
      await api.put(`/days/${day.id}/exercises/reorder`, {
        orderedLinkIds: copy.map((c) => c.id),
      });
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to reorder exercises', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const openAddExerciseModal = (day: WorkoutDay) => {
    setAddTargetDay(day);
    setExSearch('');
    setChosenExercise(null);
    setWantRepeat('ask');
    setRepeatDayIds([]);
    setScheduleDates([]);
    setNewScheduleDate('');
    setTargetSets(3);
  };

  const handleConfirmAddExercise = async (includeRepeats: boolean) => {
    if (!addTargetDay || !chosenExercise || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      const res = await api.post<{ addedToDays: number }>(`/days/${addTargetDay.id}/exercises`, {
        exercise_id: chosenExercise.id,
        target_sets: targetSets,
        repeat_day_ids: includeRepeats ? repeatDayIds : [],
        schedule_dates: scheduleDates,
      });
      setAddTargetDay(null);
      await onRefresh();
      onNotify(
        `Added ${chosenExercise.name} to ${res.addedToDays} workout day${res.addedToDays > 1 ? 's' : ''}`
      );
    } catch (err: any) {
      onNotify(err.message || 'Failed to add exercise', 'error');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const openCreateExerciseModal = (ex?: Exercise) => {
    if (ex) {
      setEditingEx(ex);
      setExFormName(ex.name);
      setExFormCat(ex.category);
      setExFormMuscle(ex.muscle_group);
      setExFormImg(ex.image_url || PRESET_IMAGES[0].url);
      setExFormNotes(ex.notes || '');
    } else {
      setEditingEx(null);
      setExFormName('');
      setExFormCat('Barbell');
      setExFormMuscle('Chest');
      setExFormImg(PRESET_IMAGES[0].url);
      setExFormNotes('');
    }
    setShowExModal(true);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exFormName.trim() || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      if (editingEx) {
        await api.patch(`/exercises/${editingEx.id}`, {
          name: exFormName.trim(),
          category: exFormCat,
          muscle_group: exFormMuscle,
          image_url: exFormImg,
          notes: exFormNotes.trim(),
        });
        onNotify(`Renamed/updated "${exFormName.trim()}". History linked by permanent ID.`);
      } else {
        const created = await api.post<Exercise>('/exercises', {
          name: exFormName.trim(),
          category: exFormCat,
          muscle_group: exFormMuscle,
          image_url: exFormImg,
          notes: exFormNotes.trim(),
        });
        if (addTargetDay) setChosenExercise(created);
        onNotify(`Added "${exFormName.trim()}" to Central Exercise Library`);
      }
      setShowExModal(false);
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save exercise', 'error');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setExFormImg(dataUrl);
    } catch {
      onNotify('Could not read image file', 'error');
    }
  };

  const filteredLibrary = useMemo(() => {
    const q = debouncedLibSearch.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchesMuscle = libMuscleFilter === 'All' || ex.muscle_group === libMuscleFilter;
      const matchesSearch =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle_group.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q);
      return matchesMuscle && matchesSearch;
    });
  }, [exercises, libMuscleFilter, debouncedLibSearch]);

  const filteredModalExercises = useMemo(() => {
    const q = debouncedExSearch.trim().toLowerCase();
    if (!q) return exercises;
    return exercises.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.muscle_group.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q)
    );
  }, [exercises, debouncedExSearch]);

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
            Workouts &amp; Exercise Library
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Customize splits, reorder exercises, and manage permanent exercise identities.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full md:w-auto">
          <div className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 bg-[#E9ECEF] dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl w-full sm:w-auto">
            <button
              onClick={() => setSubTab('splits')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'splits'
                  ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                  : 'text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Splits &amp; Days</span>
            </button>
            <button
              onClick={() => setSubTab('routines')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'routines'
                  ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                  : 'text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Daily Routines ({standaloneDays.length}/10)</span>
            </button>
            <button
              onClick={() => setSubTab('library')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'library'
                  ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                  : 'text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Library ({exercises.length})</span>
            </button>
          </div>

          <button
            onClick={() => onStartWorkout(undefined, 'Custom Workout')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-xs px-4 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Quick Blank Session</span>
          </button>
        </div>
      </div>

      {subTab === 'routines' ? (
        <DailyRoutinesSection
          routines={standaloneDays}
          exercises={exercises}
          todayDate={todayDate}
          onRefresh={onRefresh}
          onStartWorkout={onStartWorkout}
          onNotify={onNotify}
        />
      ) : subTab === 'splits' ? (
        <div className="space-y-5">
          {/* Split Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              {splits.map((sp) => (
                <button
                  key={sp.id}
                  onClick={() => setSelectedSplitId(sp.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap cursor-pointer border ${
                    selectedSplitId === sp.id
                      ? 'bg-lime-400 text-[#0F1114] border-lime-400'
                      : 'bg-[#F8F9FA] dark:bg-[#111317] text-[#111315] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-400/50'
                  }`}
                >
                  {sp.name}
                  {sp.is_active ? ' · Active' : ''}
                </button>
              ))}
              <button
                onClick={() => setSelectedSplitId('standalone')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap cursor-pointer border ${
                  selectedSplitId === 'standalone'
                    ? 'bg-lime-400 text-[#0F1114] border-lime-400'
                    : 'bg-[#F8F9FA] dark:bg-[#111317] text-[#111315] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#2A2F38]'
                }`}
              >
                Custom Days ({standaloneDays.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowNewSplit(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F5] dark:bg-[#222730] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#2C323E] min-h-[40px] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Split</span>
              </button>
              <button
                onClick={() => setShowNewDay(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-lime-400 hover:bg-lime-300 text-[#0F1114] min-h-[40px] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Workout Day</span>
              </button>
            </div>
          </div>

          {/* Active Split Controls */}
          {selectedSplitId !== 'standalone' && currentSplit && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                  {currentSplit.name}
                </h2>
                {currentSplit.description && (
                  <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                    {currentSplit.description}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!currentSplit.is_active && (
                  <button
                    onClick={() => handleSetActiveSplit(currentSplit.id)}
                    className="px-3 py-2 rounded-lg text-xs font-semibold bg-lime-400/15 text-lime-700 dark:text-lime-400 border border-lime-500/30 hover:bg-lime-400/25 min-h-[40px] whitespace-nowrap cursor-pointer"
                  >
                    Set as Active Split
                  </button>
                )}
                <button
                  onClick={() => handleDuplicateSplit(currentSplit)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-[#111315] dark:text-[#D1D5DB] hover:border-[#9CA3AF] min-h-[40px] whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicate Split</span>
                </button>
                <button
                  onClick={() => handleDeleteSplit(currentSplit)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-red-600 dark:text-red-400 hover:border-red-500/40 min-h-[40px] whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Split</span>
                </button>
              </div>
            </div>
          )}

          {/* Workout Days Grid */}
          {displayedDays.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {displayedDays.map((day) => (
                <section
                  key={day.id}
                  className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl flex flex-col justify-between overflow-hidden"
                >
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="min-w-0">
                        <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                          {day.category} · {day.exercises.length} exercises
                        </div>
                        <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white truncate mt-0.5">
                          {day.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingDay(day);
                            setEditDayName(day.name);
                            setEditDayCat(day.category);
                          }}
                          title="Edit day name"
                          className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white hover:bg-[#F1F3F5] dark:hover:bg-[#222730] min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDuplicateDay(day)}
                          title="Duplicate workout day"
                          className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white hover:bg-[#F1F3F5] dark:hover:bg-[#222730] min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteDay(day)}
                          title="Delete workout day"
                          className="p-2 rounded-lg text-[#5C6470] dark:text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                      {day.exercises.map((link, idx) => {
                        const linkedExercise = exercises.find((exercise) => exercise.id === link.exercise_id);
                        const previousSets = link.latestSession?.sets.filter(isValidPerformanceSet) || [];
                        const previousPerformance = previousSets
                          .map((set) => `${set.weight ?? 0} kg × ${set.reps ?? 0}`)
                          .join(' · ');
                        return (
                          <div
                            key={link.id}
                            draggable
                            onDragStart={() => setDragInfo({ dayId: day.id, index: idx })}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (dragInfo && dragInfo.dayId === day.id) {
                                handleReorderExercises(day, dragInfo.index, idx);
                              }
                              setDragInfo(null);
                            }}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 group"
                          >
                            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                              <GripVertical className="w-4 h-4 text-[#9CA3AF] cursor-grab shrink-0 hidden sm:block" />
                              <img
                                src={link.image_url || PRESET_IMAGES[0].url}
                                alt={link.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg object-cover shrink-0 bg-[#262B34]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-[#111315] dark:text-[#F4F5F6] break-words sm:truncate">
                                  {link.name}
                                </div>
                                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                                  {link.muscle_group} · {link.category} · {link.target_sets} sets
                                </div>
                                {link.latestSession ? (
                                  <div
                                    className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] break-words sm:truncate"
                                    title={`${link.latestSession.sessionDate} · ${previousPerformance || 'No logged sets'}`}
                                  >
                                    Last {link.latestSession.sessionDate}:{' '}
                                    {previousPerformance || 'No logged sets'}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-[#9CA3AF]">No Previous Session</div>
                                )}
                                {link.exercise_notes && (
                                  <div className="text-[11px] text-lime-700 dark:text-lime-400 break-words sm:truncate">
                                    Cue: {link.exercise_notes}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1 shrink-0 pt-1 sm:pt-0">
                              {linkedExercise && (
                                <button
                                  onClick={() => openCreateExerciseModal(linkedExercise)}
                                  title="Edit exercise name and category"
                                  aria-label={`Edit ${link.name}`}
                                  className="p-2 rounded-lg text-[#9CA3AF] hover:text-lime-500 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleReorderExercises(day, idx, idx - 1)}
                                disabled={idx === 0}
                                aria-label="Move exercise up"
                                className="p-2 rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleReorderExercises(day, idx, idx + 1)}
                                disabled={idx === day.exercises.length - 1}
                                aria-label="Move exercise down"
                                className="p-2 rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleRemoveExerciseFromDay(day.id, link.id, link.name)}
                                aria-label={`Remove ${link.name} from ${day.name}`}
                                className="p-2 rounded-lg text-[#9CA3AF] hover:text-red-500 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {day.exercises.length === 0 && (
                        <p className="py-5 text-center text-sm text-[#5C6470] dark:text-[#9CA3AF]">
                          No exercises assigned yet.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-[#F8F9FA] dark:bg-[#13161B] border-t border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between gap-3">
                    <button
                      onClick={() => openAddExerciseModal(day)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111315] dark:text-[#F4F5F6] hover:text-lime-600 dark:hover:text-lime-400 min-h-[40px] px-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Exercise</span>
                    </button>

                    <button
                      onClick={() => onStartWorkout(day.id)}
                      className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-xs px-4 py-2.5 rounded-xl transition-colors min-h-[40px] whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Start Workout</span>
                    </button>
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-10 text-center">
              <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF] mb-4">
                No workout days in this section yet.
              </p>
              <button
                onClick={() => setShowNewDay(true)}
                className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm px-5 py-2.5 rounded-xl min-h-[44px] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Workout Day</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* CENTRAL EXERCISE LIBRARY */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-3.5 sm:p-4">
            <div className="flex flex-1 items-center gap-2.5 bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl px-3.5 min-h-[44px]">
              <Search className="w-4 h-4 text-[#9CA3AF] shrink-0" />
              <input
                type="text"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Search name, muscle, equipment..."
                className="w-full min-w-0 bg-transparent text-base sm:text-sm text-[#111315] dark:text-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
              <select
                value={libMuscleFilter}
                onChange={(e) => setLibMuscleFilter(e.target.value)}
                className="flex-1 sm:flex-none px-3 py-2 rounded-xl text-xs font-medium bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-[#111315] dark:text-white min-h-[44px]"
              >
                <option value="All">All Muscles</option>
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <button
                onClick={() => openCreateExerciseModal()}
                className="inline-flex items-center gap-1.5 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[44px] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Exercise</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLibrary.map((ex) => {
              const topSet = getBestWorkingSet(ex.latestSession?.sets);
              const hasPb = ex.personalRecord && ex.personalRecord.reps_at_max_weight > 0;
              return (
                <div
                  key={ex.id}
                  className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-36 w-full relative bg-[#111317] overflow-hidden">
                      <img
                        src={ex.image_url || PRESET_IMAGES[0].url}
                        alt={ex.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] text-lime-300 font-medium">
                            {ex.muscle_group} · {ex.category}
                          </div>
                          <h3 className="font-display text-xl font-bold text-white truncate">
                            {ex.name}
                          </h3>
                        </div>
                        <button
                          onClick={() => openCreateExerciseModal(ex)}
                          title="Edit / Rename exercise"
                          className="p-2 rounded-lg bg-black/50 hover:bg-black/80 text-white min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[#5C6470] dark:text-[#9CA3AF]">
                        <span>Latest Best Set</span>
                        <span className="font-mono tabular-nums font-medium text-[#111315] dark:text-[#F4F5F6] text-right">
                          {topSet
                            ? `${topSet.weight ?? 0} kg × ${topSet.reps ?? 0} (${ex.latestSession?.sessionDate})`
                            : 'No Previous Session'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[#5C6470] dark:text-[#9CA3AF]">
                        <span>Personal Best</span>
                        <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-right">
                          {hasPb
                            ? `${ex.personalRecord!.max_weight} kg × ${ex.personalRecord!.reps_at_max_weight} (1RM ${ex.personalRecord!.estimated_1rm} kg)`
                            : '—'}
                        </span>
                      </div>
                      <div className="text-[#5C6470] dark:text-[#9CA3AF] truncate">
                        Used in:{' '}
                        {ex.templateDays.length > 0
                          ? ex.templateDays.map((td) => td.name).join(', ')
                          : 'Unassigned'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: New Split */}
      {showNewSplit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSplit}
            className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                Create Custom Split
              </h3>
              <button type="button" onClick={() => setShowNewSplit(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Split Name
              </label>
              <input
                type="text"
                value={splitName}
                onChange={(e) => setSplitName(e.target.value)}
                placeholder="e.g. Arnold Split, Strength Hypertrophy"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Description (optional)
              </label>
              <input
                type="text"
                value={splitDesc}
                onChange={(e) => setSplitDesc(e.target.value)}
                placeholder="Notes on training frequency or focus"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewSplit(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                {submitting ? 'Creating...' : 'Create Split'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: New Workout Day */}
      {showNewDay && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDay}
            className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                Add Workout Day
              </h3>
              <button type="button" onClick={() => setShowNewDay(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Day Name
              </label>
              <input
                type="text"
                value={dayName}
                onChange={(e) => setDayName(e.target.value)}
                placeholder="e.g. Push Day 4, Heavy Upper"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={dayCategory}
                onChange={(e) => setDayCategory(e.target.value)}
                placeholder="Push, Pull, Legs, Upper, Strength..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewDay(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Save Day
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit Workout Day */}
      {editingDay && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditDay}
            className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                Edit Workout Day
              </h3>
              <button type="button" onClick={() => setEditingDay(null)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Day Name
              </label>
              <input
                type="text"
                value={editDayName}
                onChange={(e) => setEditDayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={editDayCat}
                onChange={(e) => setEditDayCat(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Update Day
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Smart Exercise Add + Repeat & Schedule */}
      {addTargetDay && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between">
              <div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Add to {addTargetDay.name}</div>
                <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                  {chosenExercise ? chosenExercise.name : 'Select Exercise'}
                </h3>
              </div>
              <button onClick={() => setAddTargetDay(null)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {!chosenExercise ? (
                <>
                  <div className="flex items-center gap-2.5 bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl px-3.5 min-h-[44px]">
                    <Search className="w-4 h-4 text-[#9CA3AF]" />
                    <input
                      type="text"
                      value={exSearch}
                      onChange={(e) => setExSearch(e.target.value)}
                      placeholder="Search central exercise library..."
                      className="w-full bg-transparent text-sm text-[#111315] dark:text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateExerciseModal()}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-xs font-semibold text-lime-700 dark:text-lime-400 hover:border-lime-400 min-h-[40px] cursor-pointer"
                  >
                    Create a custom exercise or machine
                  </button>
                  <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932] max-h-72 overflow-y-auto">
                    {filteredModalExercises.map((ex) => (
                        <button
                          key={ex.id}
                          onClick={() => setChosenExercise(ex)}
                          className="w-full py-3 px-2 flex items-center justify-between gap-3 hover:bg-[#F8F9FA] dark:hover:bg-[#1E222A] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={ex.image_url || PRESET_IMAGES[0].url}
                              alt={ex.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#111315] dark:text-white truncate">
                                {ex.name}
                              </div>
                              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                                {ex.muscle_group} · {ex.category}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-lime-700 dark:text-lime-400 shrink-0">
                            Select
                          </span>
                        </button>
                      ))}
                  </div>
                </>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932]">
                    <div>
                      <div className="text-sm font-semibold text-[#111315] dark:text-white">
                        {chosenExercise.name}
                      </div>
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                        Same permanent ID shared everywhere · History preserved
                      </div>
                    </div>
                    <button
                      onClick={() => setChosenExercise(null)}
                      className="text-xs text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                      Default Target Sets
                    </label>
                    <div className="flex items-center gap-2">
                      {[2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTargetSets(n)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] cursor-pointer ${
                            targetSets === n
                              ? 'bg-lime-400 text-[#0F1114]'
                              : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#111315] dark:text-white'
                          }`}
                        >
                          {n} sets
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Smart Exercise Repeat Question */}
                  <div className="p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-3">
                    <div className="text-sm font-semibold text-[#111315] dark:text-white">
                      Do you want to repeat this exercise on another day?
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setWantRepeat('yes')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] cursor-pointer ${
                          wantRepeat === 'yes'
                            ? 'bg-lime-400 text-[#0F1114]'
                            : 'bg-white dark:bg-[#1D2129] text-[#111315] dark:text-white border border-[#E2E5E9] dark:border-[#2E3440]'
                        }`}
                      >
                        YES — Choose Days
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWantRepeat('no');
                          setRepeatDayIds([]);
                        }}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] cursor-pointer ${
                          wantRepeat === 'no'
                            ? 'bg-lime-400 text-[#0F1114]'
                            : 'bg-white dark:bg-[#1D2129] text-[#111315] dark:text-white border border-[#E2E5E9] dark:border-[#2E3440]'
                        }`}
                      >
                        No, Only {addTargetDay.name}
                      </button>
                    </div>

                    {wantRepeat === 'yes' && (
                      <div className="pt-2 space-y-2 max-h-44 overflow-y-auto">
                        {allDays
                          .filter((d) => d.id !== addTargetDay.id)
                          .map((d) => {
                            const checked = repeatDayIds.includes(d.id);
                            return (
                              <label
                                key={d.id}
                                className="flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#262B34] cursor-pointer"
                              >
                                <span className="text-xs font-medium text-[#111315] dark:text-white">
                                  {d.name} <span className="text-[#9CA3AF]">({d.category})</span>
                                </span>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setRepeatDayIds((prev) =>
                                      checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                                    )
                                  }
                                  className="w-4 h-4 accent-lime-400"
                                />
                              </label>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  {/* Optional Future Date Scheduling */}
                  <div className="p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#111315] dark:text-white">
                      <Calendar className="w-4 h-4 text-lime-500" />
                      <span>Optional: Schedule this exercise for specific future dates</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={newScheduleDate}
                        onChange={(e) => setNewScheduleDate(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs text-[#111315] dark:text-white min-h-[40px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newScheduleDate && !scheduleDates.includes(newScheduleDate)) {
                            setScheduleDates([...scheduleDates, newScheduleDate]);
                            setNewScheduleDate('');
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#222730] text-white text-xs font-semibold min-h-[40px] cursor-pointer"
                      >
                        Add Date
                      </button>
                    </div>
                    {scheduleDates.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-xs text-[#5C6470] dark:text-[#D1D5DB]">
                        {scheduleDates.map((dt) => (
                          <button
                            key={dt}
                            type="button"
                            onClick={() => setScheduleDates(scheduleDates.filter((d) => d !== dt))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1E222A] border border-[#E2E5E9] dark:border-[#2E3440] cursor-pointer"
                          >
                            <span>{dt}</span>
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {chosenExercise && (
              <div className="px-6 py-4 border-t border-[#E2E5E9] dark:border-[#242932] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddTargetDay(null)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmAddExercise(wantRepeat === 'yes')}
                  className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
                >
                  Confirm &amp; Add
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Create / Rename Central Exercise */}
      {showExModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExercise}
            className="w-full max-w-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                {editingEx ? 'Edit / Rename Exercise' : 'Create Central Exercise'}
              </h3>
              <button type="button" onClick={() => setShowExModal(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingEx && (
              <p className="text-xs text-lime-700 dark:text-lime-400">
                Permanent ID ({editingEx.id}) stays unchanged — all historical sets remain linked.
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Exercise Name
              </label>
              <input
                type="text"
                value={exFormName}
                onChange={(e) => setExFormName(e.target.value)}
                placeholder="e.g. Incline Barbell Bench Press"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                  Equipment Category
                </label>
                <select
                  value={exFormCat}
                  onChange={(e) => setExFormCat(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                  Target Muscle Group
                </label>
                <select
                  value={exFormMuscle}
                  onChange={(e) => setExFormMuscle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white min-h-[44px]"
                >
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Exercise Photograph
              </label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {PRESET_IMAGES.map((p) => (
                  <button
                    key={p.url}
                    type="button"
                    onClick={() => setExFormImg(p.url)}
                    className={`rounded-xl overflow-hidden border-2 h-16 cursor-pointer ${
                      exFormImg === p.url ? 'border-lime-400' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={p.url} alt={p.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F1F3F5] dark:bg-[#222730] text-xs font-semibold text-[#111315] dark:text-white cursor-pointer min-h-[40px]">
                <ImagePlus className="w-4 h-4" />
                <span>Upload Custom Photo</span>
                <input type="file" accept="image/*" onChange={handleUploadPhoto} className="hidden" />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
                Technique Notes
              </label>
              <textarea
                value={exFormNotes}
                onChange={(e) => setExFormNotes(e.target.value)}
                rows={2}
                placeholder="Form cues, grip width, bench angle..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm text-[#111315] dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExModal(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                {submitting ? 'Saving...' : editingEx ? 'Save Changes' : 'Create Exercise'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
