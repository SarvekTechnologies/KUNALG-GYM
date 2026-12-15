export type ThemeMode = 'dark' | 'light' | 'system';

export type ComparisonMode = 'combined' | 'reps' | 'weight' | 'matching_set';

export interface DashboardWidgets {
  todayWorkout: boolean;
  attendance: boolean;
  lastWorkout: boolean;
  weeklyActivity: boolean;
  personalRecords: boolean;
  upcomingWorkout: boolean;
  quickAccess: boolean;
  welcomeDismissed?: boolean;
}

export interface PlannerRotationSlot {
  title: string;
  category: string;
  workoutDayId: string | null;
  exerciseIds: string[];
  alternateEnabled: boolean;
  alternateTitle: string;
  alternateExerciseIds: string[];
  notes: string;
}

export interface WorkoutMismatchInfo {
  scheduleId: string;
  scheduledDate: string;
  plannedTitle: string;
  plannedCategory: string;
  plannedWorkoutDayId: string | null;
  plannedExerciseCount: number;
  performedSessionId: string;
  performedTitle: string;
  performedCategory: string;
  performedWorkoutDayId: string | null;
  performedExerciseIds: string[];
  performedExerciseNames: string[];
  matchingUpcomingSchedule?: {
    id: string;
    scheduled_date: string;
    title: string;
  } | null;
}

export interface ReschedulePreviewDay {
  date: string;
  weekdayShort: string;
  isRestDay: boolean;
  before: {
    id: string | null;
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
  };
  after: {
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
    changeNote?: string;
  };
  changed: boolean;
}

export interface FinishWorkoutResponse {
  session: WorkoutSession;
  newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>;
  mismatch: WorkoutMismatchInfo | null;
}

export interface PlannerConfig {
  fixedRestWeekdays: number[];
  autoShiftOnAbsent: boolean;
  repeatDaysSpan: number;
  cycleSlots: PlannerRotationSlot[];
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar_url: string;
  hasPassword: boolean;
  created_at?: string;
}

export interface UserSettings {
  user_id: string;
  theme: ThemeMode;
  welcome_screen_enabled: boolean;
  motivational_visuals_enabled: boolean;
  sound_effects_enabled: boolean;
  diet_tracker_enabled: boolean;
  attendance_tracking_enabled: boolean;
  workout_reminders_enabled: boolean;
  performance_reminders_enabled: boolean;
  pr_notifications_enabled: boolean;
  persistent_reminders_enabled: boolean;
  min_comparison_reps: number;
  attendance_auto_on_workout: boolean;
  location_checkin_enabled: boolean;
  dashboard_widgets: DashboardWidgets;
  planner_config?: PlannerConfig;
  daily_protein_target: number;
  daily_calorie_target: number;
  daily_carbs_target: number;
  daily_fat_target: number;
  daily_water_target_ml: number;
}

export interface ExerciseSet {
  id: string;
  session_exercise_id?: string;
  set_number: number;
  weight: number | null;
  reps: number | null;
  completed: number;
  is_pr: number;
  notes: string;
}

export interface WorkoutMismatchInfo {
  scheduleId: string;
  scheduledDate: string;
  plannedTitle: string;
  plannedCategory: string;
  plannedWorkoutDayId: string | null;
  plannedExerciseCount: number;
  performedSessionId: string;
  performedTitle: string;
  performedCategory: string;
  performedWorkoutDayId: string | null;
  performedExerciseIds: string[];
  performedExerciseNames: string[];
  matchingUpcomingSchedule?: {
    id: string;
    scheduled_date: string;
    title: string;
  } | null;
}

export interface ReschedulePreviewDay {
  date: string;
  weekdayShort: string;
  isRestDay: boolean;
  before: {
    id: string | null;
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
  };
  after: {
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
    changeNote?: string;
  };
  changed: boolean;
}

export interface FinishWorkoutResponse {
  session: WorkoutSession;
  newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>;
  mismatch: WorkoutMismatchInfo | null;
}

export interface PreviousExerciseSession {
  sessionId: string;
  sessionDate: string;
  workoutDayName: string;
  completedAt: string;
  notes: string;
  sets: ExerciseSet[];
}

export interface PersonalRecord {
  id: string;
  user_id: string;
  exercise_id: string;
  exercise_name?: string;
  muscle_group?: string;
  category?: string;
  image_url?: string;
  session_id: string | null;
  max_weight: number;
  reps_at_max_weight: number;
  max_reps: number;
  estimated_1rm: number;
  achieved_at: string;
}

export interface Exercise {
  id: string;
  user_id: string;
  name: string;
  category: string;
  muscle_group: string;
  image_url: string;
  notes: string;
  created_at: string;
  latestSession: PreviousExerciseSession | null;
  personalRecord: PersonalRecord | null;
  templateDays: Array<{ id: string; name: string }>;
  completedSessionsCount: number;
}

export interface RoutineExerciseTarget {
  target_sets: number;
  target_reps: number | null;
  target_weight: number | null;
  target_duration_seconds: number | null;
  notes: string;
}

export interface DailyRoutineMeta {
  estimated_duration_minutes: number | null;
  exercises: Record<string, RoutineExerciseTarget>;
}

export interface WorkoutDayExerciseLink {
  id: string;
  workout_day_id: string;
  exercise_id: string;
  sort_order: number;
  target_sets: number;
  target_reps?: number | null;
  target_weight?: number | null;
  target_duration_seconds?: number | null;
  notes: string;
  name: string;
  category: string;
  muscle_group: string;
  image_url: string;
  exercise_notes: string;
  latestSession: PreviousExerciseSession | null;
}

export interface WorkoutDay {
  id: string;
  user_id: string;
  split_id: string | null;
  name: string;
  category: string;
  sort_order: number;
  notes: string;
  estimated_duration_minutes?: number | null;
  created_at: string;
  exercises: WorkoutDayExerciseLink[];
}

export interface WorkoutSplit {
  id: string;
  user_id: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
  days: WorkoutDay[];
}

export interface SessionExercise {
  id: string;
  session_id: string;
  exercise_id: string;
  sort_order: number;
  notes: string;
  exercise_name: string;
  exercise_category: string;
  muscle_group: string;
  image_url: string;
  library_notes: string;
  sets: ExerciseSet[];
  previousSession: PreviousExerciseSession | null;
  personalRecord: PersonalRecord | null;
  reminderDismissedForSessionId: string | null;
  routineTargets?: RoutineExerciseTarget | null;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  workout_day_id: string | null;
  schedule_id?: string | null;
  workout_day_name: string;
  category: string;
  status: 'in_progress' | 'completed';
  started_at: string;
  completed_at: string | null;
  session_date: string;
  duration_seconds: number;
  notes: string;
  exercises: SessionExercise[];
}

export interface HistorySession {
  id: string;
  workout_day_id: string | null;
  workout_day_name: string;
  category: string;
  status: 'completed';
  started_at: string;
  completed_at: string;
  session_date: string;
  duration_seconds: number;
  notes: string;
  exercises: Array<{
    id: string;
    session_id: string;
    exercise_id: string;
    sort_order: number;
    notes: string;
    exercise_name: string;
    exercise_category: string;
    muscle_group: string;
    image_url: string;
    sets: ExerciseSet[];
  }>;
}

export interface ExerciseProgressPoint {
  sessionId: string;
  date: string;
  workoutDayName: string;
  maxWeight: number;
  totalReps: number;
  maxReps: number;
  totalSets: number;
  totalVolume: number;
  estimated1RM: number;
  sets: Array<{ set_number: number; weight: number | null; reps: number | null; is_pr: number }>;
  notes: string;
}

export interface WorkoutMismatchInfo {
  scheduleId: string;
  scheduledDate: string;
  plannedTitle: string;
  plannedCategory: string;
  plannedWorkoutDayId: string | null;
  plannedExerciseCount: number;
  performedSessionId: string;
  performedTitle: string;
  performedCategory: string;
  performedWorkoutDayId: string | null;
  performedExerciseIds: string[];
  performedExerciseNames: string[];
  matchingUpcomingSchedule?: {
    id: string;
    scheduled_date: string;
    title: string;
  } | null;
}

export interface ReschedulePreviewDay {
  date: string;
  weekdayShort: string;
  isRestDay: boolean;
  before: {
    id: string | null;
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
  };
  after: {
    title: string;
    category: string;
    status: 'planned' | 'rest' | 'missed' | 'completed' | 'none';
    exerciseCount: number;
    changeNote?: string;
  };
  changed: boolean;
}

export interface FinishWorkoutResponse {
  session: WorkoutSession;
  newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>;
  mismatch: WorkoutMismatchInfo | null;
}

export interface ExerciseProgressResponse {
  exercise: Exercise;
  personalRecord: PersonalRecord | null;
  historyPoints: ExerciseProgressPoint[];
}

export interface ScheduleItem {
  id: string;
  scheduled_date: string;
  workout_day_id: string | null;
  title: string;
  category: string;
  status: 'planned' | 'rest' | 'missed' | 'completed';
  computedStatus: 'planned' | 'rest' | 'missed' | 'completed';
  assigned_exercise_ids_json: string;
  assignedExercises: Array<{ id: string; name: string; muscle_group: string; category: string }>;
  notes: string;
}

export interface AttendanceRecord {
  id: string;
  date: string;
  status: 'present' | 'rest' | 'missed';
  arrival_time: string;
  departure_time: string;
  duration_minutes: number | null;
  notes: string;
  updated_at: string;
}

export interface AttendanceResponse {
  records: AttendanceRecord[];
  stats: {
    totalVisits: number;
    totalRestDays: number;
    totalMissedDays: number;
    currentStreak: number;
    longestStreak: number;
  };
}

export interface NutritionEntry {
  id: string;
  entry_date: string;
  meal_type: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  food_name: string;
  quantity: string;
  protein: number;
  calories: number;
  carbs: number;
  fats: number;
  notes: string;
  created_at: string;
}

export interface NutritionResponse {
  date: string;
  entries: NutritionEntry[];
  totals: {
    protein: number;
    calories: number;
    carbs: number;
    fats: number;
  };
  waterMl: number;
  recentMeals: Array<{
    food_name: string;
    meal_type: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
    quantity: string;
    protein: number;
    calories: number;
    carbs: number;
    fats: number;
  }>;
}
