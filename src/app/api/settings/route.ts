import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  formatSettingsRow,
  normalizePlannerConfig,
  pickDashboardWidgets,
} from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return jsonError('Settings not found', 404);
    return NextResponse.json(formatSettingsRow(data));
  });
}

export async function PATCH(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data: current, error } = await sb
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!current) return jsonError('Settings not found', 404);

    const b = await req.json();
    const toBool = (val: unknown, fallback: boolean) => (typeof val === 'boolean' ? val : Boolean(fallback));
    const toPosInt = (val: unknown, fallback: number, min = 1, max = 50000) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : fallback;
    };

    const currentRawWidgets =
      typeof current.dashboard_widgets_json === 'string'
        ? JSON.parse(current.dashboard_widgets_json || '{}')
        : current.dashboard_widgets_json || {};

    const nextWidgets = pickDashboardWidgets(
      b.dashboard_widgets && typeof b.dashboard_widgets === 'object'
        ? { ...currentRawWidgets, ...b.dashboard_widgets }
        : currentRawWidgets
    );
    const nextPlannerConfig = normalizePlannerConfig(
      b.planner_config && typeof b.planner_config === 'object'
        ? b.planner_config
        : currentRawWidgets.__planner_config
    );

    const nextPayload = {
      theme: ['dark', 'light', 'system'].includes(b.theme) ? b.theme : current.theme,
      welcome_screen_enabled: toBool(b.welcome_screen_enabled, current.welcome_screen_enabled),
      motivational_visuals_enabled: toBool(b.motivational_visuals_enabled, current.motivational_visuals_enabled),
      sound_effects_enabled: toBool(b.sound_effects_enabled, current.sound_effects_enabled),
      diet_tracker_enabled: toBool(b.diet_tracker_enabled, current.diet_tracker_enabled),
      attendance_tracking_enabled: toBool(b.attendance_tracking_enabled, current.attendance_tracking_enabled),
      workout_reminders_enabled: toBool(b.workout_reminders_enabled, current.workout_reminders_enabled),
      performance_reminders_enabled: toBool(b.performance_reminders_enabled, current.performance_reminders_enabled),
      pr_notifications_enabled: toBool(b.pr_notifications_enabled, current.pr_notifications_enabled),
      persistent_reminders_enabled: toBool(b.persistent_reminders_enabled, current.persistent_reminders_enabled),
      min_comparison_reps: toPosInt(b.min_comparison_reps, current.min_comparison_reps, 0, 100),
      attendance_auto_on_workout: toBool(b.attendance_auto_on_workout, current.attendance_auto_on_workout),
      location_checkin_enabled: toBool(b.location_checkin_enabled, current.location_checkin_enabled),
      dashboard_widgets_json: {
        ...nextWidgets,
        __planner_config: nextPlannerConfig,
      },
      daily_protein_target: toPosInt(b.daily_protein_target, current.daily_protein_target, 10, 1000),
      daily_calorie_target: toPosInt(b.daily_calorie_target, current.daily_calorie_target, 500, 15000),
      daily_carbs_target: toPosInt(b.daily_carbs_target, current.daily_carbs_target, 0, 2000),
      daily_fat_target: toPosInt(b.daily_fat_target, current.daily_fat_target, 0, 1000),
      daily_water_target_ml: toPosInt(b.daily_water_target_ml, current.daily_water_target_ml, 500, 15000),
    };

    const { data: updated, error: upErr } = await sb
      .from('user_settings')
      .update(nextPayload)
      .eq('user_id', userId)
      .select()
      .single();
    if (upErr) throw upErr;

    return NextResponse.json(formatSettingsRow(updated));
  });
}
