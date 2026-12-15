'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Award,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Dumbbell,
  Edit3,
  Flame,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  computeExerciseSetStats,
  formatDurationCompact,
  formatSessionDateLabel,
  formatVolumeKg,
  isValidPerformanceSet,
} from '../lib/performance';
import { queryKeys } from '../lib/query-client';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import type { Exercise, HistorySession } from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface CompleteHistoryProps {
  userId: string;
  exercises: Exercise[];
  onDataChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface EditableSetDraft {
  id: string;
  sessionExerciseId: string;
  set_number: number;
  weight: number | null;
  reps: number | null;
  isNew?: boolean;
}

export const CompleteHistory: React.FC<CompleteHistoryProps> = ({
  userId,
  exercises,
  onDataChanged,
  onNotify,
}) => {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'by_exercise' | 'by_session'>('by_session');

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);
  const [exerciseFilter, setExerciseFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [knownCategories, setKnownCategories] = useState<string[]>([]);

  // Expanded state
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // Edit Historical Session Modal
  const [editingSession, setEditingSession] = useState<HistorySession | null>(null);
  const [editDayName, setEditDayName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDurationMins, setEditDurationMins] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editSetsByEx, setEditSetsByEx] = useState<Record<string, EditableSetDraft[]>>({});
  const [deletedSetIds, setDeletedSetIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm Delete Session
  const [deletingSession, setDeletingSession] = useState<HistorySession | null>(null);
  const deletingRef = useRef(false);

  const exerciseLookup = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const filters = useMemo(
    () => ({
      exerciseId: exerciseFilter,
      category: categoryFilter,
      startDate,
      endDate,
    }),
    [exerciseFilter, categoryFilter, startDate, endDate]
  );

  const {
    data: sessions = [],
    isLoading: loading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.history(userId, filters),
    queryFn: () => {
      const params = new URLSearchParams();
      if (exerciseFilter !== 'all') params.set('exerciseId', exerciseFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      return api.get<HistorySession[]>(`/history?${params.toString()}`);
    },
    enabled: Boolean(userId),
  });

  useEffect(() => {
    setKnownCategories([]);
  }, [userId]);

  useEffect(() => {
    const incoming = sessions.map((s) => s.category).filter(Boolean);
    if (incoming.length === 0) return;
    setKnownCategories((prev) => Array.from(new Set([...prev, ...incoming])));
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions
      .map((s) => {
        const dayMatches =
          s.workout_day_name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.session_date.includes(q);
        if (dayMatches) return s;
        const matchingExercises = s.exercises.filter(
          (ex) =>
            ex.exercise_name.toLowerCase().includes(q) ||
            ex.muscle_group.toLowerCase().includes(q)
        );
        if (matchingExercises.length === 0) return null;
        return { ...s, exercises: matchingExercises };
      })
      .filter((s): s is HistorySession => Boolean(s));
  }, [sessions, debouncedSearch]);

  const summaryKpis = useMemo(() => {
    let totalVolume = 0;
    let totalSets = 0;
    let totalPrs = 0;
    for (const s of filteredSessions) {
      for (const ex of s.exercises) {
        const stats = computeExerciseSetStats(ex.sets);
        totalVolume += stats.totalVolume;
        totalSets += stats.totalSets;
        for (const st of ex.sets) {
          if (st.is_pr === 1 && isValidPerformanceSet(st)) {
            totalPrs += 1;
          }
        }
      }
    }
    return {
      workouts: filteredSessions.length,
      totalVolume,
      totalSets,
      totalPrs,
    };
  }, [filteredSessions]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  };

  const openEditModal = (sess: HistorySession) => {
    setEditingSession(sess);
    setEditDayName(sess.workout_day_name);
    setEditDate(sess.session_date);
    setEditDurationMins(sess.duration_seconds ? Math.max(1, Math.round(sess.duration_seconds / 60)) : null);
    setEditNotes(sess.notes || '');
    setDeletedSetIds([]);
    const grouped: Record<string, EditableSetDraft[]> = {};
    for (const ex of sess.exercises) {
      grouped[ex.id] = ex.sets.map((st) => ({
        id: st.id,
        sessionExerciseId: ex.id,
        set_number: st.set_number,
        weight: st.weight,
        reps: st.reps,
      }));
    }
    setEditSetsByEx(grouped);
  };

  const handleAddDraftSet = (sessionExerciseId: string) => {
    setEditSetsByEx((prev) => {
      const current = prev[sessionExerciseId] || [];
      const last = current[current.length - 1];
      return {
        ...prev,
        [sessionExerciseId]: [
          ...current,
          {
            id: `new_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sessionExerciseId,
            set_number: current.length + 1,
            weight: last?.weight ?? null,
            reps: last?.reps ?? null,
            isNew: true,
          },
        ],
      };
    });
  };

  const handleRemoveDraftSet = (sessionExerciseId: string, draftSet: EditableSetDraft) => {
    if (!draftSet.isNew) {
      setDeletedSetIds((prev) => [...prev, draftSet.id]);
    }
    setEditSetsByEx((prev) => {
      const next = (prev[sessionExerciseId] || [])
        .filter((s) => s.id !== draftSet.id)
        .map((s, idx) => ({ ...s, set_number: idx + 1 }));
      return { ...prev, [sessionExerciseId]: next };
    });
  };

  const handleSaveHistoricalEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession || savingEdit) return;
    setSavingEdit(true);
    try {
      const allDraftSets = Object.values(editSetsByEx).flat();
      const setsUpdates = allDraftSets
        .filter((s) => !s.isNew)
        .map((s) => ({ id: s.id, weight: s.weight, reps: s.reps }));
      const addedSets = allDraftSets
        .filter((s) => s.isNew && (s.weight !== null || s.reps !== null))
        .map((s) => ({
          sessionExerciseId: s.sessionExerciseId,
          weight: s.weight,
          reps: s.reps,
        }));

      await api.patch(`/history/sessions/${editingSession.id}`, {
        workout_day_name: editDayName.trim(),
        session_date: editDate,
        duration_seconds:
          editDurationMins !== null && editDurationMins >= 0
            ? Math.round(editDurationMins * 60)
            : editingSession.duration_seconds,
        notes: editNotes,
        setsUpdates,
        deletedSetIds,
        addedSets,
      });
      setEditingSession(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['gym', userId, 'history'] }),
        onDataChanged(),
      ]);
      onNotify('Workout updated & Personal Bests recalculated');
    } catch (err: any) {
      onNotify(err.message || 'Failed to update record', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!deletingSession || deletingRef.current) return;
    deletingRef.current = true;
    try {
      await api.delete(`/history/sessions/${deletingSession.id}`);
      setDeletingSession(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['gym', userId, 'history'] }),
        onDataChanged(),
      ]);
      onNotify('Workout session deleted & Personal Bests updated.');
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete session', 'error');
    } finally {
      deletingRef.current = false;
    }
  };

  // Group records by permanent exercise_id for Exercise View
  const groupedByExercise = useMemo(() => {
    const map = new Map<
      string,
      {
        exerciseId: string;
        exerciseName: string;
        muscleGroup: string;
        imageUrl: string;
        entries: Array<{
          sessionId: string;
          date: string;
          workoutDayName: string;
          notes: string;
          sets: HistorySession['exercises'][number]['sets'];
        }>;
      }
    >();

    for (const s of filteredSessions) {
      for (const ex of s.exercises) {
        if (!map.has(ex.exercise_id)) {
          map.set(ex.exercise_id, {
            exerciseId: ex.exercise_id,
            exerciseName: ex.exercise_name,
            muscleGroup: ex.muscle_group,
            imageUrl: ex.image_url,
            entries: [],
          });
        }
        map.get(ex.exercise_id)!.entries.push({
          sessionId: s.id,
          date: s.session_date,
          workoutDayName: s.workout_day_name,
          notes: ex.notes,
          sets: ex.sets,
        });
      }
    }
    return Array.from(map.values());
  }, [filteredSessions]);

  const categories = knownCategories;

  return (
    <div className="space-y-6">
      {/* Header + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111315] dark:text-white tracking-tight">
            Workout History &amp; Personal Bests
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Every set, volume milestone, and verified Personal Best across your entire training log.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#E9ECEF] dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-xl w-full sm:w-auto">
          <button
            onClick={() => setViewMode('by_session')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'by_session'
                ? 'bg-white dark:bg-[#222834] text-[#111315] dark:text-white shadow-sm'
                : 'text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white'
            }`}
          >
            By Workout Session
          </button>
          <button
            onClick={() => setViewMode('by_exercise')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'by_exercise'
                ? 'bg-white dark:bg-[#222834] text-[#111315] dark:text-white shadow-sm'
                : 'text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white'
            }`}
          >
            By Exercise
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Sessions</div>
            <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#111315] dark:text-white mt-0.5 truncate">
              {summaryKpis.workouts}
            </div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-lime-400/15 flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4 sm:w-5 sm:h-5 text-lime-600 dark:text-lime-400" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Total Volume</div>
            <div className="font-mono tabular-nums text-lg sm:text-2xl font-bold text-[#111315] dark:text-white mt-0.5 truncate">
              {formatVolumeKg(summaryKpis.totalVolume)}
            </div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-sky-500/15 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-sky-500" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Personal Bests</div>
            <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 truncate">
              {summaryKpis.totalPrs}
            </div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] truncate">Total Sets</div>
            <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#111315] dark:text-white mt-0.5 truncate">
              {summaryKpis.totalSets}
            </div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-purple-500/15 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-purple-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 flex items-center gap-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] min-h-[44px]">
          <Search className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercise, muscle, workout..."
            className="w-full min-w-0 bg-transparent text-base sm:text-sm focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={exerciseFilter}
          onChange={(e) => setExerciseFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-xs font-medium min-h-[44px]"
        >
          <option value="all">All Exercises</option>
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Start date"
          className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-xs min-h-[44px]"
        />

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-xs min-h-[44px]"
          />
          {(exerciseFilter !== 'all' || categoryFilter !== 'all' || startDate || endDate || search) && (
            <button
              onClick={() => {
                setExerciseFilter('all');
                setCategoryFilter('all');
                setStartDate('');
                setEndDate('');
                setSearch('');
              }}
              className="text-xs font-semibold text-lime-700 dark:text-lime-400 px-2 min-h-[44px] cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              categoryFilter === 'all'
                ? 'bg-lime-400 text-[#0B0D10]'
                : 'bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] text-[#5C6470] dark:text-[#9CA3AF]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? 'bg-lime-400 text-[#0B0D10]'
                  : 'bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] text-[#5C6470] dark:text-[#9CA3AF]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse"
            />
          ))}
        </div>
      ) : isError && sessions.length === 0 ? (
        <div className="bg-white dark:bg-[#13171E] border border-red-500/30 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            {(error as Error)?.message || 'Could not load workout history.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-lime-400 text-[#0B0D10] text-xs font-bold min-h-[40px] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-10 text-center">
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            No completed workout records match these filters yet.
          </p>
        </div>
      ) : viewMode === 'by_session' ? (
        <div className="space-y-5">
          {filteredSessions.map((sess) => {
            let sessSets = 0;
            let sessVol = 0;
            let sessPrs = 0;
            for (const ex of sess.exercises) {
              const st = computeExerciseSetStats(ex.sets);
              sessSets += st.totalSets;
              sessVol += st.totalVolume;
              sessPrs += ex.sets.filter((s) => s.is_pr === 1 && isValidPerformanceSet(s)).length;
            }

            return (
              <section
                key={sess.id}
                className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden shadow-sm"
              >
                {/* Session Header */}
                <div className="px-5 py-4 bg-[#FAFBFB] dark:bg-[#161B24] border-b border-[#E2E5E9] dark:border-[#232934] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-[#5C6470] dark:text-[#D1D5DB]">
                        <Calendar className="w-3.5 h-3.5 text-lime-500" />
                        {formatSessionDateLabel(sess.session_date)} ({sess.session_date})
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-lime-400/15 text-lime-700 dark:text-lime-400 font-bold uppercase text-[10px]">
                        {sess.category}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#5C6470] dark:text-[#9CA3AF] font-mono">
                        <Clock className="w-3 h-3" />
                        {formatDurationCompact(sess.duration_seconds)}
                      </span>
                      {sessPrs > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-[10px]">
                          <Trophy className="w-3 h-3" /> {sessPrs} PR{sessPrs > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] dark:text-white">
                        {sess.workout_day_name}
                      </h2>
                      <span className="text-xs font-mono text-[#5C6470] dark:text-[#9CA3AF]">
                        {sess.exercises.length} exercises · {sessSets} sets · {formatVolumeKg(sessVol)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditModal(sess)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#1E242E] border border-[#E2E5E9] dark:border-[#2C3442] text-[#111315] dark:text-[#D1D5DB] hover:border-lime-400 min-h-[38px] cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => setDeletingSession(sess)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 min-h-[38px] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Exercises List */}
                <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                  {sess.exercises.map((ex) => {
                    const key = `${sess.id}_${ex.id}`;
                    const expanded = expandedKeys[key] ?? true;
                    const stats = computeExerciseSetStats(ex.sets);
                    const hasPr = ex.sets.some((st) => st.is_pr === 1 && isValidPerformanceSet(st));
                    const currentAllTimePr = exerciseLookup.get(ex.exercise_id)?.personalRecord;

                    return (
                      <div key={ex.id} className="px-4 sm:px-5 py-4">
                        <button
                          onClick={() => toggleExpand(key)}
                          className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {expanded ? (
                              <ChevronDown className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                            )}
                            <img
                              src={ex.image_url || '/images/workout_strength_bench_1796577769543.jpg'}
                              alt={ex.exercise_name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#1B2029]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-[#111315] dark:text-white group-hover:text-lime-600 dark:group-hover:text-lime-400 transition-colors truncate">
                                  {ex.exercise_name}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-[#F1F3F5] dark:bg-[#1C2129] text-[10px] font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                                  {ex.muscle_group}
                                </span>
                                {hasPr && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                    <Award className="w-3 h-3" /> PR Set
                                  </span>
                                )}
                              </div>
                              {currentAllTimePr && currentAllTimePr.reps_at_max_weight > 0 && (
                                <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mt-0.5 font-mono">
                                  All-Time Best: {currentAllTimePr.max_weight} kg ×{' '}
                                  {currentAllTimePr.reps_at_max_weight}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0 shrink-0 font-mono tabular-nums text-xs">
                            {stats.bestSet && (
                              <span className="px-2.5 py-1 rounded-lg bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] font-semibold text-[#111315] dark:text-white">
                                Best: {stats.bestSet.weight ?? 0} kg × {stats.bestSet.reps ?? 0}
                              </span>
                            )}
                            <span className="text-[#5C6470] dark:text-[#9CA3AF]">
                              {stats.totalSets} sets · {formatVolumeKg(stats.totalVolume)}
                            </span>
                          </div>
                        </button>

                        {expanded && (
                          <div className="mt-3 pl-2 sm:pl-7 space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {ex.sets.map((st) => {
                                const valid = isValidPerformanceSet(st);
                                const isPr = st.is_pr === 1 && valid;
                                const setVol = Math.round((st.weight ?? 0) * Math.max(0, st.reps ?? 0) * 10) / 10;

                                return (
                                  <div
                                    key={st.id}
                                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                                      isPr
                                        ? 'bg-amber-500/10 border-amber-500/45 shadow-sm shadow-amber-500/5'
                                        : 'bg-[#F8F9FA] dark:bg-[#0E1116] border-[#E2E5E9] dark:border-[#212630]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold ${
                                          isPr
                                            ? 'bg-amber-500 text-[#0B0D10]'
                                            : 'bg-[#E9ECEF] dark:bg-[#1B2029] text-[#5C6470] dark:text-[#9CA3AF]'
                                        }`}
                                      >
                                        {st.set_number}
                                      </span>
                                      <div className="font-mono tabular-nums font-bold text-sm text-[#111315] dark:text-white">
                                        {st.weight ?? 0} kg × {st.reps ?? 0}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      {isPr ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300 font-bold text-[11px]">
                                          <Award className="w-3 h-3" /> PR
                                        </span>
                                      ) : !valid ? (
                                        <span className="text-[10px] text-[#9CA3AF]">0 reps</span>
                                      ) : setVol > 0 ? (
                                        <span className="font-mono text-[10px] text-[#5C6470] dark:text-[#9CA3AF]">
                                          {setVol} kg
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            {ex.notes && (
                              <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] pt-1">
                                Note: {ex.notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Grouped By Exercise View */
        <div className="space-y-4">
          {groupedByExercise.map((group) => {
            const isExpanded = expandedKeys[group.exerciseId] ?? true;
            const pr = exerciseLookup.get(group.exerciseId)?.personalRecord;

            return (
              <section
                key={group.exerciseId}
                className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden"
              >
                <button
                  onClick={() => toggleExpand(group.exerciseId)}
                  className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left border-b border-[#E2E5E9] dark:border-[#212630] cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={group.imageUrl || '/images/workout_strength_bench_1796577769543.jpg'}
                      alt={group.exerciseName}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover shrink-0 bg-[#1B2029]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                        {group.muscleGroup} · {group.entries.length} session(s)
                      </div>
                      <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white truncate">
                        {group.exerciseName}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {pr && pr.reps_at_max_weight > 0 && (
                      <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5" />
                        <span>
                          PB: {pr.max_weight} kg × {pr.reps_at_max_weight}
                        </span>
                      </div>
                    )}
                    {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                    {group.entries.map((entry) => {
                      const stats = computeExerciseSetStats(entry.sets);
                      return (
                        <div key={`${group.exerciseId}_${entry.sessionId}`} className="px-5 py-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-[#111315] dark:text-white">
                              {formatSessionDateLabel(entry.date)} ({entry.date}) — {entry.workoutDayName}
                            </div>
                            <div className="font-mono text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                              Volume: {formatVolumeKg(stats.totalVolume)}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {entry.sets.map((st) => {
                              const isPr = st.is_pr === 1 && isValidPerformanceSet(st);
                              return (
                                <div
                                  key={st.id}
                                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-mono tabular-nums ${
                                    isPr
                                      ? 'bg-amber-500/10 border-amber-500/45 text-amber-700 dark:text-amber-300'
                                      : 'bg-[#F8F9FA] dark:bg-[#0E1116] border-[#E2E5E9] dark:border-[#212630]'
                                  }`}
                                >
                                  <span className="text-[#5C6470] dark:text-[#9CA3AF]">Set {st.set_number}</span>
                                  <span className="font-bold flex items-center gap-1.5">
                                    <span>
                                      {st.weight ?? 0} kg × {st.reps ?? 0}
                                    </span>
                                    {isPr && <Award className="w-3.5 h-3.5 text-amber-500" />}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          {entry.notes && (
                            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Note: {entry.notes}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Modal: Edit Historical Session */}
      {editingSession && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveHistoricalEdit}
            className="w-full max-w-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-[#E2E5E9] dark:border-[#212630] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-xl sm:text-2xl font-bold">Edit Workout Record</h3>
                <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Fix weights, reps, duration, or remove accidental sets — Personal Bests recalculate automatically.
                </p>
              </div>
              <button type="button" onClick={() => setEditingSession(null)} className="p-2 text-[#9CA3AF] min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Workout Day Name
                  </label>
                  <input
                    type="text"
                    value={editDayName}
                    onChange={(e) => setEditDayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Session Date
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Duration (minutes)
                  </label>
                  <SmartNumberInput
                    value={editDurationMins}
                    allowDecimal={false}
                    placeholder="45"
                    ariaLabel="Session duration in minutes"
                    onChangeValue={setEditDurationMins}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[44px]"
                  />
                </div>
              </div>

              {editingSession.exercises.map((ex) => {
                const draftSets = editSetsByEx[ex.id] || [];
                return (
                  <div
                    key={ex.id}
                    className="p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold">{ex.exercise_name}</div>
                      <button
                        type="button"
                        onClick={() => handleAddDraftSet(ex.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Set
                      </button>
                    </div>
                    {draftSets.map((st) => (
                      <div key={st.id} className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 sm:gap-2 items-center">
                        <div className="text-xs font-mono">Set {st.set_number}</div>
                        <div className="min-w-0">
                          <SmartNumberInput
                            value={st.weight}
                            allowDecimal={true}
                            placeholder="Weight kg"
                            ariaLabel="Historical set weight"
                            onChangeValue={(w) =>
                              setEditSetsByEx((prev) => ({
                                ...prev,
                                [ex.id]: (prev[ex.id] || []).map((item) =>
                                  item.id === st.id ? { ...item, weight: w } : item
                                ),
                              }))
                            }
                            className="w-full min-w-0 px-2.5 py-2 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono tabular-nums text-base sm:text-sm min-h-[42px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <SmartNumberInput
                            value={st.reps}
                            allowDecimal={false}
                            placeholder="Reps"
                            ariaLabel="Historical set reps"
                            onChangeValue={(r) =>
                              setEditSetsByEx((prev) => ({
                                ...prev,
                                [ex.id]: (prev[ex.id] || []).map((item) =>
                                  item.id === st.id ? { ...item, reps: r } : item
                                ),
                              }))
                            }
                            className="w-full min-w-0 px-2.5 py-2 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono tabular-nums text-base sm:text-sm min-h-[42px]"
                          />
                        </div>
                        <div className="flex justify-end shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftSet(ex.id, st)}
                            aria-label="Delete set"
                            className="p-2 text-[#9CA3AF] hover:text-red-500 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}

              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Session Notes
                </label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] text-sm"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E2E5E9] dark:border-[#212630] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-60 text-[#0B0D10] text-sm font-bold min-h-[44px] cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Historical Session */}
      {deletingSession && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold">Delete Workout Session?</h3>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              This will permanently remove {deletingSession.workout_day_name} ({deletingSession.session_date}) and recalculate Personal Bests. Your exercise library entries will not be deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeletingSession(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSession}
                className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Delete Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
