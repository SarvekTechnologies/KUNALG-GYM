'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  Check,
  CheckCircle2,
  Clock,
  CloudOff,
  Copy,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { analyzeProgressiveOverload } from '../lib/overload';
import {
  doesSetBeatRecord,
  estimateOneRepMax,
  getBestWorkingSet,
  isValidPerformanceSet,
} from '../lib/performance';
import { playFeedbackTone } from '../lib/sound';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import type {
  ComparisonMode,
  Exercise,
  ExerciseSet,
  FinishWorkoutResponse,
  SessionExercise,
  UserSettings,
  WorkoutSession,
} from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface ActiveWorkoutModeProps {
  session: WorkoutSession;
  allExercises: Exercise[];
  plannedTodayExercises?: Array<{ id: string; name: string; muscle_group: string; category: string }>;
  settings: UserSettings;
  onSessionChange: (updated: WorkoutSession) => void;
  onFinished: (result: FinishWorkoutResponse) => Promise<void> | void;
  onDiscarded: () => void;
  onMinimize: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

type SaveStatus = 'saved' | 'saving' | 'error';

function formatTimer(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ActiveWorkoutMode: React.FC<ActiveWorkoutModeProps> = ({
  session,
  allExercises,
  plannedTodayExercises = [],
  settings,
  onSessionChange,
  onFinished,
  onDiscarded,
  onMinimize,
  onNotify,
}) => {
  const draftStorageKey = `kunal_gym_active_draft_${session.id}`;
  const timerStorageKey = `kunal_gym_timer_${session.id}`;

  const [selectedExIndex, setSelectedExIndex] = useState(0);
  const [timerPaused, setTimerPaused] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem(timerStorageKey);
      if (raw) return Boolean(JSON.parse(raw).paused);
    } catch {
      // ignore
    }
    return false;
  });

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(timerStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { elapsed?: number; paused?: boolean; lastAt?: number };
          const baseElapsed = Math.max(session.duration_seconds || 0, parsed.elapsed || 0);
          if (!parsed.paused && parsed.lastAt) {
            const gapSec = Math.floor((Date.now() - parsed.lastAt) / 1000);
            // Count short phone-lock gaps (< 2h), never inflate overnight gaps (12h+)
            if (gapSec > 0 && gapSec < 7200) {
              return baseElapsed + gapSec;
            }
          }
          return baseElapsed;
        }
      } catch {
        // ignore
      }
    }
    const startMs = new Date(session.started_at).getTime();
    const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    if (diff < 10800) {
      return Math.max(session.duration_seconds || 0, diff);
    }
    return session.duration_seconds || 0;
  });

  const [editingDuration, setEditingDuration] = useState(false);
  const [durationMinutesDraft, setDurationMinutesDraft] = useState<number | null>(null);

  // Rest Timer
  const [restTotal, setRestTotal] = useState<number>(90);
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restRunning, setRestRunning] = useState(false);

  // Overload comparison mode
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('combined');

  // Add Exercise Modal inside active session
  const [showAddEx, setShowAddEx] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const debouncedAddSearch = useDebouncedValue(addSearch, 200);
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Notes & title drafts
  const [dayNameDraft, setDayNameDraft] = useState(session.workout_day_name);
  const [sessionNotes, setSessionNotes] = useState(session.notes || '');
  const [exNotesDraft, setExNotesDraft] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  // Synchronous ref to avoid stale closures on rapid typing
  const sessionRef = useRef<WorkoutSession>(session);
  sessionRef.current = session;
  const elapsedRef = useRef(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;
  const dayNameRef = useRef(dayNameDraft);
  dayNameRef.current = dayNameDraft;
  const sessionNotesRef = useRef(sessionNotes);
  sessionNotesRef.current = sessionNotes;

  // Per-set coalesced save queues (prevents keystroke race conditions!)
  const dirtySetsRef = useRef<Map<string, { seId: string; setId: string }>>(new Map());
  const setTimersRef = useRef<Map<string, number>>(new Map());
  const inFlightSetSavesRef = useRef<Map<string, Promise<void>>>(new Map());
  const dirtyExNotesRef = useRef<Map<string, string>>(new Map());
  const exNoteTimersRef = useRef<Map<string, number>>(new Map());
  const sessionMetaTimerRef = useRef<number | null>(null);
  const dirtySessionMetaRef = useRef(false);

  const currentExercise: SessionExercise | undefined =
    session.exercises[selectedExIndex] || session.exercises[0];

  const writeLocalDraft = useCallback(
    (nextSession: WorkoutSession) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            updatedAt: Date.now(),
            workout_day_name: dayNameRef.current,
            notes: sessionNotesRef.current,
            duration_seconds: elapsedRef.current,
            dirtySetIds: Array.from(dirtySetsRef.current.keys()),
            dirtyExNotes: Array.from(dirtyExNotesRef.current.keys()),
            dirtyMeta: dirtySessionMetaRef.current,
            exercises: nextSession.exercises.map((ex) => ({
              id: ex.id,
              notes: ex.notes,
              sets: ex.sets.map((s) => ({
                id: s.id,
                weight: s.weight,
                reps: s.reps,
                completed: s.completed,
              })),
            })),
          })
        );
      } catch {
        // ignore quota errors
      }
    },
    [draftStorageKey]
  );

  // Recover unsaved local draft changes on mount if browser crashed offline
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        workout_day_name?: string;
        notes?: string;
        dirtySetIds?: string[];
        dirtyExNotes?: string[];
        dirtyMeta?: boolean;
        exercises?: Array<{ id: string; notes?: string; sets?: Array<{ id: string; weight: number | null; reps: number | null; completed: number }> }>;
      };
      if (!Array.isArray(draft.exercises)) return;

      const dirtySetSet = new Set(Array.isArray(draft.dirtySetIds) ? draft.dirtySetIds : []);
      const dirtyExNoteSet = new Set(Array.isArray(draft.dirtyExNotes) ? draft.dirtyExNotes : []);
      const draftExMap = new Map(draft.exercises.map((e) => [e.id, e]));
      let changed = false;
      const toSyncSets: Array<{ setId: string; weight: number | null; reps: number | null; completed: boolean }> = [];
      const toSyncNotes: Array<{ seId: string; notes: string }> = [];

      const mergedExercises = sessionRef.current.exercises.map((ex) => {
        const dEx = draftExMap.get(ex.id);
        if (!dEx) return ex;
        const dSetMap = new Map((dEx.sets || []).map((s) => [s.id, s]));
        let nextNotes = ex.notes;
        if (dirtyExNoteSet.has(ex.id) && typeof dEx.notes === 'string' && dEx.notes !== ex.notes) {
          nextNotes = dEx.notes;
          changed = true;
          toSyncNotes.push({ seId: ex.id, notes: dEx.notes });
        }
        const nextSets = ex.sets.map((st) => {
          const ds = dSetMap.get(st.id);
          if (!ds) return st;
          const serverEmpty = st.weight === null && st.reps === null && st.completed === 0;
          const draftHasValues = ds.weight !== null || ds.reps !== null || ds.completed === 1;
          const wasDirty = dirtySetSet.has(st.id);
          if (
            (wasDirty &&
              (ds.weight !== st.weight || ds.reps !== st.reps || Boolean(ds.completed) !== Boolean(st.completed))) ||
            (serverEmpty && draftHasValues)
          ) {
            changed = true;
            toSyncSets.push({
              setId: st.id,
              weight: ds.weight,
              reps: ds.reps,
              completed: Boolean(ds.completed),
            });
            return { ...st, weight: ds.weight, reps: ds.reps, completed: ds.completed ? 1 : 0 };
          }
          return st;
        });
        return { ...ex, notes: nextNotes, sets: nextSets };
      });

      let nextName = sessionRef.current.workout_day_name;
      let nextNotes = sessionRef.current.notes;
      let metaChanged = false;
      if (draft.dirtyMeta) {
        if (typeof draft.workout_day_name === 'string' && draft.workout_day_name.trim() && draft.workout_day_name !== nextName) {
          nextName = draft.workout_day_name;
          setDayNameDraft(nextName);
          metaChanged = true;
          changed = true;
        }
        if (typeof draft.notes === 'string' && draft.notes !== nextNotes) {
          nextNotes = draft.notes;
          setSessionNotes(nextNotes);
          metaChanged = true;
          changed = true;
        }
      }

      if (changed) {
        const nextSession = {
          ...sessionRef.current,
          workout_day_name: nextName,
          notes: nextNotes,
          exercises: mergedExercises,
        };
        sessionRef.current = nextSession;
        onSessionChange(nextSession);
        toSyncSets.forEach((item) => {
          api
            .patch(`/sessions/${session.id}/sets/${item.setId}`, {
              weight: item.weight,
              reps: item.reps,
              completed: item.completed,
            })
            .catch(() => {});
        });
        toSyncNotes.forEach((item) => {
          api.patch(`/sessions/${session.id}/exercises/${item.seId}`, { notes: item.notes }).catch(() => {});
        });
        if (metaChanged) {
          api
            .patch(`/sessions/${session.id}`, {
              workout_day_name: nextName,
              notes: nextNotes,
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }, [session.id]);

  useEffect(() => {
    if (selectedExIndex >= session.exercises.length && session.exercises.length > 0) {
      setSelectedExIndex(session.exercises.length - 1);
    }
  }, [session.exercises.length, selectedExIndex]);

  useEffect(() => {
    setExNotesDraft(currentExercise?.notes || '');
  }, [currentExercise?.id]);

  // Persist timer state locally and tick every 1s when not paused
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          timerStorageKey,
          JSON.stringify({ elapsed: elapsedSeconds, paused: timerPaused, lastAt: Date.now() })
        );
      } catch {
        // ignore
      }
    }
  }, [elapsedSeconds, timerPaused, timerStorageKey]);

  useEffect(() => {
    if (timerPaused) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerPaused]);

  useEffect(() => {
    if (!timerPaused && elapsedSeconds > 0 && elapsedSeconds % 15 === 0) {
      api.patch(`/sessions/${session.id}`, { duration_seconds: elapsedSeconds }).catch(() => {});
    }
  }, [elapsedSeconds, timerPaused, session.id]);

  // Rest Countdown Timer
  useEffect(() => {
    if (!restRunning) return;
    const id = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          playFeedbackTone('timer', settings.sound_effects_enabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning, settings.sound_effects_enabled]);

  const startRest = (sec: number) => {
    setRestTotal(sec);
    setRestRemaining(sec);
    setRestRunning(true);
  };

  const updateSaveIndicator = useCallback(() => {
    const hasPending =
      dirtySetsRef.current.size > 0 ||
      inFlightSetSavesRef.current.size > 0 ||
      dirtyExNotesRef.current.size > 0 ||
      dirtySessionMetaRef.current;
    setSaveStatus((prev) => (hasPending ? 'saving' : prev === 'error' ? 'error' : 'saved'));
  }, []);

  // Serialized per-set save: always sends the latest snapshot from sessionRef
  const persistSetNow = useCallback(
    async (seId: string, setId: string) => {
      dirtySetsRef.current.delete(setId);
      const timer = setTimersRef.current.get(setId);
      if (timer) {
        window.clearTimeout(timer);
        setTimersRef.current.delete(setId);
      }

      const runSave = async () => {
        const latestEx = sessionRef.current.exercises.find((e) => e.id === seId);
        const latestSet = latestEx?.sets.find((s) => s.id === setId);
        if (!latestSet) return;

        setSaveStatus('saving');
        try {
          await api.patch(`/sessions/${session.id}/sets/${setId}`, {
            weight: latestSet.weight,
            reps: latestSet.reps,
            completed: latestSet.completed === 1,
          });
          writeLocalDraft(sessionRef.current);
          if (!dirtySetsRef.current.has(setId)) {
            setSaveStatus(
              dirtySetsRef.current.size > 0 || dirtyExNotesRef.current.size > 0
                ? 'saving'
                : 'saved'
            );
          }
        } catch {
          // Re-mark dirty so retry/flush picks it up
          dirtySetsRef.current.set(setId, { seId, setId });
          writeLocalDraft(sessionRef.current);
          setSaveStatus('error');
        }
      };

      const prevFlight = inFlightSetSavesRef.current.get(setId) || Promise.resolve();
      const chained = prevFlight.then(runSave).finally(() => {
        if (inFlightSetSavesRef.current.get(setId) === chained) {
          inFlightSetSavesRef.current.delete(setId);
        }
        updateSaveIndicator();
      });
      inFlightSetSavesRef.current.set(setId, chained);
      return chained;
    },
    [session.id, updateSaveIndicator]
  );

  const persistExNoteNow = useCallback(
    async (seId: string) => {
      const note = dirtyExNotesRef.current.get(seId);
      const timer = exNoteTimersRef.current.get(seId);
      if (timer) {
        window.clearTimeout(timer);
        exNoteTimersRef.current.delete(seId);
      }
      if (note === undefined) return;
      dirtyExNotesRef.current.delete(seId);
      setSaveStatus('saving');
      try {
        await api.patch(`/sessions/${session.id}/exercises/${seId}`, { notes: note });
        writeLocalDraft(sessionRef.current);
        updateSaveIndicator();
      } catch {
        dirtyExNotesRef.current.set(seId, note);
        writeLocalDraft(sessionRef.current);
        setSaveStatus('error');
      }
    },
    [session.id, updateSaveIndicator, writeLocalDraft]
  );

  const persistSessionMetaNow = useCallback(async () => {
    if (sessionMetaTimerRef.current) {
      window.clearTimeout(sessionMetaTimerRef.current);
      sessionMetaTimerRef.current = null;
    }
    if (!dirtySessionMetaRef.current) return;
    dirtySessionMetaRef.current = false;
    setSaveStatus('saving');
    try {
      await api.patch(`/sessions/${session.id}`, {
        workout_day_name: dayNameRef.current.trim() || sessionRef.current.workout_day_name,
        notes: sessionNotesRef.current,
        duration_seconds: elapsedRef.current,
      });
      writeLocalDraft(sessionRef.current);
      updateSaveIndicator();
    } catch {
      dirtySessionMetaRef.current = true;
      writeLocalDraft(sessionRef.current);
      setSaveStatus('error');
    }
  }, [session.id, updateSaveIndicator, writeLocalDraft]);

  const flushAllSaves = useCallback(async () => {
    const pendingSetTasks = Array.from(dirtySetsRef.current.values()).map(({ seId, setId }) =>
      persistSetNow(seId, setId)
    );
    const inFlightTasks = Array.from(inFlightSetSavesRef.current.values());
    const pendingExTasks = Array.from(dirtyExNotesRef.current.keys()).map((seId) =>
      persistExNoteNow(seId)
    );
    await Promise.all([
      ...pendingSetTasks,
      ...inFlightTasks,
      ...pendingExTasks,
      persistSessionMetaNow(),
    ]);
  }, [persistExNoteNow, persistSessionMetaNow, persistSetNow]);

  const flushKeepalive = useCallback(() => {
    for (const { seId, setId } of dirtySetsRef.current.values()) {
      const ex = sessionRef.current.exercises.find((e) => e.id === seId);
      const st = ex?.sets.find((s) => s.id === setId);
      if (st) {
        api.patchKeepalive(`/sessions/${session.id}/sets/${setId}`, {
          weight: st.weight,
          reps: st.reps,
          completed: st.completed === 1,
        });
      }
    }
    for (const [seId, notes] of dirtyExNotesRef.current.entries()) {
      api.patchKeepalive(`/sessions/${session.id}/exercises/${seId}`, { notes });
    }
    if (dirtySessionMetaRef.current) {
      api.patchKeepalive(`/sessions/${session.id}`, {
        workout_day_name: dayNameRef.current.trim() || sessionRef.current.workout_day_name,
        notes: sessionNotesRef.current,
        duration_seconds: elapsedRef.current,
      });
    }
  }, [session.id]);

  // Flush automatically on tab hide, unload, unmount, or network reconnect
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushAllSaves();
      }
    };
    const handlePageHide = () => {
      flushKeepalive();
    };
    const handleOnline = () => {
      flushAllSaves();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
      if (
        dirtySetsRef.current.size > 0 ||
        dirtyExNotesRef.current.size > 0 ||
        dirtySessionMetaRef.current
      ) {
        flushKeepalive();
      }
      // Clear timers on unmount
      setTimersRef.current.forEach((t) => window.clearTimeout(t));
      exNoteTimersRef.current.forEach((t) => window.clearTimeout(t));
      if (sessionMetaTimerRef.current) window.clearTimeout(sessionMetaTimerRef.current);
    };
  }, [flushAllSaves, flushKeepalive, session.id]);

  const handleUpdateSet = (
    seId: string,
    setId: string,
    patch: { weight?: number | null; reps?: number | null; completed?: boolean },
    immediate = false
  ) => {
    const latest = sessionRef.current;
    const updatedExercises = latest.exercises.map((ex) => {
      if (ex.id !== seId) return ex;
      return {
        ...ex,
        sets: ex.sets.map((st) =>
          st.id === setId
            ? {
                ...st,
                ...patch,
                completed: patch.completed !== undefined ? (patch.completed ? 1 : 0) : st.completed,
              }
            : st
        ),
      };
    });
    const nextSession = { ...latest, exercises: updatedExercises };
    sessionRef.current = nextSession;
    onSessionChange(nextSession);

    if (patch.completed) {
      playFeedbackTone('set', settings.sound_effects_enabled);
    }

    dirtySetsRef.current.set(setId, { seId, setId });
    writeLocalDraft(nextSession);
    setSaveStatus('saving');

    const prevTimer = setTimersRef.current.get(setId);
    if (prevTimer) window.clearTimeout(prevTimer);

    if (immediate || patch.completed !== undefined) {
      persistSetNow(seId, setId);
    } else {
      const t = window.setTimeout(() => {
        persistSetNow(seId, setId);
      }, 220);
      setTimersRef.current.set(setId, t);
    }
  };

  const handleCopyFromPrevious = async (ex: SessionExercise) => {
    if (!ex.previousSession || ex.previousSession.sets.length === 0) return;
    const prevSets = ex.previousSession.sets;
    const latest = sessionRef.current;
    const updatedExercises = latest.exercises.map((item) => {
      if (item.id !== ex.id) return item;
      return {
        ...item,
        sets: item.sets.map((st, idx) => {
          const prev = prevSets[idx] || prevSets[prevSets.length - 1];
          if (!prev) return st;
          // Only fill sets that haven't been filled yet
          if (st.weight !== null || st.reps !== null) return st;
          return { ...st, weight: prev.weight, reps: prev.reps };
        }),
      };
    });
    const nextSession = { ...latest, exercises: updatedExercises };
    sessionRef.current = nextSession;
    onSessionChange(nextSession);
    writeLocalDraft(nextSession);

    const targetEx = nextSession.exercises.find((item) => item.id === ex.id);
    if (targetEx) {
      for (const st of targetEx.sets) {
        if (st.weight !== null || st.reps !== null) {
          dirtySetsRef.current.set(st.id, { seId: ex.id, setId: st.id });
          persistSetNow(ex.id, st.id);
        }
      }
      onNotify('Copied weights & reps from last session');
    }
  };

  const handleAddSet = async (seId: string) => {
    try {
      const createdSet = await api.post<ExerciseSet>(`/sessions/${session.id}/exercises/${seId}/sets`);
      const latest = sessionRef.current;
      const updatedExercises = latest.exercises.map((ex) =>
        ex.id === seId ? { ...ex, sets: [...ex.sets, createdSet] } : ex
      );
      const nextSession = { ...latest, exercises: updatedExercises };
      sessionRef.current = nextSession;
      onSessionChange(nextSession);
      writeLocalDraft(nextSession);
    } catch (err: any) {
      onNotify(err.message || 'Could not add set', 'error');
    }
  };

  const handleDeleteSet = async (seId: string, setId: string) => {
    dirtySetsRef.current.delete(setId);
    const t = setTimersRef.current.get(setId);
    if (t) {
      window.clearTimeout(t);
      setTimersRef.current.delete(setId);
    }
    try {
      await api.delete(`/sessions/${session.id}/sets/${setId}`);
      const latest = sessionRef.current;
      const updatedExercises = latest.exercises.map((ex) => {
        if (ex.id !== seId) return ex;
        const remaining = ex.sets
          .filter((s) => s.id !== setId)
          .map((s, idx) => ({ ...s, set_number: idx + 1 }));
        return { ...ex, sets: remaining };
      });
      const nextSession = { ...latest, exercises: updatedExercises };
      sessionRef.current = nextSession;
      onSessionChange(nextSession);
      writeLocalDraft(nextSession);
    } catch (err: any) {
      onNotify(err.message || 'Could not delete set', 'error');
    }
  };

  const handleReorderSet = async (seId: string, fromIdx: number, toIdx: number) => {
    const latest = sessionRef.current;
    const ex = latest.exercises.find((e) => e.id === seId);
    if (!ex || toIdx < 0 || toIdx >= ex.sets.length) return;
    const copy = [...ex.sets];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const renumbered = copy.map((s, idx) => ({ ...s, set_number: idx + 1 }));

    const nextSession = {
      ...latest,
      exercises: latest.exercises.map((e) => (e.id === seId ? { ...e, sets: renumbered } : e)),
    };
    sessionRef.current = nextSession;
    onSessionChange(nextSession);
    writeLocalDraft(nextSession);

    try {
      await api.put(`/sessions/${session.id}/exercises/${seId}/sets/reorder`, {
        orderedSetIds: renumbered.map((s) => s.id),
      });
    } catch (err: any) {
      onNotify(err.message || 'Could not reorder sets', 'error');
    }
  };

  const handleAddExerciseToSession = async (exerciseId: string) => {
    try {
      await flushAllSaves();
      const updated = await api.post<WorkoutSession>(`/sessions/${session.id}/exercises`, {
        exercise_id: exerciseId,
        initialSets: 3,
      });
      sessionRef.current = updated;
      onSessionChange(updated);
      writeLocalDraft(updated);
      setShowAddEx(false);
      setSelectedExIndex(updated.exercises.length - 1);
    } catch (err: any) {
      onNotify(err.message || 'Could not add exercise', 'error');
    }
  };

  const missingPlannedIds = useMemo(() => {
    const existing = new Set(session.exercises.map((e) => e.exercise_id));
    return plannedTodayExercises.map((e) => e.id).filter((id) => !existing.has(id));
  }, [plannedTodayExercises, session.exercises]);

  const handleSyncPlannedExercises = async () => {
    if (missingPlannedIds.length === 0) return;
    try {
      await flushAllSaves();
      const updated = await api.post<WorkoutSession>(`/sessions/${session.id}/exercises`, {
        exercise_ids: missingPlannedIds,
        initialSets: 3,
      });
      sessionRef.current = updated;
      onSessionChange(updated);
      writeLocalDraft(updated);
      setShowAddEx(false);
      onNotify(`Added ${missingPlannedIds.length} exercise(s) from Today's Planner`);
    } catch (err: any) {
      onNotify(err.message || 'Could not sync planned exercises', 'error');
    }
  };

  const handleRemoveExerciseFromSession = async (seId: string) => {
    try {
      await api.delete(`/sessions/${session.id}/exercises/${seId}`);
      const latest = sessionRef.current;
      const nextExercises = latest.exercises.filter((e) => e.id !== seId);
      const nextSession = { ...latest, exercises: nextExercises };
      sessionRef.current = nextSession;
      onSessionChange(nextSession);
      writeLocalDraft(nextSession);
      setSelectedExIndex(0);
    } catch (err: any) {
      onNotify(err.message || 'Could not remove exercise', 'error');
    }
  };

  const handleExerciseNotesChange = (seId: string, notes: string) => {
    setExNotesDraft(notes);
    const latest = sessionRef.current;
    const nextSession = {
      ...latest,
      exercises: latest.exercises.map((e) => (e.id === seId ? { ...e, notes } : e)),
    };
    dirtyExNotesRef.current.set(seId, notes);
    writeLocalDraft(nextSession);
    setSaveStatus('saving');
    const prev = exNoteTimersRef.current.get(seId);
    if (prev) window.clearTimeout(prev);
    const t = window.setTimeout(() => {
      persistExNoteNow(seId);
    }, 350);
    exNoteTimersRef.current.set(seId, t);
  };

  const scheduleSessionMetaSave = (nextName: string, nextNotes: string) => {
    dayNameRef.current = nextName;
    sessionNotesRef.current = nextNotes;
    const latest = sessionRef.current;
    const nextSession = {
      ...latest,
      workout_day_name: nextName.trim() || latest.workout_day_name,
      notes: nextNotes,
    };
    sessionRef.current = nextSession;
    onSessionChange(nextSession);

    dirtySessionMetaRef.current = true;
    writeLocalDraft(nextSession);
    setSaveStatus('saving');
    if (sessionMetaTimerRef.current) window.clearTimeout(sessionMetaTimerRef.current);
    sessionMetaTimerRef.current = window.setTimeout(() => {
      persistSessionMetaNow();
    }, 350);
  };

  const handleDismissReminder = async (exerciseId: string, previousSessionId: string) => {
    try {
      await api.post('/reminders/dismiss', { exerciseId, previousSessionId });
      const latest = sessionRef.current;
      const nextSession = {
        ...latest,
        exercises: latest.exercises.map((e) =>
          e.exercise_id === exerciseId ? { ...e, reminderDismissedForSessionId: previousSessionId } : e
        ),
      };
      sessionRef.current = nextSession;
      onSessionChange(nextSession);
    } catch {
      // ignore
    }
  };

  const handleMinimize = async () => {
    await flushAllSaves();
    onMinimize();
  };

  const handleFinishWorkout = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    try {
      await flushAllSaves();
      const snapshot = sessionRef.current;
      const res = await api.post<FinishWorkoutResponse>(`/sessions/${session.id}/finish`, {
        duration_seconds: elapsedRef.current,
        notes: sessionNotesRef.current,
        workout_day_name: dayNameRef.current.trim() || snapshot.workout_day_name,
        exercisesSnapshot: snapshot.exercises.map((ex) => ({
          id: ex.id,
          notes: ex.notes,
          sets: ex.sets.map((s) => ({
            id: s.id,
            weight: s.weight,
            reps: s.reps,
            completed: s.completed === 1,
          })),
        })),
      });
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem(timerStorageKey);
        } catch {
          // ignore
        }
      }
      if (res.newPrs.length > 0 && settings.pr_notifications_enabled) {
        playFeedbackTone('pr', settings.sound_effects_enabled);
      }
      await onFinished(res);
    } catch (err: any) {
      onNotify(err.message || 'Failed to finish workout', 'error');
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  };

  const handleDiscard = async () => {
    try {
      await api.delete(`/sessions/${session.id}/discard`);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem(timerStorageKey);
        } catch {
          // ignore
        }
      }
      onDiscarded();
    } catch (err: any) {
      onNotify(err.message || 'Failed to discard session', 'error');
    }
  };

  const overload = currentExercise
    ? analyzeProgressiveOverload(
        currentExercise.previousSession,
        currentExercise.sets,
        comparisonMode,
        settings.min_comparison_reps
      )
    : null;

  const isReminderVisible =
    Boolean(overload?.shouldShowReminder) &&
    settings.performance_reminders_enabled &&
    currentExercise?.previousSession &&
    (settings.persistent_reminders_enabled ||
      currentExercise.reminderDismissedForSessionId !== currentExercise.previousSession.sessionId) &&
    currentExercise.reminderDismissedForSessionId !== currentExercise.previousSession.sessionId;

  // Determine which single set in the current exercise is achieving a live PR today
  const liveWinningPrSetId = useMemo(() => {
    if (!currentExercise) return null;
    const valid = currentExercise.sets.filter(isValidPerformanceSet);
    const best = getBestWorkingSet(valid);
    if (!best) return null;
    return doesSetBeatRecord(best, currentExercise.personalRecord) ? best.id : null;
  }, [currentExercise]);

  const totalCompletedSets = useMemo(
    () =>
      session.exercises.reduce(
        (acc, ex) => acc + ex.sets.filter((s) => isValidPerformanceSet(s)).length,
        0
      ),
    [session.exercises]
  );

  const filteredAddExercises = useMemo(() => {
    const q = debouncedAddSearch.trim().toLowerCase();
    if (!q) return allExercises;
    return allExercises.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.muscle_group.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q)
    );
  }, [allExercises, debouncedAddSearch]);

  const stepWeight = (
    exerciseId: string,
    setItem: ExerciseSet,
    delta: number,
    prevMatching?: ExerciseSet
  ) => {
    const base = setItem.weight ?? prevMatching?.weight ?? 0;
    const nextWeight = Math.max(0, Math.round((base + delta) * 100) / 100);
    handleUpdateSet(exerciseId, setItem.id, { weight: nextWeight });
  };

  const restPct = restTotal > 0 ? Math.max(0, Math.min(100, (restRemaining / restTotal) * 100)) : 0;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8F9FA] dark:bg-[#0B0D10] text-[#111315] dark:text-[#F4F5F6] pb-20 sm:pb-24">
      {/* Focused Sticky Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#111419]/95 backdrop-blur-md border-b border-[#E2E5E9] dark:border-[#232832]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={handleMinimize}
              title="Minimize and keep workout active"
              aria-label="Minimize workout"
              className="p-2 rounded-xl bg-[#F1F3F5] dark:bg-[#1C2129] hover:bg-[#E2E5E9] dark:hover:bg-[#252B36] text-[#111315] dark:text-white min-h-[42px] min-w-[42px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={dayNameDraft}
                onChange={(e) => {
                  setDayNameDraft(e.target.value);
                  scheduleSessionMetaSave(e.target.value, sessionNotes);
                }}
                aria-label="Workout session title"
                className="w-full font-display text-lg sm:text-xl font-bold bg-transparent text-[#111315] dark:text-white truncate focus:outline-none focus:underline sm:max-w-xs"
              />
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTimerPaused((p) => !p)}
                  title={timerPaused ? 'Resume timer' : 'Pause timer'}
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-lime-700 dark:text-lime-400 hover:underline min-h-[28px] cursor-pointer whitespace-nowrap"
                >
                  {timerPaused ? <Play className="w-3 h-3 fill-current" /> : <Clock className="w-3 h-3" />}
                  <span>{formatTimer(elapsedSeconds)}</span>
                  {timerPaused && <span className="text-orange-500 text-[10px]">(Paused)</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDurationMinutesDraft(Math.max(1, Math.round(elapsedSeconds / 60)));
                    setEditingDuration(true);
                  }}
                  className="text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF] hover:text-[#111315] dark:hover:text-white whitespace-nowrap min-h-[28px] px-1 cursor-pointer"
                >
                  Edit time
                </button>
                <span className="text-[#4B5563] hidden sm:inline">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                    saveStatus === 'error'
                      ? 'text-red-500'
                      : saveStatus === 'saving'
                        ? 'text-orange-500 dark:text-orange-400'
                        : 'text-lime-700 dark:text-lime-400'
                  }`}
                >
                  {saveStatus === 'error' ? (
                    <button
                      type="button"
                      onClick={() => flushAllSaves()}
                      className="inline-flex items-center gap-1 underline cursor-pointer"
                    >
                      <CloudOff className="w-3 h-3" /> Retry sync
                    </button>
                  ) : saveStatus === 'saving' ? (
                    'Saving...'
                  ) : (
                    <>
                      <Check className="w-3 h-3" /> Auto-saved
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              onClick={() => setConfirmDiscard(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 min-h-[40px] whitespace-nowrap cursor-pointer"
            >
              Discard
            </button>
            <button
              onClick={handleFinishWorkout}
              disabled={finishing}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-lime-400 hover:bg-lime-300 text-[#0B0D10] font-bold text-xs sm:text-sm px-4 py-2 rounded-xl transition-colors min-h-[42px] whitespace-nowrap cursor-pointer disabled:opacity-60 shadow-sm shadow-lime-400/20"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{finishing ? 'Saving...' : 'Finish Workout'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
        {/* Exercise Switcher + Rest Timer Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 max-w-full overflow-x-auto pb-1">
            {session.exercises.map((ex, idx) => {
              const validCount = ex.sets.filter(isValidPerformanceSet).length;
              const allDone = ex.sets.length > 0 && validCount === ex.sets.length;
              return (
                <button
                  key={ex.id}
                  onClick={() => setSelectedExIndex(idx)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[40px] border cursor-pointer ${
                    idx === selectedExIndex
                      ? 'bg-lime-400 text-[#0B0D10] border-lime-400 shadow-sm shadow-lime-400/20'
                      : allDone
                        ? 'bg-white dark:bg-[#13171E] text-lime-700 dark:text-lime-400 border-lime-500/40'
                        : 'bg-white dark:bg-[#13171E] text-[#111315] dark:text-[#D1D5DB] border-[#E2E5E9] dark:border-[#252B36] hover:border-[#9CA3AF]'
                  }`}
                >
                  <span>
                    {idx + 1}. {ex.exercise_name}
                  </span>
                  {validCount > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                        idx === selectedExIndex
                          ? 'bg-black/15 text-[#0B0D10]'
                          : 'bg-lime-400/15 text-lime-700 dark:text-lime-400'
                      }`}
                    >
                      {validCount}/{ex.sets.length}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              onClick={() => setShowAddEx(true)}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F5] dark:bg-[#1B2029] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#252B36] whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Exercise</span>
            </button>
          </div>

          {/* Built-in Rest Timer */}
          <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-xl px-3 py-2 shrink-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">Rest:</span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#111315] dark:text-white min-w-[46px]">
                {formatTimer(restRemaining)}
              </span>
              {[60, 90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  onClick={() => startRest(sec)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors min-h-[38px] min-w-[42px] cursor-pointer ${
                    restRunning && restTotal === sec
                      ? 'bg-lime-400 text-[#0B0D10]'
                      : 'bg-[#F1F3F5] dark:bg-[#1E242E] hover:bg-lime-400 hover:text-[#0B0D10]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              {restRemaining > 0 && (
                <>
                  <button
                    onClick={() => setRestRunning(!restRunning)}
                    aria-label={restRunning ? 'Pause rest timer' : 'Resume rest timer'}
                    className="p-2 rounded-lg text-[#5C6470] dark:text-[#D1D5DB] hover:text-white min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
                  >
                    {restRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => {
                      setRestRunning(false);
                      setRestRemaining(0);
                    }}
                    aria-label="Reset rest timer"
                    className="p-2 rounded-lg text-[#5C6470] dark:text-[#D1D5DB] hover:text-white min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
            {restRemaining > 0 && (
              <div className="h-1 w-full rounded-full bg-[#E9ECEF] dark:bg-[#222731] overflow-hidden">
                <div
                  className="h-full bg-lime-400 transition-all duration-1000"
                  style={{ width: `${restPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {currentExercise ? (
          <>
            {/* Top Exercise Hero Banner */}
            <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={currentExercise.image_url || '/images/workout_strength_bench_1796577769543.jpg'}
                  alt={currentExercise.exercise_name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 bg-[#111317] ring-1 ring-white/10"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="px-2 py-0.5 rounded-md bg-[#F1F3F5] dark:bg-[#1E242E] text-[#5C6470] dark:text-[#D1D5DB]">
                      {currentExercise.muscle_group}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#F1F3F5] dark:bg-[#1E242E] text-[#5C6470] dark:text-[#9CA3AF]">
                      {currentExercise.exercise_category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-lime-400/15 text-lime-700 dark:text-lime-400">
                      {totalCompletedSets} sets logged today
                    </span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] dark:text-white truncate">
                    {currentExercise.exercise_name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {currentExercise.personalRecord && currentExercise.personalRecord.reps_at_max_weight > 0 ? (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          All-Time PB: {currentExercise.personalRecord.max_weight} kg ×{' '}
                          {currentExercise.personalRecord.reps_at_max_weight} reps (1RM{' '}
                          {currentExercise.personalRecord.estimated_1rm} kg)
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-[#9CA3AF]">
                        <Sparkles className="w-3.5 h-3.5 text-lime-500" /> First valid set today sets your Personal Best!
                      </span>
                    )}
                  </div>
                  {currentExercise.routineTargets && (
                    <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-lime-400/10 border border-lime-500/30 text-xs font-medium text-lime-700 dark:text-lime-300">
                      <Target className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Template Target: {currentExercise.routineTargets.target_sets} sets
                        {currentExercise.routineTargets.target_reps ? ` × ${currentExercise.routineTargets.target_reps} reps` : ''}
                        {currentExercise.routineTargets.target_weight != null ? ` @ ${currentExercise.routineTargets.target_weight} kg` : ''}
                        {currentExercise.routineTargets.target_duration_seconds != null
                          ? ` (${currentExercise.routineTargets.target_duration_seconds}s)`
                          : ''}
                        {currentExercise.routineTargets.notes ? ` · ${currentExercise.routineTargets.notes}` : ''}
                      </span>
                    </div>
                  )}
                  {currentExercise.library_notes && (
                    <p className="text-xs text-lime-700 dark:text-lime-400">
                      Cue: {currentExercise.library_notes}
                    </p>
                  )}
                </div>
              </div>

              <button
                onClick={() => handleRemoveExerciseFromSession(currentExercise.id)}
                className="self-start sm:self-center text-xs text-[#5C6470] dark:text-[#9CA3AF] hover:text-red-500 px-3 py-2 rounded-lg min-h-[40px] whitespace-nowrap cursor-pointer"
              >
                Remove
              </button>
            </div>

            {/* PREVIOUS SESSION | CURRENT SESSION Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* PREVIOUS SESSION (Immutable Reference) */}
              <section className="lg:col-span-5 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9] dark:border-[#212630]">
                  <div>
                    <div className="text-xs font-bold tracking-wider uppercase text-[#5C6470] dark:text-[#9CA3AF]">
                      Previous Session
                    </div>
                    {currentExercise.previousSession ? (
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-0.5">
                        {currentExercise.previousSession.sessionDate} ·{' '}
                        {currentExercise.previousSession.workoutDayName}
                      </div>
                    ) : null}
                  </div>
                  {currentExercise.previousSession && currentExercise.previousSession.sets.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => handleCopyFromPrevious(currentExercise)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1F3F5] dark:bg-[#1E242E] hover:bg-lime-400 hover:text-[#0B0D10] text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy Targets</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-[#9CA3AF]">Reference</span>
                  )}
                </div>

                {currentExercise.previousSession ? (
                  <div className="mt-3 space-y-2">
                    {currentExercise.previousSession.sets.map((ps) => {
                      const valid = isValidPerformanceSet(ps);
                      return (
                        <div
                          key={ps.id}
                          className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630] text-sm"
                        >
                          <span className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                            Set {ps.set_number}
                          </span>
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <span className={`font-semibold ${valid ? 'text-[#111315] dark:text-white' : 'text-[#9CA3AF]'}`}>
                              {ps.weight ?? 0} kg × {ps.reps ?? 0} reps
                            </span>
                            {ps.is_pr === 1 && valid && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                <Award className="w-3 h-3" /> PB
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {currentExercise.previousSession.notes && (
                      <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] pt-2">
                        Note: {currentExercise.previousSession.notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <div className="text-sm font-semibold text-[#111315] dark:text-white">
                      No Previous Session
                    </div>
                    <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF] mt-1">
                      Your sets today become your benchmark for next time.
                    </p>
                  </div>
                )}
              </section>

              {/* CURRENT SESSION (Interactive Set Entry) */}
              <section className="lg:col-span-7 bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9] dark:border-[#212630]">
                  <div className="text-xs font-bold tracking-wider uppercase text-lime-700 dark:text-lime-400">
                    Current Session · Live Logging
                  </div>
                  <button
                    onClick={() => handleAddSet(currentExercise.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-xs font-bold min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Set</span>
                  </button>
                </div>

                {/* Desktop Column Header */}
                <div className="hidden sm:grid sm:grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2.5 px-1 text-[11px] font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                  <div>Set</div>
                  <div>Weight (kg)</div>
                  <div>Reps</div>
                  <div className="text-right min-w-[92px]">Done / Del</div>
                </div>

                <div className="space-y-3 sm:space-y-2.5">
                  {currentExercise.sets.map((st, idx) => {
                    const prevMatching =
                      currentExercise.previousSession?.sets[idx] ||
                      currentExercise.previousSession?.sets[currentExercise.previousSession.sets.length - 1];
                    const isLivePr = liveWinningPrSetId === st.id;
                    const est1Rm = estimateOneRepMax(st.weight, st.reps);

                    return (
                      <div
                        key={st.id}
                        className={`p-3 sm:p-2.5 rounded-xl border transition-all space-y-2.5 sm:space-y-0 ${
                          isLivePr
                            ? 'bg-amber-500/10 border-amber-500/50 shadow-sm shadow-amber-500/10'
                            : st.completed
                              ? 'bg-lime-400/10 border-lime-500/40'
                              : 'bg-[#F8F9FA] dark:bg-[#0E1116] border-[#E2E5E9] dark:border-[#212630]'
                        }`}
                      >
                        <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] sm:grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:gap-2.5 items-center">
                          {/* Set # & Reorder (spans full width header row on mobile) */}
                          <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono tabular-nums text-xs sm:text-sm font-bold px-2 sm:px-0 py-1 sm:py-0 rounded-md bg-[#E9ECEF] dark:bg-[#1C2129] sm:bg-transparent">
                                <span className="sm:hidden">Set </span>
                                {st.set_number}
                              </span>
                              <div className="flex sm:flex-col items-center gap-1 sm:gap-0">
                                <button
                                  type="button"
                                  onClick={() => handleReorderSet(currentExercise.id, idx, idx - 1)}
                                  disabled={idx === 0}
                                  aria-label="Move set up"
                                  className="min-h-[36px] min-w-[36px] sm:min-h-[18px] sm:min-w-[18px] rounded-lg sm:rounded flex items-center justify-center bg-white dark:bg-[#171B22] sm:bg-transparent border sm:border-0 border-[#E2E5E9] dark:border-[#252B36] text-[#9CA3AF] hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReorderSet(currentExercise.id, idx, idx + 1)}
                                  disabled={idx === currentExercise.sets.length - 1}
                                  aria-label="Move set down"
                                  className="min-h-[36px] min-w-[36px] sm:min-h-[18px] sm:min-w-[18px] rounded-lg sm:rounded flex items-center justify-center bg-white dark:bg-[#171B22] sm:bg-transparent border sm:border-0 border-[#E2E5E9] dark:border-[#252B36] text-[#9CA3AF] hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Mobile-inline Done / Del actions in set top bar (no input overlap!) */}
                            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSet(
                                    currentExercise.id,
                                    st.id,
                                    { completed: st.completed !== 1 },
                                    true
                                  )
                                }
                                aria-label={`Mark set ${st.set_number} complete`}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold min-h-[40px] transition-colors cursor-pointer ${
                                  st.completed
                                    ? 'bg-lime-400 text-[#0B0D10]'
                                    : 'bg-white dark:bg-[#1C2129] border border-[#E2E5E9] dark:border-[#2E3440] text-[#5C6470] dark:text-[#D1D5DB]'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{st.completed ? 'Done' : 'Check'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSet(currentExercise.id, st.id)}
                                aria-label={`Delete set ${st.set_number}`}
                                className="p-2 rounded-lg text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Weight Input (col 1 of 2 on mobile) */}
                          <div className="min-w-0 space-y-1 sm:space-y-0">
                            <span className="block sm:hidden text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                              Weight (kg)
                            </span>
                            <div className="flex items-center gap-1 min-w-0">
                              <button
                                type="button"
                                aria-label="Decrease weight by 2.5 kg"
                                onClick={() => stepWeight(currentExercise.id, st, -2.5, prevMatching)}
                                className="flex p-1.5 rounded-lg bg-[#E9ECEF] dark:bg-[#1C2129] hover:bg-[#DDE2E7] dark:hover:bg-[#28303C] text-[#5C6470] dark:text-[#D1D5DB] min-h-[42px] min-w-[30px] sm:min-h-[34px] sm:min-w-[28px] items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <SmartNumberInput
                                value={st.weight}
                                allowDecimal={true}
                                placeholder={prevMatching?.weight != null ? String(prevMatching.weight) : 'kg'}
                                ariaLabel={`Set ${st.set_number} weight in kg`}
                                onChangeValue={(val) =>
                                  handleUpdateSet(currentExercise.id, st.id, { weight: val })
                                }
                                className="min-w-0 flex-1 px-1.5 sm:px-2 py-2 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono tabular-nums text-base sm:text-sm font-semibold text-[#111315] dark:text-white focus:outline-none focus:border-lime-400 min-h-[42px] text-center"
                              />
                              <button
                                type="button"
                                aria-label="Increase weight by 2.5 kg"
                                onClick={() => stepWeight(currentExercise.id, st, 2.5, prevMatching)}
                                className="flex p-1.5 rounded-lg bg-[#E9ECEF] dark:bg-[#1C2129] hover:bg-[#DDE2E7] dark:hover:bg-[#28303C] text-[#5C6470] dark:text-[#D1D5DB] min-h-[42px] min-w-[30px] sm:min-h-[34px] sm:min-w-[28px] items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Reps Input (col 2 of 2 on mobile) */}
                          <div className="min-w-0 space-y-1 sm:space-y-0">
                            <span className="block sm:hidden text-[11px] font-medium text-[#5C6470] dark:text-[#9CA3AF]">
                              Reps
                            </span>
                            <SmartNumberInput
                              value={st.reps}
                              allowDecimal={false}
                              placeholder={prevMatching?.reps != null ? String(prevMatching.reps) : 'reps'}
                              ariaLabel={`Set ${st.set_number} reps`}
                              onChangeValue={(val) =>
                                handleUpdateSet(currentExercise.id, st.id, { reps: val })
                              }
                              className="w-full min-w-0 px-2.5 py-2 rounded-lg bg-white dark:bg-[#171B22] border border-[#E2E5E9] dark:border-[#2B323F] font-mono tabular-nums text-base sm:text-sm font-semibold text-[#111315] dark:text-white focus:outline-none focus:border-lime-400 min-h-[42px] text-center"
                            />
                          </div>

                          {/* Desktop Done / Delete buttons */}
                          <div className="hidden sm:flex items-center justify-end gap-1.5 shrink-0 min-w-[92px]">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSet(
                                  currentExercise.id,
                                  st.id,
                                  { completed: st.completed !== 1 },
                                  true
                                )
                              }
                              aria-label={`Mark set ${st.set_number} complete`}
                              className={`p-2 rounded-lg min-h-[42px] min-w-[42px] flex items-center justify-center transition-colors cursor-pointer ${
                                st.completed
                                  ? 'bg-lime-400 text-[#0B0D10]'
                                  : 'bg-white dark:bg-[#1C2129] border border-[#E2E5E9] dark:border-[#2E3440] text-[#5C6470] dark:text-[#9CA3AF] hover:border-lime-400'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSet(currentExercise.id, st.id)}
                              aria-label={`Delete set ${st.set_number}`}
                              className="p-2 rounded-lg text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 min-h-[42px] min-w-[42px] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {(isLivePr || est1Rm > 0) && (
                          <div className="sm:mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
                            <span className="font-mono text-[#5C6470] dark:text-[#9CA3AF]">
                              {est1Rm > 0 ? `Est 1RM: ${est1Rm} kg` : ''}
                            </span>
                            {isLivePr && (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                                <Award className="w-3.5 h-3.5" /> New Personal Best!
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Exercise Notes + Next Exercise Step */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                      Exercise Notes (autosaved for next session)
                    </label>
                    <input
                      type="text"
                      value={exNotesDraft}
                      onChange={(e) => handleExerciseNotesChange(currentExercise.id, e.target.value)}
                      onBlur={() => persistExNoteNow(currentExercise.id)}
                      placeholder="Tempo, grip, RPE, or cues..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-xs text-[#111315] dark:text-white min-h-[42px]"
                    />
                  </div>
                  {selectedExIndex < session.exercises.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedExIndex((i) => Math.min(session.exercises.length - 1, i + 1))}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1C2129] hover:bg-[#262D38] text-white text-xs font-semibold min-h-[42px] whitespace-nowrap cursor-pointer"
                    >
                      <span>Next Exercise</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </section>
            </div>

            {/* Intelligent Progressive Overload Comparison Card */}
            {overload && (
              <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#5C6470] dark:text-[#9CA3AF]">
                      Progressive Overload Analysis
                    </div>
                    <h3
                      className={`text-base font-bold mt-0.5 ${
                        overload.status === 'improved' || overload.status === 'heavier_fewer_reps'
                          ? 'text-lime-700 dark:text-lime-400'
                          : overload.status === 'needs_improvement'
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-[#111315] dark:text-white'
                      }`}
                    >
                      {overload.headline}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 bg-[#F1F3F5] dark:bg-[#0E1116] rounded-xl border border-[#E2E5E9] dark:border-[#212630] w-full sm:w-auto">
                    {(
                      [
                        ['combined', 'Combined'],
                        ['reps', 'Reps'],
                        ['weight', 'Weight'],
                        ['matching_set', 'Matching Set'],
                      ] as const
                    ).map(([modeKey, label]) => (
                      <button
                        key={modeKey}
                        onClick={() => setComparisonMode(modeKey)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap min-h-[38px] cursor-pointer ${
                          comparisonMode === modeKey
                            ? 'bg-white dark:bg-[#1E242E] text-[#111315] dark:text-white shadow-sm'
                            : 'text-[#5C6470] dark:text-[#9CA3AF]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-sm text-[#5C6470] dark:text-[#D1D5DB]">{overload.detail}</p>

                {overload.prevWeight !== null && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Previous Best</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.prevWeight} kg × {overload.prevReps}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Today</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.currWeight !== null ? `${overload.currWeight} kg × ${overload.currReps}` : '—'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Weight Diff</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.weightDiff !== null
                          ? `${overload.weightDiff > 0 ? '+' : ''}${overload.weightDiff} kg`
                          : '—'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#212630]">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#9CA3AF]">Sets (Prev / Now)</div>
                      <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {overload.prevSetsCount} / {overload.currSetsCount}
                      </div>
                    </div>
                  </div>
                )}

                {isReminderVisible && currentExercise.previousSession && (
                  <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-orange-800 dark:text-orange-200">
                      <AlertCircle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                      <span>{overload.detail}</span>
                    </div>
                    <button
                      onClick={() =>
                        handleDismissReminder(
                          currentExercise.exercise_id,
                          currentExercise.previousSession!.sessionId
                        )
                      }
                      className="text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          <div className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-10 text-center space-y-4">
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              No exercises in this workout yet. Add an exercise from your library to begin logging sets.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {missingPlannedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncPlannedExercises}
                  className="inline-flex items-center gap-2 bg-lime-400 hover:bg-lime-300 text-[#0B0D10] font-semibold text-sm px-5 py-2.5 rounded-xl min-h-[44px] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Import from Today&apos;s Planner (+{missingPlannedIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddEx(true)}
                className={`inline-flex items-center gap-2 font-semibold text-sm px-5 py-2.5 rounded-xl min-h-[44px] cursor-pointer ${
                  missingPlannedIds.length > 0
                    ? 'bg-[#F1F3F5] dark:bg-[#1E242E] text-[#111315] dark:text-white hover:bg-[#E2E5E9] dark:hover:bg-[#252C38]'
                    : 'bg-lime-400 hover:bg-lime-300 text-[#0B0D10]'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Add Exercise</span>
              </button>
            </div>
          </div>
        )}

        {/* Session Workout Notes */}
        <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-4 sm:p-5">
          <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1.5">
            Overall Session Notes (autosaved)
          </label>
          <textarea
            value={sessionNotes}
            onChange={(e) => {
              setSessionNotes(e.target.value);
              scheduleSessionMetaSave(dayNameDraft, e.target.value);
            }}
            onBlur={() => persistSessionMetaNow()}
            rows={2}
            placeholder="Energy level, sleep, pump, or recovery notes..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] text-sm text-[#111315] dark:text-white"
          />
        </section>
      </main>

      {/* Modal: Edit Workout Duration */}
      {editingDuration && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const nextSec = Math.max(0, Math.round((durationMinutesDraft ?? 0) * 60));
              setElapsedSeconds(nextSec);
              api.patch(`/sessions/${session.id}`, { duration_seconds: nextSec }).catch(() => {});
              setEditingDuration(false);
            }}
            className="w-full max-w-xs bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-display text-xl font-bold">Adjust Workout Duration</h3>
            <div>
              <label className="block text-xs text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Duration (minutes)
              </label>
              <SmartNumberInput
                value={durationMinutesDraft}
                allowDecimal={false}
                placeholder="45"
                ariaLabel="Workout duration in minutes"
                onChangeValue={setDurationMinutesDraft}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDuration(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#9CA3AF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-lime-400 text-[#0B0D10] text-xs font-bold cursor-pointer"
              >
                Update Time
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Exercise to Active Workout */}
      {showAddEx && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E5E9] dark:border-[#212630] flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">Add Exercise to Session</h3>
              <button onClick={() => setShowAddEx(false)} className="p-2 text-[#9CA3AF] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              {missingPlannedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncPlannedExercises}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-lime-400/15 hover:bg-lime-400/25 border border-lime-500/40 text-lime-700 dark:text-lime-300 text-xs font-bold flex items-center justify-between cursor-pointer"
                >
                  <span>Import from Today&apos;s Planner</span>
                  <span>+{missingPlannedIds.length} exercises</span>
                </button>
              )}
              <div className="flex items-center gap-2 px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#0E1116] border border-[#E2E5E9] dark:border-[#252B36] min-h-[44px]">
                <Search className="w-4 h-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search exercise..."
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
              <div className="divide-y divide-[#E2E5E9] dark:divide-[#212630]">
                {filteredAddExercises.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => handleAddExerciseToSession(ex.id)}
                    className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-[#F8F9FA] dark:hover:bg-[#1A2029] cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold">{ex.name}</div>
                      <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                        {ex.muscle_group} · {ex.category}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-lime-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Discard Dialog */}
      {confirmDiscard && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold">Discard Unfinished Workout?</h3>
            <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
              All uncompleted sets from this active session will be discarded. Completed historical workouts are never affected.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDiscard(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C6470] dark:text-[#9CA3AF] min-h-[44px] cursor-pointer"
              >
                Keep Training
              </button>
              <button
                onClick={handleDiscard}
                className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                Discard Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
