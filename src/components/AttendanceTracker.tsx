'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Flame, X } from 'lucide-react';
import { api } from '../lib/api';
import type { AttendanceRecord, AttendanceResponse, ScheduleItem } from '../types';

interface AttendanceTrackerProps {
  attendance: AttendanceResponse | null;
  schedules: ScheduleItem[];
  todayDate: string;
  onRefresh: () => Promise<void>;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export const AttendanceTracker: React.FC<AttendanceTrackerProps> = ({
  attendance,
  schedules,
  todayDate,
  onRefresh,
  onBack,
  onNotify,
}) => {
  const [monthStr, setMonthStr] = useState(todayDate.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [status, setStatus] = useState<'present' | 'rest' | 'missed'>('present');
  const [arrival, setArrival] = useState('');
  const [departure, setDeparture] = useState('');
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [shiftPlannerOnMissed, setShiftPlannerOnMissed] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const recordsMap = useMemo(
    () => new Map<string, AttendanceRecord>((attendance?.records || []).map((r) => [r.date, r])),
    [attendance]
  );

  const openDateEditor = (date: string) => {
    const existing = recordsMap.get(date);
    setSelectedDate(date);
    setStatus(existing?.status || 'present');
    setArrival(existing?.arrival_time || '');
    setDeparture(existing?.departure_time || '');
    setDuration(existing?.duration_minutes ? String(existing.duration_minutes) : '');
    setNotes(existing?.notes || '');
    setShiftPlannerOnMissed(
      schedules.some((s) => s.scheduled_date === date && s.status === 'planned')
    );
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await api.put(`/attendance/${selectedDate}`, {
        status,
        arrival_time: arrival,
        departure_time: departure,
        duration_minutes: duration ? Number(duration) : null,
        notes,
      });

      const hasPlannedOnDate = schedules.some(
        (s) => s.scheduled_date === selectedDate && s.status === 'planned'
      );
      let shifted = false;
      if (status === 'missed' && shiftPlannerOnMissed && hasPlannedOnDate) {
        await api.post('/schedules/shift', {
          action: 'mark_absent',
          date: selectedDate,
          sync_attendance: false,
        });
        shifted = true;
      }

      setSelectedDate(null);
      await onRefresh();
      onNotify(
        shifted
          ? `Marked ${selectedDate} missed & shifted workout planner +1 day`
          : `Saved attendance for ${selectedDate}`
      );
    } catch (err: any) {
      onNotify(err.message || 'Could not save attendance', 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleUntickAttendance = async (date: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await api.delete(`/attendance/${date}`);
      setSelectedDate(null);
      await onRefresh();
      onNotify(`Removed attendance mark for ${date}. Workout history untouched.`);
    } catch (err: any) {
      onNotify(err.message || 'Could not remove attendance', 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleQuickToggle = async (date: string) => {
    const existing = recordsMap.get(date);
    if (existing?.status === 'present') {
      await handleUntickAttendance(date);
    } else {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        await api.put(`/attendance/${date}`, { status: 'present' });
        await onRefresh();
        onNotify(`Marked present for ${date}`);
      } catch (err: any) {
        onNotify(err.message || 'Could not update attendance', 'error');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Mon = 0
  const monthDates = Array.from(
    { length: daysInMonth },
    (_, i) => `${monthStr}-${String(i + 1).padStart(2, '0')}`
  );

  const monthPresentCount = monthDates.filter((d) => recordsMap.get(d)?.status === 'present').length;
  const completedDays = (attendance?.records || []).filter((r) => r.status === 'present');
  const missedDays = (attendance?.records || []).filter((r) => r.status === 'missed');
  const restDays = (attendance?.records || []).filter((r) => r.status === 'rest');
  const upcomingDays = schedules.filter((s) => s.computedStatus === 'planned' && s.scheduled_date >= todayDate);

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
              Gym Attendance
            </h1>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              Tick or untick any date manually. Independent from workout session history.
            </p>
          </div>
        </div>

        <button
          onClick={() => handleQuickToggle(todayDate)}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer ${
            recordsMap.get(todayDate)?.status === 'present'
              ? 'bg-lime-400 text-[#0F1114]'
              : 'bg-[#171A1F] dark:bg-lime-400 text-white dark:text-[#0F1114]'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>
            {recordsMap.get(todayDate)?.status === 'present'
              ? 'Today Present (Tap to Untick)'
              : 'Mark Today Present'}
          </span>
        </button>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Total Gym Visits</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {attendance?.stats.totalVisits ?? 0}
          </div>
        </div>
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Current Streak</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 flex items-center gap-1">
            <span>{attendance?.stats.currentStreak ?? 0}d</span>
            <Flame className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Longest Streak</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {attendance?.stats.longestStreak ?? 0}d
          </div>
        </div>
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">This Month</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-lime-700 dark:text-lime-400 mt-1">
            {monthPresentCount} days
          </div>
        </div>
      </div>

      {/* Monthly Attendance Calendar */}
      <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-3.5 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold">Monthly Attendance Calendar</h2>
          <input
            type="month"
            value={monthStr}
            onChange={(e) => setMonthStr(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[42px]"
          />
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[11px] sm:text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] mb-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`empty_${i}`} />
          ))}
          {monthDates.map((dateStr) => {
            const rec = recordsMap.get(dateStr);
            const dayNum = Number(dateStr.slice(8, 10));
            const isToday = dateStr === todayDate;
            return (
              <button
                key={dateStr}
                onClick={() => openDateEditor(dateStr)}
                className={`p-1 sm:p-2 rounded-lg sm:rounded-xl border min-h-[48px] sm:min-h-[54px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  rec?.status === 'present'
                    ? 'bg-lime-400/20 border-lime-500 text-[#111315] dark:text-lime-300 font-bold'
                    : rec?.status === 'rest'
                    ? 'bg-[#F1F3F5] dark:bg-[#222730] border-[#D1D5DB] dark:border-[#374151] text-[#5C6470] dark:text-[#D1D5DB]'
                    : rec?.status === 'missed'
                    ? 'bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-400'
                    : isToday
                    ? 'border-orange-500 bg-[#F8F9FA] dark:bg-[#111317]'
                    : 'bg-[#F8F9FA] dark:bg-[#111317] border-[#E2E5E9] dark:border-[#242932]'
                }`}
              >
                <span className="font-mono tabular-nums text-xs">{dayNum}</span>
                <span className="text-[10px] leading-none">
                  {rec?.status === 'present'
                    ? '✓'
                    : rec?.status === 'rest'
                    ? 'Rest'
                    : rec?.status === 'missed'
                    ? '✗'
                    : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Separate Categories Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
          <h3 className="font-display text-xl font-bold mb-3">
            Completed Gym Days ({completedDays.length})
          </h3>
          <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932] max-h-56 overflow-y-auto">
            {completedDays.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold">{r.date}</span>
                  {r.notes && <span className="text-[#5C6470] dark:text-[#9CA3AF] ml-2">· {r.notes}</span>}
                </div>
                <button
                  onClick={() => openDateEditor(r.date)}
                  className="text-lime-700 dark:text-lime-400 font-semibold hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
            ))}
            {completedDays.length === 0 && (
              <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No completed gym visits logged yet.</p>
            )}
          </div>
        </section>

        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold mb-2">
              Missed ({missedDays.length}) · Rest ({restDays.length}) · Upcoming ({upcomingDays.length})
            </h3>
            <div className="space-y-1.5 text-xs">
              {missedDays.slice(0, 5).map((r) => (
                <div key={r.id} className="flex justify-between py-1">
                  <span className="text-red-600 dark:text-red-400 font-mono">Missed · {r.date}</span>
                  <button onClick={() => openDateEditor(r.date)} className="underline cursor-pointer">
                    Edit
                  </button>
                </div>
              ))}
              {restDays.slice(0, 5).map((r) => (
                <div key={r.id} className="flex justify-between py-1">
                  <span className="text-[#5C6470] dark:text-[#9CA3AF] font-mono">Rest Day · {r.date}</span>
                  <button onClick={() => openDateEditor(r.date)} className="underline cursor-pointer">
                    Edit
                  </button>
                </div>
              ))}
              {upcomingDays.slice(0, 5).map((u) => (
                <div key={u.id} className="flex justify-between py-1">
                  <span className="text-orange-600 dark:text-orange-400 font-mono">
                    Upcoming · {u.scheduled_date}
                  </span>
                  <span>{u.title}</span>
                </div>
              ))}
              {missedDays.length === 0 && restDays.length === 0 && upcomingDays.length === 0 && (
                <p className="text-[#5C6470] dark:text-[#9CA3AF]">
                  Tap any calendar date above to mark Present, Rest Day, or Missed.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Modal: Edit Attendance Date */}
      {selectedDate && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveAttendance}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">Attendance · {selectedDate}</h3>
              <button type="button" onClick={() => setSelectedDate(null)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['present', 'Present ✓'],
                  ['rest', 'Rest Day'],
                  ['missed', 'Missed ✗'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`py-2.5 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer ${
                    status === st
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#111315] dark:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {status === 'missed' &&
              schedules.some((s) => s.scheduled_date === selectedDate && s.status === 'planned') && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shiftPlannerOnMissed}
                    onChange={(e) => setShiftPlannerOnMissed(e.target.checked)}
                    className="w-4 h-4 accent-lime-400"
                  />
                  <span>
                    Also shift Workout Planner +1 training day (skips fixed rest days)
                  </span>
                </label>
              )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mb-1">Arrival</label>
                <input
                  type="time"
                  value={arrival}
                  onChange={(e) => setArrival(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mb-1">Departure</label>
                <input
                  type="time"
                  value={departure}
                  onChange={(e) => setDeparture(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#5C6470] dark:text-[#9CA3AF] mb-1">Duration (m)</label>
                <input
                  type="number"
                  min="0"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="60"
                  className="w-full px-2.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs min-h-[40px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Morning session, energy level..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {recordsMap.has(selectedDate) ? (
                <button
                  type="button"
                  onClick={() => handleUntickAttendance(selectedDate)}
                  className="text-xs font-semibold text-red-500 hover:underline min-h-[40px] px-2 cursor-pointer"
                >
                  Untick / Clear
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="px-4 py-2.5 rounded-xl text-sm text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#0F1114] text-sm font-semibold min-h-[44px] cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
