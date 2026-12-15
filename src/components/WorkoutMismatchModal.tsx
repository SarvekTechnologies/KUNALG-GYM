'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Replace,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { ReschedulePreviewDay, WorkoutMismatchInfo } from '@/types';

type ResolutionMode = 'keep_planned' | 'replace_today' | 'reschedule_plan' | 'delete_planned';
type RescheduleStrategy = 'smart_absorb' | 'shift_all';

interface ResolveResponse {
  applied: boolean;
  preview: boolean;
  mode: ResolutionMode;
  rescheduleStrategy: RescheduleStrategy;
  absorbedScheduleDate: string | null;
  absorbedScheduleTitle: string | null;
  shiftedToDate: string | null;
  affectedCount: number;
  previewDays: ReschedulePreviewDay[];
}

interface WorkoutMismatchModalProps {
  mismatch: WorkoutMismatchInfo;
  onResolved: (result: {
    mode: ResolutionMode;
    message: string;
    startPlannedAfter?: boolean;
  }) => Promise<void> | void;
  onClose: () => void;
}

export const WorkoutMismatchModal: React.FC<WorkoutMismatchModalProps> = ({
  mismatch,
  onResolved,
  onClose,
}) => {
  const [step, setStep] = useState<'choose' | 'preview'>('choose');
  const [selectedMode, setSelectedMode] = useState<ResolutionMode>('reschedule_plan');
  const [strategy, setStrategy] = useState<RescheduleStrategy>(
    mismatch.matchingUpcomingSchedule ? 'smart_absorb' : 'shift_all'
  );
  const [previewData, setPreviewData] = useState<ResolveResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPreview = async (modeToPreview: ResolutionMode, strategyToUse: RescheduleStrategy) => {
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const res = await api.post<ResolveResponse>('/schedules/resolve-mismatch', {
        scheduleId: mismatch.scheduleId,
        sessionId: mismatch.performedSessionId,
        mode: modeToPreview,
        rescheduleStrategy: strategyToUse,
        preview: true,
      });
      setPreviewData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate schedule preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (step === 'preview') {
      loadPreview(selectedMode, strategy);
    }
  }, [step, selectedMode, strategy]);

  const handleOpenPreview = (modeToPreview: ResolutionMode) => {
    setSelectedMode(modeToPreview);
    setStep('preview');
  };

  const handleApplyOption = async (
    modeToApply: ResolutionMode,
    startPlannedAfter = false
  ) => {
    if (applying) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      const res = await api.post<ResolveResponse>('/schedules/resolve-mismatch', {
        scheduleId: mismatch.scheduleId,
        sessionId: mismatch.performedSessionId,
        mode: modeToApply,
        rescheduleStrategy: strategy,
        preview: false,
      });

      const msg =
        modeToApply === 'keep_planned'
          ? startPlannedAfter
            ? `Saved ${mismatch.performedTitle} and launching today's scheduled ${mismatch.plannedTitle}.`
            : `Saved ${mismatch.performedTitle}. Today's scheduled ${mismatch.plannedTitle} remains ready.`
          : modeToApply === 'replace_today'
            ? `Updated today's plan to ${mismatch.performedTitle} and marked completed.`
            : modeToApply === 'reschedule_plan'
              ? `Rescheduled ${mismatch.plannedTitle} to ${res.shiftedToDate || 'next available day'} and preserved your rest days.`
              : `Removed today's planned ${mismatch.plannedTitle}. Your ${mismatch.performedTitle} history is preserved.`;

      await onResolved({ mode: modeToApply, message: msg, startPlannedAfter });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update schedule. Please retry.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mismatch-dialog-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E5E9] dark:border-[#212630] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            </div>
            <div className="min-w-0">
              <h2
                id="mismatch-dialog-title"
                className="font-display text-xl sm:text-2xl font-bold text-[#111315] dark:text-white leading-tight"
              >
                Today&apos;s workout differs from your scheduled routine. What would you like to do?
              </h2>
              <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-1">
                Your completed workout &ldquo;{mismatch.performedTitle}&rdquo; is already safely saved in Workout History.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mismatch dialog"
            className="p-2 rounded-lg text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* Scheduled vs Performed Comparison Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6470] dark:text-[#9CA3AF]">
                Scheduled Today ({mismatch.scheduledDate})
              </div>
              <div className="text-sm font-bold text-[#111315] dark:text-white mt-1 truncate">
                {mismatch.plannedTitle}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {mismatch.plannedCategory} · {mismatch.plannedExerciseCount} exercises
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-lime-400/10 border border-lime-500/35">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-lime-700 dark:text-lime-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Actually Performed
              </div>
              <div className="text-sm font-bold text-[#111315] dark:text-white mt-1 truncate">
                {mismatch.performedTitle}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#D1D5DB] mt-0.5">
                {mismatch.performedCategory} · {mismatch.performedExerciseIds.length} exercises logged
              </div>
            </div>
          </div>

          {mismatch.matchingUpcomingSchedule && (
            <div className="px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-700 dark:text-sky-300">
              Smart detection: <strong>{mismatch.matchingUpcomingSchedule.title}</strong> is also planned on{' '}
              <strong>{mismatch.matchingUpcomingSchedule.scheduled_date}</strong>. Rescheduling can automatically swap and keep the rest of your week unchanged.
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-600 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              {step === 'preview' && (
                <button
                  type="button"
                  onClick={() => loadPreview(selectedMode, strategy)}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {step === 'choose' ? (
            <div className="space-y-2.5">
              {/* Option A */}
              <div className="p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-lime-700 dark:text-lime-400">
                      Option A
                    </div>
                    <div className="text-sm font-bold text-[#111315] dark:text-white">
                      Complete today&apos;s scheduled workout ({mismatch.plannedTitle})
                    </div>
                    <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                      Keep {mismatch.plannedTitle} scheduled for today while preserving {mismatch.performedTitle} in history.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => handleApplyOption('keep_planned', true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-xs font-bold min-h-[38px] cursor-pointer disabled:opacity-60"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start {mismatch.plannedTitle} Now</span>
                  </button>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => handleApplyOption('keep_planned', false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#171B23] border border-[#E2E5E9] dark:border-[#2B323F] text-xs font-semibold min-h-[38px] cursor-pointer disabled:opacity-60"
                  >
                    <span>Keep Scheduled for Later Today</span>
                  </button>
                </div>
              </div>

              {/* Option B */}
              <button
                type="button"
                disabled={applying}
                onClick={() => handleOpenPreview('replace_today')}
                className="w-full p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] hover:border-lime-500/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-sky-600 dark:text-sky-400">Option B</div>
                  <div className="text-sm font-bold text-[#111315] dark:text-white">
                    Replace today&apos;s workout with the workout I actually performed
                  </div>
                  <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                    Update today&apos;s slot to {mismatch.performedTitle} (completed). Upcoming days remain untouched.
                  </p>
                </div>
                <Replace className="w-4 h-4 text-[#9CA3AF] shrink-0" />
              </button>

              {/* Option C */}
              <button
                type="button"
                disabled={applying}
                onClick={() => handleOpenPreview('reschedule_plan')}
                className="w-full p-3.5 rounded-xl bg-lime-400/10 border border-lime-500/45 hover:border-lime-400 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-lime-700 dark:text-lime-400">
                    Option C · Recommended
                  </div>
                  <div className="text-sm font-bold text-[#111315] dark:text-white">
                    Reschedule the remaining workout plan
                  </div>
                  <p className="text-xs text-[#5C6470] dark:text-[#D1D5DB] mt-0.5">
                    Move {mismatch.plannedTitle} to the next available training day, adjust upcoming days, preserve rest days &amp; history, and preview before applying.
                  </p>
                </div>
                <Calendar className="w-4 h-4 text-lime-600 dark:text-lime-400 shrink-0" />
              </button>

              {/* Option D */}
              <button
                type="button"
                disabled={applying}
                onClick={() => handleOpenPreview('delete_planned')}
                className="w-full p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934] hover:border-red-500/50 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-red-600 dark:text-red-400">Option D</div>
                  <div className="text-sm font-bold text-[#111315] dark:text-white">
                    Delete today&apos;s planned workout
                  </div>
                  <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                    Remove today&apos;s unperformed {mismatch.plannedTitle} plan. Your completed {mismatch.performedTitle} workout stays in history.
                  </p>
                </div>
                <Trash2 className="w-4 h-4 text-red-500 shrink-0" />
              </button>
            </div>
          ) : (
            /* Step 2: Schedule Preview before Confirming */
            <div className="space-y-4">
              {selectedMode === 'reschedule_plan' && mismatch.matchingUpcomingSchedule && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F3F5] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#232934]">
                  <button
                    type="button"
                    onClick={() => setStrategy('smart_absorb')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left cursor-pointer transition-colors ${
                      strategy === 'smart_absorb'
                        ? 'bg-white dark:bg-[#1E242E] text-lime-700 dark:text-lime-400 shadow-sm'
                        : 'text-[#5C6470] dark:text-[#9CA3AF]'
                    }`}
                  >
                    <div>Smart Swap (Recommended)</div>
                    <div className="text-[10px] font-normal opacity-80">
                      Absorbs upcoming {mismatch.matchingUpcomingSchedule.title} on{' '}
                      {mismatch.matchingUpcomingSchedule.scheduled_date.slice(5)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategy('shift_all')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left cursor-pointer transition-colors ${
                      strategy === 'shift_all'
                        ? 'bg-white dark:bg-[#1E242E] text-lime-700 dark:text-lime-400 shadow-sm'
                        : 'text-[#5C6470] dark:text-[#9CA3AF]'
                    }`}
                  >
                    <div>Shift All Upcoming +1 Day</div>
                    <div className="text-[10px] font-normal opacity-80">
                      Keeps every upcoming workout &amp; shifts forward
                    </div>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6470] dark:text-[#9CA3AF]">
                  Updated Schedule Preview
                </h3>
                {previewData?.shiftedToDate && (
                  <span className="text-xs font-semibold text-lime-700 dark:text-lime-400">
                    {mismatch.plannedTitle} → {previewData.shiftedToDate}
                  </span>
                )}
              </div>

              {loadingPreview ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Calculating schedule adjustments...</span>
                </div>
              ) : previewData && previewData.previewDays.length > 0 ? (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {previewData.previewDays.map((day) => (
                    <div
                      key={day.date}
                      className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        day.isRestDay
                          ? 'bg-[#F8F9FA] dark:bg-[#0E1116] border-[#E2E5E9] dark:border-[#212630]'
                          : day.changed
                            ? 'bg-lime-400/10 border-lime-500/40'
                            : 'bg-white dark:bg-[#161B23] border-[#E2E5E9] dark:border-[#252B36]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-[#111315] dark:text-white shrink-0">
                          {day.weekdayShort} {day.date.slice(5)}
                        </span>
                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[#5C6470] dark:text-[#9CA3AF] line-through decoration-1">
                            {day.changed ? day.before.title : ''}
                          </span>
                          {day.changed && (
                            <ArrowRight className="w-3 h-3 text-lime-600 dark:text-lime-400 shrink-0" />
                          )}
                          <span
                            className={`font-bold truncate ${
                              day.after.status === 'completed'
                                ? 'text-lime-700 dark:text-lime-400'
                                : day.after.status === 'rest'
                                  ? 'text-[#5C6470] dark:text-[#9CA3AF]'
                                  : 'text-[#111315] dark:text-white'
                            }`}
                          >
                            {day.after.title}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {day.after.changeNote && (
                          <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#0E1116] text-[10px] font-semibold text-lime-700 dark:text-lime-300 border border-lime-500/30">
                            {day.after.changeNote}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            day.after.status === 'completed'
                              ? 'bg-lime-400 text-[#0B0D10]'
                              : day.after.status === 'rest'
                                ? 'bg-[#E9ECEF] dark:bg-[#222730] text-[#5C6470] dark:text-[#9CA3AF]'
                                : day.after.status === 'none'
                                  ? 'bg-[#F1F3F5] dark:bg-[#1C2129] text-[#9CA3AF]'
                                  : 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {day.after.status === 'none' ? 'Removed' : day.after.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2E5E9] dark:border-[#212630] flex flex-wrap items-center justify-between gap-2 bg-[#F8F9FA] dark:bg-[#0E1116]">
          {step === 'preview' ? (
            <>
              <button
                type="button"
                disabled={applying}
                onClick={() => {
                  setStep('choose');
                  setErrorMsg(null);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white min-h-[42px] cursor-pointer"
              >
                Back to Options
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={applying}
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] min-h-[42px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={applying || loadingPreview}
                  onClick={() => handleApplyOption(selectedMode)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-60 text-[#0B0D10] text-xs font-bold min-h-[42px] cursor-pointer"
                >
                  {applying ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {applying
                      ? 'Applying...'
                      : selectedMode === 'delete_planned'
                        ? 'Confirm Delete'
                        : selectedMode === 'replace_today'
                          ? 'Confirm Replace'
                          : 'Confirm & Apply Schedule'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                Completed history is always preserved.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white min-h-[40px] cursor-pointer"
              >
                Decide Later
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
