'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Award, Flame, Layers, RefreshCw, TrendingUp, Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { formatVolumeKg, isValidPerformanceSet } from '../lib/performance';
import { queryKeys } from '../lib/query-client';
import type { Exercise, ExerciseProgressPoint, ExerciseProgressResponse, PersonalRecord } from '../types';

interface ProgressAnalyticsProps {
  userId: string;
  exercises: Exercise[];
  personalRecords: PersonalRecord[];
  weeklyFrequency: Array<{ session_date: string; sessions_count: number; total_duration: number }>;
  initialExerciseId?: string | null;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface LineChartCardProps {
  title: string;
  unit: string;
  points: Array<{ label: string; value: number; sub: string }>;
  accentColor: string;
}

const InteractiveMetricChart: React.FC<LineChartCardProps> = ({
  title,
  unit,
  points,
  accentColor,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();

  if (points.length === 0) {
    return (
      <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
        <div className="text-sm font-semibold mb-2">{title}</div>
        <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No data points yet.</p>
      </div>
    );
  }

  const width = 480;
  const height = 180;
  const padX = 24;
  const padY = 20;

  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y =
      points.length === 1
        ? height / 2
        : height - padY - ((p.value - minVal) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x},${height - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(' L ')} L ${coords[coords.length - 1].x},${height - padY} Z`
      : '';
  const activePoint = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">{title}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-0.5">
            {activePoint.value.toLocaleString('en-US')} {unit}
          </div>
        </div>
        <div className="text-right text-xs text-[#5C6470] dark:text-[#9CA3AF]">
          <div className="font-mono">{activePoint.label}</div>
          <div className="truncate max-w-[140px]">{activePoint.sub}</div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="currentColor"
          className="text-[#E2E5E9] dark:text-[#252B36]"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="currentColor"
          className="text-[#E2E5E9] dark:text-[#252B36]"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="currentColor"
          className="text-[#E2E5E9] dark:text-[#252B36]"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke={accentColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padY}
            x2={activePoint.x}
            y2={height - padY}
            stroke={accentColor}
            strokeOpacity="0.3"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
        )}

        {coords.map((c, idx) => {
          const isCurrent = hoverIdx === idx || (hoverIdx === null && idx === coords.length - 1);
          return (
            <g
              key={`${c.label}_${idx}`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(idx)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
              {isCurrent && (
                <circle cx={c.x} cy={c.y} r="9" fill={accentColor} fillOpacity="0.2" />
              )}
              <circle cx={c.x} cy={c.y} r={isCurrent ? 5 : 3.5} fill={accentColor} />
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9CA3AF] mt-1">
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
};

export const ProgressAnalytics: React.FC<ProgressAnalyticsProps> = ({
  userId,
  exercises,
  personalRecords,
  weeklyFrequency,
  initialExerciseId,
}) => {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(() => {
    if (initialExerciseId) return initialExerciseId;
    const withHistory = exercises.find((e) => e.completedSessionsCount > 0);
    return withHistory?.id || exercises[0]?.id || '';
  });
  const lastInitialIdRef = useRef<string | null | undefined>(initialExerciseId);

  useEffect(() => {
    if (initialExerciseId && initialExerciseId !== lastInitialIdRef.current) {
      lastInitialIdRef.current = initialExerciseId;
      setSelectedExerciseId(initialExerciseId);
      return;
    }
    if (!selectedExerciseId && exercises.length > 0) {
      const withHistory = exercises.find((e) => e.completedSessionsCount > 0);
      setSelectedExerciseId(withHistory?.id || exercises[0].id);
    }
  }, [initialExerciseId, exercises, selectedExerciseId]);

  const {
    data = null,
    isLoading: loading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.exerciseProgress(userId, selectedExerciseId),
    queryFn: () => api.get<ExerciseProgressResponse>(`/progress/${selectedExerciseId}`),
    enabled: Boolean(userId && selectedExerciseId),
  });

  const points: ExerciseProgressPoint[] = data?.historyPoints || [];
  const firstWeight = points[0]?.maxWeight ?? 0;
  const latestWeight = points[points.length - 1]?.maxWeight ?? 0;
  const strengthDelta = Math.round((latestWeight - firstWeight) * 100) / 100;
  const validPrs = personalRecords.filter((pr) => pr.reps_at_max_weight > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111315] dark:text-white tracking-tight">
            Progress &amp; Personal Bests
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Track strength curves, volume, estimated 1RM, and all-time Personal Bests per exercise.
          </p>
        </div>

        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          aria-label="Select exercise for analytics"
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] text-base sm:text-sm font-semibold min-h-[44px] sm:max-w-xs"
        >
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name} ({ex.completedSessionsCount} {ex.completedSessionsCount === 1 ? 'session' : 'sessions'})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-56 rounded-2xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : isError ? (
        <div className="bg-white dark:bg-[#13171E] border border-red-500/30 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            {(error as Error)?.message || 'Could not load exercise analytics.'}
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
      ) : data && points.length > 0 ? (
        <>
          {/* Exercise Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#13171E] border border-amber-500/35 rounded-2xl p-4">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> Personal Best
              </div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 whitespace-nowrap">
                {data.personalRecord && data.personalRecord.reps_at_max_weight > 0
                  ? `${data.personalRecord.max_weight} kg × ${data.personalRecord.reps_at_max_weight}`
                  : '—'}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {data.personalRecord ? `Max reps: ${data.personalRecord.max_reps}` : ''}
              </div>
            </div>

            <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Strength Change</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-lime-700 dark:text-lime-400 mt-1">
                {strengthDelta > 0 ? `+${strengthDelta}` : strengthDelta} kg
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {firstWeight} kg → {latestWeight} kg
              </div>
            </div>

            <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Estimated 1RM</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-1">
                {data.personalRecord && data.personalRecord.estimated_1rm > 0
                  ? `${data.personalRecord.estimated_1rm} kg`
                  : '—'}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">Epley formula</div>
            </div>

            <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Logged Sessions</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-1">
                {points.length}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {data.exercise.muscle_group}
              </div>
            </div>
          </div>

          {/* 4 Separate Single-Exercise Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <InteractiveMetricChart
              title="Maximum Weight Lifted"
              unit="kg"
              accentColor="#A3E635"
              points={points.map((p) => ({
                label: p.date,
                value: p.maxWeight,
                sub: p.workoutDayName,
              }))}
            />
            <InteractiveMetricChart
              title="Estimated 1RM Progression"
              unit="kg"
              accentColor="#F59E0B"
              points={points.map((p) => ({
                label: p.date,
                value: p.estimated1RM,
                sub: p.workoutDayName,
              }))}
            />
            <InteractiveMetricChart
              title="Total Reps Performed"
              unit="reps"
              accentColor="#38BDF8"
              points={points.map((p) => ({
                label: p.date,
                value: p.totalReps,
                sub: `Best set: ${p.maxReps} reps`,
              }))}
            />
            <InteractiveMetricChart
              title="Session Volume"
              unit="kg"
              accentColor="#C084FC"
              points={points.map((p) => ({
                label: p.date,
                value: p.totalVolume,
                sub: `${p.totalSets} sets`,
              }))}
            />
          </div>

          {/* Session-by-session breakdown table */}
          <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
            <h3 className="font-display text-xl font-bold mb-4">
              {data.exercise.name} — Session-by-Session Breakdown
            </h3>
            <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
              {[...points].reverse().map((p) => {
                const hasPr = p.sets.some((s) => s.is_pr === 1 && isValidPerformanceSet(s));
                return (
                  <div key={p.sessionId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <span>
                          {p.date} · {p.workoutDayName}
                        </span>
                        {hasPr && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <Award className="w-3 h-3" /> PR
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {p.sets.map((s) => {
                          const isPr = s.is_pr === 1 && isValidPerformanceSet(s);
                          return (
                            <span
                              key={s.set_number}
                              className={`px-2 py-0.5 rounded-md font-mono ${
                                isPr
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 font-bold'
                                  : 'bg-[#F8F9FA] dark:bg-[#0E1116] text-[#5C6470] dark:text-[#9CA3AF]'
                              }`}
                            >
                              S{s.set_number}: {s.weight ?? 0}kg×{s.reps ?? 0}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-lime-700 dark:text-lime-400 whitespace-nowrap shrink-0">
                      Top: {p.maxWeight} kg · {p.totalSets} sets · {formatVolumeKg(p.totalVolume)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-10 text-center">
          <TrendingUp className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            No completed sessions recorded for {data?.exercise.name || 'this exercise'} yet. Complete a workout to see progression charts.
          </p>
        </div>
      )}

      {/* Overall Workout Frequency + All Personal Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-lime-500" />
            <h3 className="font-display text-xl font-bold">Workout Frequency</h3>
          </div>
          {weeklyFrequency.length > 0 ? (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {[...weeklyFrequency].reverse().slice(0, 14).map((f) => (
                <div
                  key={f.session_date}
                  className="flex items-center justify-between text-xs py-2 border-b border-[#E2E5E9] dark:border-[#212630]"
                >
                  <span className="font-mono tabular-nums">{f.session_date}</span>
                  <span className="font-semibold text-lime-700 dark:text-lime-400">
                    {f.sessions_count} session(s) · {Math.round(f.total_duration / 60)}m
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No workout dates logged yet.</p>
          )}
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h3 className="font-display text-xl font-bold">All Personal Bests</h3>
            </div>
            <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Click to inspect</span>
          </div>
          {validPrs.length > 0 ? (
            <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630] max-h-72 overflow-y-auto">
              {validPrs.map((pr) => {
                const isSelected = pr.exercise_id === selectedExerciseId;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setSelectedExerciseId(pr.exercise_id)}
                    className={`w-full py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-3 text-sm text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/10'
                        : 'hover:bg-[#F8F9FA] dark:hover:bg-[#0E1116]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{pr.exercise_name}</span>
                        {isSelected && (
                          <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                        Achieved {pr.achieved_at.slice(0, 10)}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="font-bold text-amber-600 dark:text-amber-400">
                        {pr.max_weight} kg × {pr.reps_at_max_weight}
                      </div>
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                        Est 1RM: {pr.estimated_1rm} kg
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No personal records yet.</p>
          )}
        </section>
      </div>
    </div>
  );
};
