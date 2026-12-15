'use client';

import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import type { Exercise } from '../types';

const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core', 'Full Body', 'Cardio'];
const CATEGORIES = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Other'];

interface ExercisePickerSectionProps {
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  exercises: Exercise[];
  onExerciseCreated: (created: Exercise) => Promise<void> | void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  label?: string;
  helperText?: string;
  defaultOpen?: boolean;
}

export const ExercisePickerSection: React.FC<ExercisePickerSectionProps> = React.memo(({
  selectedIds,
  onChange,
  exercises,
  onExerciseCreated,
  onNotify,
  label = 'Exercises',
  helperText,
  defaultOpen = false,
}) => {
  const [pickerOpen, setPickerOpen] = useState(defaultOpen);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 180);
  const [muscleFilter, setMuscleFilter] = useState('All');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState('Chest');
  const [newCategory, setNewCategory] = useState('Dumbbell');
  const [savingNew, setSavingNew] = useState(false);

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const ex of exercises) map.set(ex.id, ex);
    return map;
  }, [exercises]);

  const selectedExercises = useMemo(
    () =>
      selectedIds
        .map((id) => exerciseMap.get(id))
        .filter((ex): ex is Exercise => Boolean(ex)),
    [selectedIds, exerciseMap]
  );

  const filteredExercises = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchesMuscle = muscleFilter === 'All' || ex.muscle_group === muscleFilter;
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle_group.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q);
      return matchesMuscle && matchesQuery;
    });
  }, [exercises, muscleFilter, debouncedSearch]);

  const toggleExercise = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const moveExercise = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const handleCreateExercise = async () => {
    if (!newName.trim() || savingNew) return;
    setSavingNew(true);
    try {
      const created = await api.post<Exercise>('/exercises', {
        name: newName.trim(),
        category: newCategory,
        muscle_group: newMuscle,
      });
      await onExerciseCreated(created);
      if (!selectedIds.includes(created.id)) {
        onChange([...selectedIds, created.id]);
      }
      setNewName('');
      setCreatingNew(false);
      onNotify(`Created "${created.name}" and added to plan`);
    } catch (err: any) {
      onNotify(err.message || 'Could not create exercise', 'error');
    } finally {
      setSavingNew(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-[#111315] dark:text-white">
            {label} ({selectedExercises.length})
          </span>
          {helperText && (
            <p className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">{helperText}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-lime-400/15 hover:bg-lime-400/25 text-lime-800 dark:text-lime-300 text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{pickerOpen ? 'Done Selecting' : 'Customize Exercises'}</span>
        </button>
      </div>

      {/* Selected Exercises Ordered List */}
      {selectedExercises.length > 0 ? (
        <div className="space-y-1.5">
          {selectedExercises.map((ex, idx) => (
            <div
              key={ex.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#242932]"
            >
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#9CA3AF] w-4 shrink-0">
                  {idx + 1}.
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111315] dark:text-white truncate">
                    {ex.name}
                  </div>
                  <div className="text-[10px] text-[#5C6470] dark:text-[#9CA3AF]">
                    {ex.muscle_group} · {ex.category}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveExercise(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${ex.name} up`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveExercise(idx, 1)}
                  disabled={idx === selectedExercises.length - 1}
                  aria-label={`Move ${ex.name} down`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleExercise(ex.id)}
                  aria-label={`Remove ${ex.name}`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="px-3 py-2.5 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
          No exercises selected yet — click &ldquo;Customize Exercises&rdquo; to pick or create exercises.
        </div>
      )}

      {/* Expandable Searchable Library + Custom Exercise Creator */}
      {pickerOpen && (
        <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-2.5">
          <div className="flex items-center gap-2 bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-lg px-2.5 min-h-[42px]">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises..."
              className="w-full min-w-0 bg-transparent text-base sm:text-xs text-[#111315] dark:text-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...MUSCLE_GROUPS].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMuscleFilter(m)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  muscleFilter === m
                    ? 'bg-lime-400 text-[#0F1114]'
                    : 'bg-white dark:bg-[#171A1F] text-[#5C6470] dark:text-[#9CA3AF] border border-[#E2E5E9] dark:border-[#242932]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="max-h-52 overflow-y-auto divide-y divide-[#E2E5E9] dark:divide-[#242932] rounded-lg bg-white dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#242932]">
            {filteredExercises.map((ex) => {
              const isSelected = selectedIds.includes(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => toggleExercise(ex.id)}
                  className={`w-full px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-lime-400/10 text-[#111315] dark:text-white'
                      : 'hover:bg-[#F8F9FA] dark:hover:bg-[#171A1F]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{ex.name}</div>
                    <div className="text-[10px] text-[#5C6470] dark:text-[#9CA3AF]">
                      {ex.muscle_group} · {ex.category}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                      isSelected
                        ? 'bg-lime-400 text-[#0F1114]'
                        : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#5C6470] dark:text-[#D1D5DB]'
                    }`}
                  >
                    {isSelected ? (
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
            {filteredExercises.length === 0 && (
              <div className="p-3 text-center text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                No matching exercises. Create one below!
              </div>
            )}
          </div>

          {!creatingNew ? (
            <button
              type="button"
              onClick={() => setCreatingNew(true)}
              className="w-full py-2 rounded-lg border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-[11px] font-semibold text-lime-700 dark:text-lime-400 hover:border-lime-400 cursor-pointer"
            >
              + Create Custom Exercise (adds to library &amp; this plan)
            </button>
          ) : (
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] space-y-2">
              <div className="text-[11px] font-semibold">New Custom Exercise</div>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Overhead Tricep Extension"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newMuscle}
                  onChange={(e) => setNewMuscle(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                >
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="px-2.5 py-1 rounded-lg text-[11px] text-[#5C6470] dark:text-[#9CA3AF] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateExercise}
                  disabled={!newName.trim() || savingNew}
                  className="px-3 py-1 rounded-lg bg-lime-400 text-[#0F1114] text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingNew ? 'Saving...' : 'Create & Add'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
ExercisePickerSection.displayName = 'ExercisePickerSection';
