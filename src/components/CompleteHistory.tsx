'use client';

import React, { useEffect, useState } from 'react';
import { Award, ChevronDown, ChevronRight, Edit3, Search, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Exercise, HistorySession } from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface CompleteHistoryProps {
  exercises: Exercise[];
  onDataChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export const CompleteHistory: React.FC<CompleteHistoryProps> = ({
  exercises,
  onDataChanged,
  onNotify,
}) => {
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'by_exercise' | 'by_session'>('by_session');

  // Filters
  const [search, setSearch] = useState('');
  const [exerciseFilter, setExerciseFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Expanded state
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // Edit Historical Session Modal
  const [editingSession, setEditingSession] = useState<HistorySession | null>(null);
  const [editDayName, setEditDayName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSetsMap, setEditSetsMap] = useState<Record<string, { weight: number | null; reps: number | null }>>({});

  // Confirm Delete Session
  const [deletingSession, setDeletingSession] = useState<HistorySession | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (exerciseFilter !== 'all') params.set('exerciseId', exerciseFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (search.trim()) params.set('search', search.trim());
      const data = await api.get<HistorySession[]>(`/history?${params.toString()}`);
      setSessions(data);
    } catch (err: any) {
      onNotify(err.message || 'Could not load workout history', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [exerciseFilter, categoryFilter, startDate, endDate]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openEditModal = (sess: HistorySession) => {
    setEditingSession(sess);
    setEditDayName(sess.workout_day_name);
    setEditDate(sess.session_date);
    setEditNotes(sess.notes || '');
    const map: Record<string, { weight: number | null; reps: number | null }> = {};
    for (const ex of sess.exercises) {
      for (const st of ex.sets) {
        map[st.id] = { weight: st.weight, reps: st.reps };
      }
    }
    setEditSetsMap(map);
  };

  const handleSaveHistoricalEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    try {
      const setsUpdates = Object.entries(editSetsMap).map(([id, vals]) => ({
        id,
        weight: vals.weight,
        reps: vals.reps,
      }));
      await api.patch(`/history/sessions/${editingSession.id}`, {
        workout_day_name: editDayName.trim(),
        session_date: editDate,
        notes: editNotes,
        setsUpdates,
      });
      setEditingSession(null);
      await loadHistory();
      await onDataChanged();
      onNotify('Historical workout updated');
    } catch (err: any) {
      onNotify(err.message || 'Failed to update record', 'error');
    }
  };

  const handleDeleteSession = async () => {
    if (!deletingSession) return;
    try {
      await api.delete(`/history/sessions/${deletingSession.id}`);
      setDeletingSession(null);
      await loadHistory();
      await onDataChanged();
      onNotify('Workout session deleted. Central exercise library entries remain intact.');
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete session', 'error');
    }
  };

  // Group records by permanent exercise_id for Exercise View
  const groupedByExercise = React.useMemo(() => {
    const map = new Map<
      string,
      {
        exerciseId: string;
        exerciseName: string;
        muscleGroup: string;
        entries: Array<{
          sessionId: string;
          date: string;
          workoutDayName: string;
          notes: string;
          sets: HistorySession['exercises'][number]['sets'];
        }>;
      }
    >();

    for (const s of sessions) {
      for (const ex of s.exercises) {
        if (!map.has(ex.exercise_id)) {
          map.set(ex.exercise_id, {
            exerciseId: ex.exercise_id,
            exerciseName: ex.exercise_name,
            muscleGroup: ex.muscle_group,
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
  }, [sessions]);

  const categories = Array.from(new Set(sessions.map((s) => s.category).filter(Boolean)));

  const formatDuration = (sec: number) => {
    if (!sec) return '—';
    const m = Math.round(sec / 60);
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
            Complete Exercise History
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Every exercise and every set from every completed session, preserved across all splits.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl self-start">
          <button
            onClick={() => setViewMode('by_session')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'by_session'
                ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                : 'text-[#5C6470] dark:text-[#9CA3AF]'
            }`}
          >
            By Workout Session
          </button>
          <button
            onClick={() => setViewMode('by_exercise')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'by_exercise'
                ? 'bg-white dark:bg-[#242933] text-[#111315] dark:text-white shadow-sm'
                : 'text-[#5C6470] dark:text-[#9CA3AF]'
            }`}
          >
            By Exercise
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 flex items-center gap-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] min-h-[44px]">
          <Search className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadHistory()}
            placeholder="Search exercise or workout day..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
          <button
            onClick={loadHistory}
            className="text-xs font-semibold text-lime-700 dark:text-lime-400 px-2 cursor-pointer"
          >
            Go
          </button>
        </div>

        <select
          value={exerciseFilter}
          onChange={(e) => setExerciseFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs font-medium min-h-[44px]"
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
          className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[44px]"
        />

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[44px]"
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
              className="text-xs text-[#9CA3AF] hover:text-white px-2 min-h-[44px] cursor-pointer"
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
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-lime-400 text-[#0F1114] font-semibold'
                : 'bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-[#5C6470] dark:text-[#9CA3AF]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-lime-400 text-[#0F1114] font-semibold'
                  : 'bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-[#5C6470] dark:text-[#9CA3AF]'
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
            <div key={i} className="h-28 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] animate-pulse" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-10 text-center">
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            No completed workout records match these filters yet.
          </p>
        </div>
      ) : viewMode === 'by_session' ? (
        <div className="space-y-4">
          {sessions.map((sess) => (
            <section
              key={sess.id}
              className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E2E5E9] dark:border-[#242932] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                    {sess.session_date} · {sess.category} · {formatDuration(sess.duration_seconds)}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                    {sess.workout_day_name}
                  </h2>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditModal(sess)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#5C6470] dark:text-[#D1D5DB] hover:bg-[#F1F3F5] dark:hover:bg-[#222730] min-h-[40px] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={() => setDeletingSession(sess)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 min-h-[40px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                {sess.exercises.map((ex) => {
                  const key = `${sess.id}_${ex.id}`;
                  const expanded = expandedKeys[key] ?? true;
                  const topSet = ex.sets.reduce(
                    (b, c) => ((c.weight ?? 0) > (b.weight ?? 0) ? c : b),
                    ex.sets[0]
                  );

                  return (
                    <div key={ex.id} className="px-5 py-3.5">
                      <button
                        onClick={() => toggleExpand(key)}
                        className="w-full flex items-center justify-between gap-3 text-left min-h-[40px] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {expanded ? (
                            <ChevronDown className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                          )}
                          <span className="font-semibold text-sm text-[#111315] dark:text-white truncate">
                            {ex.exercise_name}
                          </span>
                          <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF] shrink-0">
                            {ex.muscle_group}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-medium text-[#5C6470] dark:text-[#D1D5DB] whitespace-nowrap shrink-0">
                          Weight: {topSet?.weight ?? 0} kg · Reps: {topSet?.reps ?? 0} · Sets: {ex.sets.length}
                        </span>
                      </button>

                      {expanded && (
                        <div className="mt-2.5 pl-6 space-y-1.5">
                          {ex.sets.map((st) => (
                            <div
                              key={st.id}
                              className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-[#F8F9FA] dark:bg-[#111317] text-xs"
                            >
                              <span className="text-[#5C6470] dark:text-[#9CA3AF]">
                                Set {st.set_number}
                              </span>
                              <div className="flex items-center gap-2 font-mono tabular-nums font-semibold">
                                <span>
                                  {st.weight ?? 0} kg × {st.reps ?? 0} reps
                                </span>
                                {st.is_pr === 1 && (
                                  <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
                                    <Award className="w-3.5 h-3.5" /> PR
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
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
          ))}
        </div>
      ) : (
        /* Grouped By Exercise View */
        <div className="space-y-4">
          {groupedByExercise.map((group) => {
            const isExpanded = expandedKeys[group.exerciseId] ?? true;
            return (
              <section
                key={group.exerciseId}
                className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden"
              >
                <button
                  onClick={() => toggleExpand(group.exerciseId)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left border-b border-[#E2E5E9] dark:border-[#242932] cursor-pointer"
                >
                  <div>
                    <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                      {group.muscleGroup} · {group.entries.length} logged session(s)
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[#111315] dark:text-white">
                      {group.exerciseName}
                    </h2>
                  </div>
                  {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                </button>

                {isExpanded && (
                  <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                    {group.entries.map((entry) => (
                      <div key={`${group.exerciseId}_${entry.sessionId}`} className="px-5 py-4 space-y-2">
                        <div className="text-sm font-semibold text-[#111315] dark:text-white">
                          {entry.date} — {entry.workoutDayName}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {entry.sets.map((st) => (
                            <div
                              key={st.id}
                              className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F8F9FA] dark:bg-[#111317] text-xs font-mono tabular-nums"
                            >
                              <span className="text-[#5C6470] dark:text-[#9CA3AF]">Set {st.set_number}</span>
                              <span className="font-semibold">
                                {st.weight ?? 0} kg × {st.reps ?? 0}
                                {st.is_pr === 1 ? ' · PR' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                        {entry.notes && (
                          <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Note: {entry.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Modal: Edit Historical Session */}
      {editingSession && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveHistoricalEdit}
            className="w-full max-w-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">Edit Historical Record</h3>
              <button type="button" onClick={() => setEditingSession(null)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Workout Day Name
                  </label>
                  <input
                    type="text"
                    value={editDayName}
                    onChange={(e) => setEditDayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                  />
                </div>
              </div>

              {editingSession.exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="p-4 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] space-y-2.5"
                >
                  <div className="text-sm font-semibold">{ex.exercise_name}</div>
                  {ex.sets.map((st) => (
                    <div key={st.id} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-2 text-xs font-mono">Set {st.set_number}</div>
                      <div className="col-span-5">
                        <SmartNumberInput
                          value={editSetsMap[st.id]?.weight ?? null}
                          allowDecimal={true}
                          placeholder="Weight kg"
                          ariaLabel="Historical set weight"
                          onChangeValue={(w) =>
                            setEditSetsMap((prev) => ({
                              ...prev,
                              [st.id]: { ...prev[st.id], weight: w },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#1A1E25] border border-[#E2E5E9] dark:border-[#2E3440] font-mono tabular-nums text-sm min-h-[40px]"
                        />
                      </div>
                      <div className="col-span-5">
                        <SmartNumberInput
                          value={editSetsMap[st.id]?.reps ?? null}
                          allowDecimal={false}
                          placeholder="Reps"
                          ariaLabel="Historical set reps"
                          onChangeValue={(r) =>
                            setEditSetsMap((prev) => ({
                              ...prev,
                              [st.id]: { ...prev[st.id], reps: r },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#1A1E25] border border-[#E2E5E9] dark:border-[#2E3440] font-mono tabular-nums text-sm min-h-[40px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ))}

              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Session Notes
                </label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E2E5E9] dark:border-[#242932] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Confirm &amp; Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Historical Session */}
      {deletingSession && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold">Delete Workout Session?</h3>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              This will permanently remove {deletingSession.workout_day_name} ({deletingSession.session_date}) and recalculate PRs. Your exercise library entries will not be deleted.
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
