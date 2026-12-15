'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Droplets, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { queryKeys } from '../lib/query-client';
import type { NutritionEntry, NutritionResponse, UserSettings } from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface DietTrackerProps {
  userId: string;
  todayDate: string;
  settings: UserSettings;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const MEAL_TYPES: Array<NutritionEntry['meal_type']> = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export const DietTracker: React.FC<DietTrackerProps> = ({
  userId,
  todayDate,
  settings,
  onBack,
  onNotify,
}) => {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayDate);
  const [savingMeal, setSavingMeal] = useState(false);
  const busyRef = useRef(false);
  const pendingWaterRef = useRef<number | null>(null);
  const waterQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [showAdd, setShowAdd] = useState(false);
  const [mealType, setMealType] = useState<NutritionEntry['meal_type']>('Breakfast');
  const [foodName, setFoodName] = useState('');
  const [quantity, setQuantity] = useState('1 serving');
  const [protein, setProtein] = useState<number | null>(null);
  const [calories, setCalories] = useState<number | null>(null);
  const [carbs, setCarbs] = useState<number | null>(null);
  const [fats, setFats] = useState<number | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    pendingWaterRef.current = null;
  }, [date, userId]);

  const {
    data = null,
    isLoading: loading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.nutrition(userId, date),
    queryFn: () => api.get<NutritionResponse>(`/nutrition?date=${date}`),
    enabled: Boolean(userId && date),
  });

  const invalidateDay = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.nutrition(userId, date) });

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim() || busyRef.current) return;
    busyRef.current = true;
    setSavingMeal(true);
    try {
      await api.post('/nutrition', {
        entry_date: date,
        meal_type: mealType,
        food_name: foodName.trim(),
        quantity: quantity.trim() || '1 serving',
        protein: protein ?? 0,
        calories: calories ?? 0,
        carbs: carbs ?? 0,
        fats: fats ?? 0,
        notes: notes.trim(),
      });
      setFoodName('');
      setQuantity('1 serving');
      setProtein(null);
      setCalories(null);
      setCarbs(null);
      setFats(null);
      setNotes('');
      setShowAdd(false);
      await invalidateDay();
      onNotify('Meal entry added');
    } catch (err: any) {
      onNotify(err.message || 'Could not add meal entry', 'error');
    } finally {
      busyRef.current = false;
      setSavingMeal(false);
    }
  };

  const handleQuickAddRecent = async (m: NutritionResponse['recentMeals'][number]) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.post('/nutrition', {
        entry_date: date,
        meal_type: m.meal_type,
        food_name: m.food_name,
        quantity: m.quantity,
        protein: m.protein,
        calories: m.calories,
        carbs: m.carbs,
        fats: m.fats,
      });
      await invalidateDay();
      onNotify(`Added ${m.food_name}`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to add meal', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await api.delete(`/nutrition/${id}`);
      await invalidateDay();
      onNotify('Meal entry removed');
    } catch (err: any) {
      onNotify(err.message || 'Could not remove entry', 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const handleAdjustWater = (deltaMl: number) => {
    const base = pendingWaterRef.current ?? data?.waterMl ?? 0;
    const next = Math.max(0, base + deltaMl);
    pendingWaterRef.current = next;
    const runDate = date;
    queryClient.setQueryData<NutritionResponse>(queryKeys.nutrition(userId, runDate), (old) =>
      old ? { ...old, waterMl: next } : old
    );
    waterQueueRef.current = waterQueueRef.current
      .catch(() => {})
      .then(async () => {
        try {
          await api.put(`/nutrition/water/${runDate}`, { amount_ml: next });
          if (pendingWaterRef.current === next) {
            pendingWaterRef.current = null;
          }
          await queryClient.invalidateQueries({ queryKey: queryKeys.nutrition(userId, runDate) });
        } catch (err: any) {
          pendingWaterRef.current = null;
          await queryClient.invalidateQueries({ queryKey: queryKeys.nutrition(userId, runDate) });
          onNotify(err.message || 'Failed to update water intake', 'error');
        }
      });
  };

  const macroCards = [
    {
      label: 'Protein',
      val: data?.totals.protein ?? 0,
      target: settings.daily_protein_target,
      unit: 'g',
      barClass: 'bg-lime-400',
    },
    {
      label: 'Calories',
      val: data?.totals.calories ?? 0,
      target: settings.daily_calorie_target,
      unit: 'kcal',
      barClass: 'bg-orange-400',
    },
    {
      label: 'Carbohydrates',
      val: data?.totals.carbs ?? 0,
      target: settings.daily_carbs_target,
      unit: 'g',
      barClass: 'bg-sky-400',
    },
    {
      label: 'Fats',
      val: data?.totals.fats ?? 0,
      target: settings.daily_fat_target,
      unit: 'g',
      barClass: 'bg-purple-400',
    },
  ];

  // Deduplicate recent meals by food_name
  const uniqueRecent = useMemo(
    () =>
      (data?.recentMeals || []).filter(
        (item, index, self) =>
          index === self.findIndex((t) => t.food_name.toLowerCase() === item.food_name.toLowerCase())
      ),
    [data?.recentMeals]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
              Diet &amp; Nutrition
            </h1>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Track daily protein, calories, carbs, fats, meals, and hydration.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[44px]"
          />
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center justify-center gap-1.5 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[44px] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Food</span>
          </button>
        </div>
      </div>

      {/* Daily Macro Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {macroCards.map((m) => {
          const pct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100));
          return (
            <div
              key={m.label}
              className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 space-y-2"
            >
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">{m.label}</div>
              <div className="font-mono tabular-nums text-xl font-bold">
                {m.val} <span className="text-xs font-normal text-[#9CA3AF]">/ {m.target} {m.unit}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E9ECEF] dark:bg-[#242932] overflow-hidden">
                <div className={`h-full rounded-full ${m.barClass}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Water Intake */}
      <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Droplets className="w-6 h-6 text-sky-500 shrink-0" />
          <div>
            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Water Intake</div>
            <div className="font-mono tabular-nums text-xl font-bold">
              {data?.waterMl ?? 0} ml{' '}
              <span className="text-xs font-normal text-[#9CA3AF]">
                / {settings.daily_water_target_ml} ml
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleAdjustWater(-250)}
            className="px-3.5 py-2 rounded-xl bg-[#F1F3F5] dark:bg-[#222730] text-xs font-semibold min-h-[40px] cursor-pointer"
          >
            -250 ml
          </button>
          <button
            onClick={() => handleAdjustWater(250)}
            className="px-3.5 py-2 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-xs font-semibold min-h-[40px] cursor-pointer"
          >
            +250 ml
          </button>
          <button
            onClick={() => handleAdjustWater(500)}
            className="px-3.5 py-2 rounded-xl bg-sky-500 text-white text-xs font-semibold min-h-[40px] cursor-pointer"
          >
            +500 ml
          </button>
        </div>
      </section>

      {/* Meal Sections */}
      {loading ? (
        <div className="h-40 rounded-2xl bg-white dark:bg-[#171A1F] animate-pulse" />
      ) : isError && !data ? (
        <div className="bg-white dark:bg-[#171A1F] border border-red-500/30 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            {(error as Error)?.message || 'Could not load nutrition log.'}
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {MEAL_TYPES.map((mt) => {
            const mealEntries = (data?.entries || []).filter((e) => e.meal_type === mt);
            return (
              <section
                key={mt}
                className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-2xl font-bold">{mt}</h2>
                    <button
                      onClick={() => {
                        setMealType(mt);
                        setShowAdd(true);
                      }}
                      className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline min-h-[36px] px-2 cursor-pointer"
                    >
                      + Add to {mt}
                    </button>
                  </div>

                  {mealEntries.length > 0 ? (
                    <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
                      {mealEntries.map((entry) => (
                        <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{entry.food_name}</div>
                            <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                              {entry.quantity} · P: {entry.protein}g · C: {entry.carbs}g · F: {entry.fats}g ·{' '}
                              <span className="font-mono font-semibold">{entry.calories} kcal</span>
                            </div>
                            {entry.notes && (
                              <div className="text-[11px] text-[#9CA3AF] mt-0.5">{entry.notes}</div>
                            )}
                          </div>
                          <button
                            onClick={() => handleDeleteEntry(entry.id)}
                            aria-label={`Delete ${entry.food_name}`}
                            className="p-2 text-[#9CA3AF] hover:text-red-500 min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] py-4">
                      No {mt.toLowerCase()} logged for {date}.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Quick Re-add from Meal History */}
      {uniqueRecent.length > 0 && (
        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
          <h3 className="font-display text-xl font-bold mb-3">Quick Add from Meal History</h3>
          <div className="flex flex-wrap gap-2">
            {uniqueRecent.slice(0, 8).map((m, idx) => (
              <button
                key={`${m.food_name}_${idx}`}
                onClick={() => handleQuickAddRecent(m)}
                className="px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] hover:border-lime-400 text-xs font-medium text-left cursor-pointer"
              >
                <span className="font-semibold">{m.food_name}</span>{' '}
                <span className="text-[#9CA3AF]">({m.protein}g P · {m.calories} kcal)</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Modal: Add Food Entry */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddEntry}
            className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">Add Food Entry</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {MEAL_TYPES.map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMealType(mt)}
                  className={`py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer ${
                    mealType === mt ? 'bg-lime-400 text-[#0F1114]' : 'bg-[#F1F3F5] dark:bg-[#222730]'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Food Name
              </label>
              <input
                type="text"
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder="e.g. Chicken Breast, Paneer Bhurji, Whey Shake"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Quantity
              </label>
              <input
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 200g, 2 eggs, 1 scoop"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Protein (g)
                </label>
                <SmartNumberInput
                  value={protein}
                  allowDecimal={true}
                  placeholder="g"
                  ariaLabel="Protein grams"
                  onChangeValue={setProtein}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] font-mono text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Calories (kcal)
                </label>
                <SmartNumberInput
                  value={calories}
                  allowDecimal={false}
                  placeholder="kcal"
                  ariaLabel="Calories"
                  onChangeValue={setCalories}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] font-mono text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Carbs (g)
                </label>
                <SmartNumberInput
                  value={carbs}
                  allowDecimal={true}
                  placeholder="g"
                  ariaLabel="Carbs grams"
                  onChangeValue={setCarbs}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] font-mono text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                  Fats (g)
                </label>
                <SmartNumberInput
                  value={fats}
                  allowDecimal={true}
                  placeholder="g"
                  ariaLabel="Fats grams"
                  onChangeValue={setFats}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] font-mono text-sm min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Post-workout meal, etc."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMeal}
                className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                {savingMeal ? 'Saving...' : 'Save Food'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
