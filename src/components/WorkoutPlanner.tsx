'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight, Play, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { ScheduleItem, WorkoutDay } from '../types';

interface WorkoutPlannerProps {
  allDays: WorkoutDay[];
  todayDate: string;
  onStartScheduledWorkout: (schedule: ScheduleItem) => void;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function getMondayOfWeek(dateStr: string): Date {
  const d = new Date(`${dateStr}T12:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const WorkoutPlanner: React.FC<WorkoutPlannerProps> = ({
  allDays,
  todayDate,
  onStartScheduledWorkout,
  onBack,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly' | 'custom'>('weekly');
  const [weekAnchor, setWeekAnchor] = useState<string>(todayDate);
  const [monthAnchor, setMonthAnchor] = useState<string>(todayDate.slice(0, 7)); // YYYY-MM
  const [customStart, setCustomStart] = useState<string>(todayDate);
  const [customEnd, setCustomEnd] = useState<string>(() => {
    const d = new Date(`${todayDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 13);
    return d.toISOString().slice(0, 10);
  });

  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Add/Edit Plan Modal
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [planDayId, setPlanDayId] = useState<string>(allDays[0]?.id || '');
  const [planTitle, setPlanTitle] = useState('');
  const [planStatus, setPlanStatus] = useState<'planned' | 'rest'>('planned');
  const [planMoveDate, setPlanMoveDate] = useState('');
  const [planNotes, setPlanNotes] = useState('');

  const loadSchedules = async () => {
    setLoading(true);
    try {
      const data = await api.get<ScheduleItem[]>('/schedules');
      setSchedules(data);
    } catch (err: any) {
      onNotify(err.message || 'Could not load workout planner', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedules();
  }, []);

  const openCreateForDate = (date: string) => {
    setEditingSchedule(null);
    setModalDate(date);
    setPlanMoveDate(date);
    setPlanStatus('planned');
    setPlanDayId(allDays[0]?.id || '');
    setPlanTitle(allDays[0]?.name || 'Planned Workout');
    setPlanNotes('');
  };

  const openEditSchedule = (item: ScheduleItem) => {
    setEditingSchedule(item);
    setModalDate(item.scheduled_date);
    setPlanMoveDate(item.scheduled_date);
    setPlanStatus(item.status === 'rest' ? 'rest' : 'planned');
    setPlanDayId(item.workout_day_id || '');
    setPlanTitle(item.title);
    setPlanNotes(item.notes || '');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planMoveDate) return;
    try {
      if (editingSchedule) {
        await api.patch(`/schedules/${editingSchedule.id}`, {
          scheduled_date: planMoveDate,
          workout_day_id: planStatus === 'rest' ? null : planDayId || null,
          title: planStatus === 'rest' ? 'Rest & Recovery' : planTitle.trim() || 'Planned Workout',
          status: planStatus,
          notes: planNotes,
        });
        onNotify('Updated workout plan');
      } else {
        await api.post('/schedules', {
          scheduled_date: planMoveDate,
          workout_day_id: planStatus === 'rest' ? null : planDayId || null,
          title: planStatus === 'rest' ? 'Rest & Recovery' : planTitle.trim() || 'Planned Workout',
          status: planStatus,
          notes: planNotes,
        });
        onNotify(`Scheduled ${planStatus === 'rest' ? 'Rest Day' : planTitle} for ${planMoveDate}`);
      }
      setModalDate(null);
      await loadSchedules();
    } catch (err: any) {
      onNotify(err.message || 'Could not save plan', 'error');
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      await api.delete(`/schedules/${id}`);
      setModalDate(null);
      await loadSchedules();
      onNotify('Removed planned workout');
    } catch (err: any) {
      onNotify(err.message || 'Could not remove plan', 'error');
    }
  };

  // Build visible dates
  const visibleDates = React.useMemo(() => {
    if (viewMode === 'weekly') {
      const mon = getMondayOfWeek(weekAnchor);
      return Array.from({ length: 7 }, (_, i) => addDaysIso(mon, i));
    }
    if (viewMode === 'monthly') {
      const [y, m] = monthAnchor.split('-').map(Number);
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return Array.from({ length: daysInMonth }, (_, i) => {
        return `${monthAnchor}-${String(i + 1).padStart(2, '0')}`;
      });
    }
    // Custom range (cap at 60 days to keep layout fast)
    const start = new Date(`${customStart}T12:00:00Z`);
    const end = new Date(`${customEnd}T12:00:00Z`);
    const list: string[] = [];
    for (let d = new Date(start); d <= end && list.length < 60; d.setUTCDate(d.getUTCDate() + 1)) {
      list.push(d.toISOString().slice(0, 10));
    }
    return list;
  }, [viewMode, weekAnchor, monthAnchor, customStart, customEnd]);

  const statusTextClass = (s: ScheduleItem['computedStatus']) => {
    if (s === 'completed') return 'text-lime-700 dark:text-lime-400';
    if (s === 'missed') return 'text-red-600 dark:text-red-400';
    if (s === 'rest') return 'text-[#5C6470] dark:text-[#9CA3AF]';
    return 'text-orange-600 dark:text-orange-400';
  };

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
              Workout Planner
            </h1>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Schedule upcoming workouts and rest days separately from completed logs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-xl self-start">
          {(
            [
              ['weekly', 'Weekly (Mon–Sun)'],
              ['monthly', 'Monthly'],
              ['custom', 'Custom Range'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setViewMode(key)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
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

      {/* Period Navigator */}
      <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        {viewMode === 'weekly' && (
          <>
            <button
              onClick={() => {
                const d = new Date(`${weekAnchor}T12:00:00Z`);
                d.setUTCDate(d.getUTCDate() - 7);
                setWeekAnchor(d.toISOString().slice(0, 10));
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] text-xs font-medium min-h-[40px] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Previous Week
            </button>
            <div className="text-sm font-semibold">
              {visibleDates[0]} to {visibleDates[visibleDates.length - 1]}
            </div>
            <button
              onClick={() => {
                const d = new Date(`${weekAnchor}T12:00:00Z`);
                d.setUTCDate(d.getUTCDate() + 7);
                setWeekAnchor(d.toISOString().slice(0, 10));
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] text-xs font-medium min-h-[40px] cursor-pointer"
            >
              Next Week <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {viewMode === 'monthly' && (
          <div className="flex items-center justify-between w-full">
            <span className="text-sm font-semibold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-lime-500" />
              Select Month
            </span>
            <input
              type="month"
              value={monthAnchor}
              onChange={(e) => setMonthAnchor(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
            />
          </div>
        )}

        {viewMode === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 w-full">
            <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">Date Range:</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
            />
            <span className="text-xs">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-white dark:bg-[#171A1F] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {visibleDates.map((dateStr) => {
            const dayItems = schedules.filter((s) => s.scheduled_date === dateStr);
            const isToday = dateStr === todayDate;
            const dayLabel = new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            });

            return (
              <div
                key={dateStr}
                className={`bg-white dark:bg-[#171A1F] border rounded-2xl p-3.5 flex flex-col justify-between min-h-[170px] ${
                  isToday
                    ? 'border-lime-500/70'
                    : 'border-[#E2E5E9] dark:border-[#2A2F38]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2.5">
                    <span className="text-xs font-semibold text-[#111315] dark:text-white">
                      {dayLabel}
                    </span>
                    {isToday && (
                      <span className="text-[11px] font-semibold text-lime-700 dark:text-lime-400">
                        Today
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {dayItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#242932] space-y-1.5"
                      >
                        <button
                          onClick={() => openEditSchedule(item)}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className={`text-[11px] font-semibold uppercase tracking-wide ${statusTextClass(item.computedStatus)}`}>
                            {item.computedStatus === 'planned' && dateStr >= todayDate
                              ? 'Upcoming'
                              : item.computedStatus}
                          </div>
                          <div className="text-xs font-bold text-[#111315] dark:text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF] truncate">
                            {item.category}
                            {item.assignedExercises.length > 0
                              ? ` · ${item.assignedExercises.length} ex`
                              : ''}
                          </div>
                        </button>

                        {item.computedStatus !== 'rest' && item.computedStatus !== 'completed' && (
                          <button
                            onClick={() => onStartScheduledWorkout(item)}
                            className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-lime-400/20 hover:bg-lime-400 text-lime-800 dark:text-lime-300 hover:text-[#0F1114] text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Start</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => openCreateForDate(dateStr)}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2E3440] text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:border-lime-400 hover:text-lime-600 dark:hover:text-lime-400 min-h-[36px] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Plan</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Plan or Edit Workout Date */}
      {modalDate && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-md bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">
                {editingSchedule ? 'Edit Planned Day' : 'Schedule Workout'}
              </h3>
              <button type="button" onClick={() => setModalDate(null)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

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

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Scheduled Date (Move to change date)
              </label>
              <input
                type="date"
                value={planMoveDate}
                onChange={(e) => setPlanMoveDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                required
              />
            </div>

            {planStatus === 'planned' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Assign Workout Template
                  </label>
                  <select
                    value={planDayId}
                    onChange={(e) => {
                      setPlanDayId(e.target.value);
                      const found = allDays.find((d) => d.id === e.target.value);
                      if (found) setPlanTitle(found.name);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                  >
                    <option value="">Custom Workout Title</option>
                    {allDays.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                    required
                  />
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
                  className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
                >
                  Save Plan
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
