'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Lock, LogOut, Shield, Upload } from 'lucide-react';
import { api, downloadWithAuth } from '../lib/api';
import type { DashboardWidgets, ThemeMode, UserProfile, UserSettings } from '../types';
import { SmartNumberInput } from './SmartNumberInput';

interface ProfileSettingsProps {
  user: UserProfile;
  settings: UserSettings;
  onUserUpdated: (u: UserProfile) => void;
  onSettingsUpdated: (s: UserSettings) => void;
  onDataRestored: () => Promise<void>;
  onSignOut: () => void;
  onShowWelcome: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({
  user,
  settings,
  onUserUpdated,
  onSettingsUpdated,
  onDataRestored,
  onSignOut,
  onShowWelcome,
  onNotify,
}) => {
  const [nameDraft, setNameDraft] = useState(user.name);
  const [emailDraft, setEmailDraft] = useState(user.email || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [autoSaveNote, setAutoSaveNote] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Nutrition targets (auto-saved)
  const [proteinTarget, setProteinTarget] = useState<number | null>(settings.daily_protein_target);
  const [calorieTarget, setCalorieTarget] = useState<number | null>(settings.daily_calorie_target);
  const [carbsTarget, setCarbsTarget] = useState<number | null>(settings.daily_carbs_target);
  const [fatTarget, setFatTarget] = useState<number | null>(settings.daily_fat_target);
  const [waterTarget, setWaterTarget] = useState<number | null>(settings.daily_water_target_ml);

  const profileTimerRef = useRef<number | null>(null);
  const targetsTimerRef = useRef<number | null>(null);
  const restoringRef = useRef(false);

  useEffect(() => {
    if (!profileTimerRef.current) {
      setNameDraft(user.name);
      setEmailDraft(user.email || '');
    }
  }, [user.name, user.email]);

  useEffect(() => {
    if (!targetsTimerRef.current) {
      setProteinTarget(settings.daily_protein_target);
      setCalorieTarget(settings.daily_calorie_target);
      setCarbsTarget(settings.daily_carbs_target);
      setFatTarget(settings.daily_fat_target);
      setWaterTarget(settings.daily_water_target_ml);
    }
  }, [
    settings.daily_protein_target,
    settings.daily_calorie_target,
    settings.daily_carbs_target,
    settings.daily_fat_target,
    settings.daily_water_target_ml,
  ]);

  useEffect(() => {
    return () => {
      if (profileTimerRef.current) window.clearTimeout(profileTimerRef.current);
      if (targetsTimerRef.current) window.clearTimeout(targetsTimerRef.current);
    };
  }, []);

  // Password Security
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const updateSetting = async (patch: Partial<UserSettings>) => {
    setAutoSaveNote('saving');
    try {
      const updated = await api.patch<UserSettings>('/settings', patch);
      onSettingsUpdated(updated);
      setAutoSaveNote('saved');
    } catch (err: any) {
      setAutoSaveNote('idle');
      onNotify(err.message || 'Could not update setting', 'error');
    }
  };

  const scheduleProfileAutosave = (nextName: string, nextEmail: string) => {
    if (!nextName.trim()) return;
    setAutoSaveNote('saving');
    if (profileTimerRef.current) window.clearTimeout(profileTimerRef.current);
    profileTimerRef.current = window.setTimeout(async () => {
      try {
        const updated = await api.patch<UserProfile>('/profile', {
          name: nextName.trim(),
          email: nextEmail.trim(),
        });
        onUserUpdated(updated);
        setAutoSaveNote('saved');
      } catch (err: any) {
        setAutoSaveNote('idle');
        onNotify(err.message || 'Could not auto-save profile', 'error');
      }
    }, 500);
  };

  const scheduleNutritionTargetAutosave = (patch: Partial<UserSettings>) => {
    setAutoSaveNote('saving');
    if (targetsTimerRef.current) window.clearTimeout(targetsTimerRef.current);
    targetsTimerRef.current = window.setTimeout(async () => {
      try {
        const updated = await api.patch<UserSettings>('/settings', patch);
        onSettingsUpdated(updated);
        setAutoSaveNote('saved');
      } catch (err: any) {
        setAutoSaveNote('idle');
        onNotify(err.message || 'Could not auto-save targets', 'error');
      }
    }, 450);
  };

  const toggleWidget = async (key: keyof DashboardWidgets) => {
    const nextWidgets = {
      ...settings.dashboard_widgets,
      [key]: !settings.dashboard_widgets[key],
    };
    await updateSetting({ dashboard_widgets: nextWidgets });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await api.patch<UserProfile>('/profile', {
        name: nameDraft.trim(),
        email: emailDraft.trim(),
      });
      onUserUpdated(updated);
      onNotify('Profile updated');
    } catch (err: any) {
      onNotify(err.message || 'Could not update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      const res = await api.post<{ hasPassword: boolean }>('/auth/set-password', {
        currentPassword: currentPw || undefined,
        newPassword: newPw,
      });
      onUserUpdated({ ...user, hasPassword: res.hasPassword });
      setCurrentPw('');
      setNewPw('');
      onNotify(res.hasPassword ? 'Account password protection enabled' : 'Password lock removed');
    } catch (err: any) {
      onNotify(err.message || 'Could not update password', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      await downloadWithAuth('/backup', `kunal-gym-backup-${new Date().toISOString().slice(0, 10)}.json`);
      onNotify('Full backup downloaded');
    } catch {
      onNotify('Backup download failed', 'error');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || restoringRef.current) return;
    restoringRef.current = true;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.post('/restore', parsed);
      await onDataRestored();
      onNotify('Backup restored successfully');
    } catch (err: any) {
      onNotify(err.message || 'Invalid backup file', 'error');
    } finally {
      restoringRef.current = false;
      e.target.value = '';
    }
  };

  const ToggleRow: React.FC<{
    label: string;
    description: string;
    checked: boolean;
    onChange: () => void;
  }> = ({ label, description, checked, onChange }) => (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-[#111315] dark:text-white">{label}</div>
        <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 cursor-pointer ${
          checked ? 'bg-lime-400' : 'bg-[#D1D5DB] dark:bg-[#2C323E]'
        }`}
      >
        <div
          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111315] dark:text-white">
            Profile &amp; Settings
          </h1>
          <p className="text-sm text-[#5C6470] dark:text-[#9CA3AF]">
            Personalize appearance, dashboard widgets, reminders, targets, and backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto sm:self-start">
          {autoSaveNote !== 'idle' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-lime-400/15 text-lime-700 dark:text-lime-400 text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              {autoSaveNote === 'saving' ? 'Saving...' : 'Auto-saved'}
            </span>
          )}
          <button
            onClick={onSignOut}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] text-xs font-semibold text-[#111315] dark:text-white hover:border-red-500/40 min-h-[44px] cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out / Switch Profile</span>
          </button>
        </div>
      </div>

      {/* Athlete Profile */}
      <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5">
          <img
            src={user.avatar_url || '/images/profile_athlete_avatar_1796577770371.jpg'}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover bg-[#111317] shrink-0"
          />
          <div>
            <h2 className="font-display text-2xl font-bold">{user.name}</h2>
            <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
              CHAL {user.name.toUpperCase()}, TU KAR LEGA! 🔥
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Athlete Name (auto-saves)
            </label>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => {
                setNameDraft(e.target.value);
                scheduleProfileAutosave(e.target.value, emailDraft);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Email (auto-saves)
            </label>
            <input
              type="email"
              value={emailDraft}
              onChange={(e) => {
                setEmailDraft(e.target.value);
                scheduleProfileAutosave(nameDraft, e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] text-sm min-h-[44px]"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0B0D10] text-sm font-bold min-h-[44px] cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </section>

      {/* Daily Nutrition Targets (Auto-saved) */}
      <section className="bg-white dark:bg-[#13171E] border border-[#E2E5E9] dark:border-[#252B36] rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-2xl font-bold">Daily Nutrition &amp; Water Targets</h3>
          <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
            Changes save automatically and sync with your Diet Tracker.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Protein (g)
            </label>
            <SmartNumberInput
              value={proteinTarget}
              allowDecimal={false}
              ariaLabel="Daily protein target"
              onChangeValue={(val) => {
                setProteinTarget(val);
                if (val && val >= 10) scheduleNutritionTargetAutosave({ daily_protein_target: val });
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Calories (kcal)
            </label>
            <SmartNumberInput
              value={calorieTarget}
              allowDecimal={false}
              ariaLabel="Daily calorie target"
              onChangeValue={(val) => {
                setCalorieTarget(val);
                if (val && val >= 500) scheduleNutritionTargetAutosave({ daily_calorie_target: val });
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Carbs (g)
            </label>
            <SmartNumberInput
              value={carbsTarget}
              allowDecimal={false}
              ariaLabel="Daily carbs target"
              onChangeValue={(val) => {
                setCarbsTarget(val);
                if (val !== null && val >= 0) scheduleNutritionTargetAutosave({ daily_carbs_target: val });
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Fats (g)
            </label>
            <SmartNumberInput
              value={fatTarget}
              allowDecimal={false}
              ariaLabel="Daily fat target"
              onChangeValue={(val) => {
                setFatTarget(val);
                if (val !== null && val >= 0) scheduleNutritionTargetAutosave({ daily_fat_target: val });
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              Water (ml)
            </label>
            <SmartNumberInput
              value={waterTarget}
              allowDecimal={false}
              ariaLabel="Daily water target"
              onChangeValue={(val) => {
                setWaterTarget(val);
                if (val && val >= 500) scheduleNutritionTargetAutosave({ daily_water_target_ml: val });
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0B0D10] border border-[#E2E5E9] dark:border-[#252B36] font-mono text-sm min-h-[42px]"
            />
          </div>
        </div>
      </section>

      {/* Appearance & Customization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-2xl font-bold">Appearance &amp; Customization</h3>

          <div>
            <div className="text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-2">Theme</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['dark', 'Dark Mode'],
                  ['light', 'Light Mode'],
                  ['system', 'System'],
                ] as Array<[ThemeMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => updateSetting({ theme: mode })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer ${
                    settings.theme === mode
                      ? 'bg-lime-400 text-[#0F1114]'
                      : 'bg-[#F1F3F5] dark:bg-[#222730] text-[#111315] dark:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
            <ToggleRow
              label="Welcome Screen"
              description="Show motivational welcome screen on launch"
              checked={settings.welcome_screen_enabled}
              onChange={() =>
                updateSetting({ welcome_screen_enabled: !settings.welcome_screen_enabled })
              }
            />
            <ToggleRow
              label="Motivational Visuals"
              description="Show gym photography & CHAL KUNAL tagline"
              checked={settings.motivational_visuals_enabled}
              onChange={() =>
                updateSetting({
                  motivational_visuals_enabled: !settings.motivational_visuals_enabled,
                })
              }
            />
            <ToggleRow
              label="Sound Effects"
              description="Audio chime when completing sets, rest timer & PRs"
              checked={settings.sound_effects_enabled}
              onChange={() =>
                updateSetting({ sound_effects_enabled: !settings.sound_effects_enabled })
              }
            />
            <ToggleRow
              label="Diet Tracker"
              description="Enable Diet & Nutrition section on dashboard"
              checked={settings.diet_tracker_enabled}
              onChange={() =>
                updateSetting({ diet_tracker_enabled: !settings.diet_tracker_enabled })
              }
            />
            <ToggleRow
              label="Attendance Tracking"
              description="Enable gym attendance calendar and streaks"
              checked={settings.attendance_tracking_enabled}
              onChange={() =>
                updateSetting({
                  attendance_tracking_enabled: !settings.attendance_tracking_enabled,
                })
              }
            />
            <ToggleRow
              label="Auto-Mark Attendance on Finish"
              description="Automatically mark today present when finishing a workout"
              checked={settings.attendance_auto_on_workout}
              onChange={() =>
                updateSetting({
                  attendance_auto_on_workout: !settings.attendance_auto_on_workout,
                })
              }
            />
          </div>

          <button
            onClick={onShowWelcome}
            className="text-xs font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
          >
            Preview Welcome Screen Now
          </button>
        </section>

        {/* Notifications & Dashboard Widgets */}
        <div className="space-y-5">
          <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6">
            <h3 className="font-display text-2xl font-bold mb-2">Notifications &amp; Overload Rules</h3>
            <div className="divide-y divide-[#E2E5E9] dark:divide-[#242932]">
              <ToggleRow
                label="Workout Reminders"
                description="Show upcoming scheduled workout cues"
                checked={settings.workout_reminders_enabled}
                onChange={() =>
                  updateSetting({
                    workout_reminders_enabled: !settings.workout_reminders_enabled,
                  })
                }
              />
              <ToggleRow
                label="Performance Reminders"
                description="Notify when reps drop at matching weight"
                checked={settings.performance_reminders_enabled}
                onChange={() =>
                  updateSetting({
                    performance_reminders_enabled: !settings.performance_reminders_enabled,
                  })
                }
              />
              <ToggleRow
                label="Personal Record Notifications"
                description="Highlight new PRs upon completing a workout"
                checked={settings.pr_notifications_enabled}
                onChange={() =>
                  updateSetting({
                    pr_notifications_enabled: !settings.pr_notifications_enabled,
                  })
                }
              />
              <ToggleRow
                label="Persistent Reminders"
                description="Keep improvement reminders visible until benchmark is beaten"
                checked={settings.persistent_reminders_enabled}
                onChange={() =>
                  updateSetting({
                    persistent_reminders_enabled: !settings.persistent_reminders_enabled,
                  })
                }
              />
            </div>

            <div className="pt-3 mt-2 border-t border-[#E2E5E9] dark:border-[#242932] flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">Minimum Rep Gap for Reminder</div>
                <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
                  Minimum rep difference at same weight to trigger a reminder
                </div>
              </div>
              <select
                value={settings.min_comparison_reps}
                onChange={(e) =>
                  updateSetting({ min_comparison_reps: Number(e.target.value) })
                }
                className="shrink-0 min-w-[96px] px-3 py-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-xs font-mono min-h-[42px]"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} rep{n > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6">
            <h3 className="font-display text-2xl font-bold mb-2">Dashboard Widget Visibility</h3>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {(
                [
                  ['todayWorkout', "Today's Workout"],
                  ['attendance', 'Attendance Card'],
                  ['quickAccess', 'Quick Access Tiles'],
                  ['lastWorkout', 'Last Workout'],
                  ['weeklyActivity', 'Weekly Activity'],
                  ['upcomingWorkout', 'Upcoming Plan'],
                  ['personalRecords', 'Personal Records'],
                ] as Array<[keyof DashboardWidgets, string]>
              ).map(([key, label]) => {
                const active = settings.dashboard_widgets[key];
                return (
                  <button
                    key={key}
                    onClick={() => toggleWidget(key)}
                    className={`p-3 rounded-xl border text-xs font-semibold text-left transition-colors min-h-[44px] cursor-pointer ${
                      active
                        ? 'bg-lime-400/15 border-lime-500/50 text-lime-800 dark:text-lime-300'
                        : 'bg-[#F8F9FA] dark:bg-[#111317] border-[#E2E5E9] dark:border-[#242932] text-[#5C6470] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Data Export, Backup & Restore */}
      <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-2xl font-bold">Data Export, Backup &amp; Restore</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            onClick={() => downloadWithAuth('/export/workouts?format=csv', 'kunal-workouts.csv')}
            className="inline-flex items-center justify-center gap-2 p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-400 text-xs font-semibold min-h-[48px] cursor-pointer"
          >
            <Download className="w-4 h-4 text-lime-500" />
            <span>Export Workouts (CSV)</span>
          </button>
          <button
            onClick={() => downloadWithAuth('/export/attendance?format=csv', 'kunal-attendance.csv')}
            className="inline-flex items-center justify-center gap-2 p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-400 text-xs font-semibold min-h-[48px] cursor-pointer"
          >
            <Download className="w-4 h-4 text-lime-500" />
            <span>Export Attendance (CSV)</span>
          </button>
          <button
            onClick={() => downloadWithAuth('/export/nutrition?format=csv', 'kunal-nutrition.csv')}
            className="inline-flex items-center justify-center gap-2 p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#111317] border border-[#E2E5E9] dark:border-[#2A2F38] hover:border-lime-400 text-xs font-semibold min-h-[48px] cursor-pointer"
          >
            <Download className="w-4 h-4 text-lime-500" />
            <span>Export Nutrition (CSV)</span>
          </button>
          <button
            onClick={handleDownloadBackup}
            className="inline-flex items-center justify-center gap-2 p-3.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] text-xs font-semibold min-h-[48px] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Backup All Data (JSON)</span>
          </button>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E5E9] dark:border-[#242932]">
          <div className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
            Restore from a previously exported JSON backup file:
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F1F3F5] dark:bg-[#222730] text-xs font-semibold cursor-pointer min-h-[42px]">
            <Upload className="w-4 h-4" />
            <span>Restore Backup JSON</span>
            <input type="file" accept="application/json,.json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
      </section>

      {/* Account Password Lock */}
      <section className="bg-white dark:bg-[#171A1F] border border-[#E2E5E9] dark:border-[#2A2F38] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-lime-500" />
          <h3 className="font-display text-2xl font-bold">Account Lock</h3>
        </div>
        <p className="text-xs text-[#5C6470] dark:text-[#9CA3AF]">
          {user.hasPassword
            ? 'Password protection is active. Leave New Password blank to remove the lock.'
            : 'No password set. Optionally add a password so signing back in requires verification.'}
        </p>

        <form onSubmit={handleSavePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          {user.hasPassword && (
            <div>
              <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
                Current Password
              </label>
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#5C6470] dark:text-[#9CA3AF] mb-1">
              {user.hasPassword ? 'New Password (blank to remove)' : 'Set Password'}
            </label>
            <input
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="Min 4 characters"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#0F1114] border border-[#E2E5E9] dark:border-[#2A2F38] text-sm min-h-[44px]"
            />
          </div>
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#222730] text-white text-sm font-semibold min-h-[44px] cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>{pwSaving ? 'Updating...' : 'Update Lock'}</span>
          </button>
        </form>
      </section>
    </div>
  );
};
