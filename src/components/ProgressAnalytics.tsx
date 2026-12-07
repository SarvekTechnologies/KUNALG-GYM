'use client';

import React, { useEffect, useState } from 'react';
import { Award, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import type { Exercise, ExerciseProgressPoint, ExerciseProgressResponse, PersonalRecord } from '../types';

interface ProgressAnalyticsProps {
  exercises: Exercise[];
  personalRecords: PersonalRecord[];
  weeklyFrequency: Array<{ session_date: string; sessions_count: number; total_duration: number }>;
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

  if (points.length === 0) {
    return (
      <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
        <div className="text-sm font-semibold mb-2">{title}</div>
        <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No data points yet.</p>
      </div>
    );
  }

  const width = 480;
  const height = 180;
  const padX = 28;
  const padY = 22;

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
  const activePoint = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">{title}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-0.5">
            {activePoint.value} {unit}
          </div>
        </div>
        <div className="text-right text-xs text-[#5C6470] dark:text-[#9CA3AF]">
          <div>{activePoint.label}</div>
          <div className="truncate max-w-[140px]">{activePoint.sub}</div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label={title}
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="currentColor"
          className="text-[#E2E5E9] dark:text-[#2A2F38]"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="currentColor"
          className="text-[#E2E5E9] dark:text-[#2A2F38]"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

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

        {coords.map((c, idx) => (
          <g
            key={`${c.label}_${idx}`}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={() => setHoverIdx(idx)}
            className="cursor-pointer"
          >
            <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIdx === idx || (hoverIdx === null && idx === coords.length - 1) ? 5.5 : 3.5}
              fill={accentColor}
            />
          </g>
        ))}
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9CA3AF] mt-1">
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
};

export const ProgressAnalytics: React.FC<ProgressAnalyticsProps> = ({
  exercises,
  personalRecords,
  weeklyFrequency,
  onNotify,
}) => {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(() => {
    const withHistory = exercises.find((e) => e.completedSessionsCount > 0);
    return withHistory?.id || exercises[0]?.id || '';
  });
  const [data, setData] = useState<ExerciseProgressResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedExerciseId) return;
    setLoading(true);
    api
      .get<ExerciseProgressResponse>(`/progress/${selectedExerciseId}`)
      .then(setData)
      .catch((err) => onNotify(err.message || 'Could not load exercise progress', 'error'))
      .finally(() => setLoading(false));
  }, [selectedExerciseId]);

  const points: ExerciseProgressPoint[] = data?.historyPoints || [];
  const firstWeight = points[0]?.maxWeight ?? 0;
  const latestWeight = points[points.length - 1]?.maxWeight ?? 0;
  const strengthDelta = Math.round((latestWeight - firstWeight) * 100) / 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
            Progress &amp; Analytics
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Individual exercise progression — strictly isolated by permanent exercise ID.
          </p>
        </div>

        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          aria-label="Select exercise for analytics"
          className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm font-semibold min-h-[44px]"
        >
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name} ({ex.completedSessionsCount} sessions)
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] animate-pulse" />
      ) : data && points.length > 0 ? (
        <>
          {/* Exercise Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Max Weight PR</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">
                {data.personalRecord ? `${data.personalRecord.max_weight} kg` : '—'}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {data.personalRecord ? `${data.personalRecord.reps_at_max_weight} reps` : ''}
              </div>
            </div>

            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Strength Change</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-lime-700 dark:text-lime-400 mt-1">
                {strengthDelta > 0 ? `+${strengthDelta}` : strengthDelta} kg
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                {firstWeight} kg → {latestWeight} kg
              </div>
            </div>

            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Estimated 1RM</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#111315] dark:text-white mt-1">
                {data.personalRecord ? `${data.personalRecord.estimated_1rm} kg` : '—'}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">Epley estimate</div>
            </div>

            <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-4">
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
              title="Total Reps Performed"
              unit="reps"
              accentColor="#FB923C"
              points={points.map((p) => ({
                label: p.date,
                value: p.totalReps,
                sub: `Max set: ${p.maxReps} reps`,
              }))}
            />
            <InteractiveMetricChart
              title="Total Sets Completed"
              unit="sets"
              accentColor="#38BDF8"
              points={points.map((p) => ({
                label: p.date,
                value: p.totalSets,
                sub: p.workoutDayName,
              }))}
            />
            <InteractiveMetricChart
              title="Exercise Volume (Additional Metric)"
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
          <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
            <h3 className="font-display text-xl font-bold mb-4">
              {data.exercise.name} — Session-by-Session Breakdown
            </h3>
            <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
              {[...points].reverse().map((p) => (
                <div key={p.sessionId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">
                      {p.date} · {p.workoutDayName}
                    </div>
                    <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                      {p.sets.map((s) => `Set ${s.set_number}: ${s.weight ?? 0} kg × ${s.reps ?? 0}`).join('  |  ')}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs font-semibold text-lime-700 dark:text-lime-400 whitespace-nowrap shrink-0">
                    Top: {p.maxWeight} kg · {p.totalSets} sets · {p.totalReps} reps
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-10 text-center">
          <TrendingUp className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            No completed sessions recorded for {data?.exercise.name || 'this exercise'} yet. Complete a workout to see progression charts.
          </p>
        </div>
      )}

      {/* Overall Workout Frequency + All Personal Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
          <h3 className="font-display text-xl font-bold mb-3">Workout Frequency</h3>
          {weeklyFrequency.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {[...weeklyFrequency].reverse().slice(0, 14).map((f) => (
                <div key={f.session_date} className="flex items-center justify-between text-xs py-1.5 border-b border-[#E2E5E9] dark:border-[#242932]">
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

        <section className="lg:col-span-7 bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Award className="w-4 h-4 text-orange-500" />
            <h3 className="font-display text-xl font-bold">All Personal Records</h3>
          </div>
          {personalRecords.length > 0 ? (
            <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
              {personalRecords.map((pr) => (
                <div key={pr.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-semibold">{pr.exercise_name}</div>
                    <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                      Achieved {pr.achieved_at.slice(0, 10)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-bold text-orange-600 dark:text-orange-400">
                      {pr.max_weight} kg × {pr.reps_at_max_weight}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">
                      Est 1RM: {pr.estimated_1rm} kg
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">No personal records yet.</p>
          )}
        </section>
      </div>
    </div>
  );
};
