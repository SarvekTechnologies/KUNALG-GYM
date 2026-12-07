-- Kunal's Gym Tracker — Supabase PostgreSQL Schema
-- Run this SQL once in your Supabase SQL Editor before using the app.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  avatar_url TEXT NOT NULL DEFAULT '/images/profile_athlete_avatar_1796577770371.jpg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark',
  welcome_screen_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  motivational_visuals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sound_effects_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  diet_tracker_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  attendance_tracking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  workout_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  performance_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  pr_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  persistent_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  min_comparison_reps INTEGER NOT NULL DEFAULT 1,
  attendance_auto_on_workout BOOLEAN NOT NULL DEFAULT TRUE,
  location_checkin_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  dashboard_widgets_json JSONB NOT NULL DEFAULT '{"todayWorkout":true,"attendance":true,"lastWorkout":true,"weeklyActivity":true,"personalRecords":true,"upcomingWorkout":true,"quickAccess":true}'::jsonb,
  daily_protein_target INTEGER NOT NULL DEFAULT 150,
  daily_calorie_target INTEGER NOT NULL DEFAULT 2500,
  daily_carbs_target INTEGER NOT NULL DEFAULT 280,
  daily_fat_target INTEGER NOT NULL DEFAULT 75,
  daily_water_target_ml INTEGER NOT NULL DEFAULT 3500
);

-- Permanent Central Exercise Library (Independent Identity)
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Barbell',
  muscle_group TEXT NOT NULL DEFAULT 'Chest',
  image_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workout_splits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workout_days (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  split_id TEXT REFERENCES workout_splits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Strength',
  sort_order INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workout_day_exercises (
  id TEXT PRIMARY KEY,
  workout_day_id TEXT NOT NULL REFERENCES workout_days(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  target_sets INTEGER NOT NULL DEFAULT 3,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS workout_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workout_day_id TEXT REFERENCES workout_days(id) ON DELETE SET NULL,
  workout_day_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Strength',
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  session_date TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS session_exercises (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS exercise_sets (
  id TEXT PRIMARY KEY,
  session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL,
  weight DOUBLE PRECISION,
  reps INTEGER,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_pr BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS personal_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES workout_sessions(id) ON DELETE SET NULL,
  max_weight DOUBLE PRECISION NOT NULL DEFAULT 0,
  reps_at_max_weight INTEGER NOT NULL DEFAULT 0,
  max_reps INTEGER NOT NULL DEFAULT 0,
  estimated_1rm DOUBLE PRECISION NOT NULL DEFAULT 0,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, exercise_id)
);

CREATE TABLE IF NOT EXISTS workout_schedules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheduled_date TEXT NOT NULL,
  workout_day_id TEXT REFERENCES workout_days(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Strength',
  status TEXT NOT NULL DEFAULT 'planned',
  assigned_exercise_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  arrival_time TEXT NOT NULL DEFAULT '',
  departure_time TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE TABLE IF NOT EXISTS nutrition_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date TEXT NOT NULL,
  meal_type TEXT NOT NULL DEFAULT 'Snacks',
  food_name TEXT NOT NULL,
  quantity TEXT NOT NULL DEFAULT '1 serving',
  protein DOUBLE PRECISION NOT NULL DEFAULT 0,
  calories DOUBLE PRECISION NOT NULL DEFAULT 0,
  carbs DOUBLE PRECISION NOT NULL DEFAULT 0,
  fats DOUBLE PRECISION NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS water_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  amount_ml INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, log_date)
);

CREATE TABLE IF NOT EXISTS dismissed_reminders (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  dismissed_for_session_id TEXT NOT NULL,
  PRIMARY KEY (user_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS idx_exercises_user ON exercises(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_status ON workout_sessions(user_id, status, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_session_exercises_ex ON session_exercises(exercise_id);
CREATE INDEX IF NOT EXISTS idx_schedules_user_date ON workout_schedules(user_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_records(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_nutrition_user_date ON nutrition_entries(user_id, entry_date);

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
