module.exports=[(()=>{"use strict";return["[project]/src/app/api/auth/status/route.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "GET",
    ()=>GET
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/api-handler.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/gym-repo.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
;
;
async function GET() {
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["isSupabaseConfigured"])()) {
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            configured: false,
            users: []
        });
    }
    try {
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["ensureSeededDefaultUser"])();
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const { data, error } = await sb.from("users").select("id, name, email, avatar_url, password_hash").order("created_at", {
            ascending: true
        });
        if (error) throw error;
        const users = (data || []).map((u)=>({
                id: u.id,
                name: u.name,
                email: u.email,
                avatar_url: u.avatar_url,
                has_password: u.password_hash ? 1 : 0
            }));
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            configured: true,
            users
        });
    } catch (err) {
        // console.log("GET /api/auth/status", err);
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["handleRouteError"])(err);
    }
}
}),"[project]/src/lib/api-handler.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "handleRouteError",
    ()=>handleRouteError,
    "jsonError",
    ()=>jsonError,
    "withAuth",
    ()=>withAuth
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$server$2d$auth$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/server-auth.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
;
function jsonError(message, status = 400, extra) {
    return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
        error: message,
        ...extra
    }, {
        status
    });
}
function handleRouteError(err) {
    const formatted = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["formatDbError"])(err);
    return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
        error: formatted.message,
        code: formatted.code
    }, {
        status: formatted.status
    });
}
async function withAuth(req, handler) {
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["isSupabaseConfigured"])()) {
        return jsonError('Supabase environment variables are not configured yet.', 503, {
            code: 'SUPABASE_NOT_CONFIGURED'
        });
    }
    try {
        const userId = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$server$2d$auth$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["requireUserId"])(req);
        if (!userId) {
            return jsonError('Authentication required', 401);
        }
        return await handler(userId);
    } catch (err) {
        return handleRouteError(err);
    }
}
}),"[project]/src/lib/gym-repo.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "DEFAULT_DASHBOARD_WIDGETS",
    ()=>DEFAULT_DASHBOARD_WIDGETS,
    "ensureSeededDefaultUser",
    ()=>ensureSeededDefaultUser,
    "formatSettingsRow",
    ()=>formatSettingsRow,
    "getLatestCompletedExercisePerformance",
    ()=>getLatestCompletedExercisePerformance,
    "getLocalToday",
    ()=>getLocalToday,
    "hydrateSession",
    ()=>hydrateSession,
    "normalizeSet",
    ()=>normalizeSet,
    "recalculatePersonalRecordForExercise",
    ()=>recalculatePersonalRecordForExercise,
    "sanitizeImageUrl",
    ()=>sanitizeImageUrl,
    "seedUserDefaults",
    ()=>seedUserDefaults,
    "toCsv",
    ()=>toCsv,
    "uid",
    ()=>uid
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/node:crypto [external] (node:crypto, cjs)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
const DEFAULT_DASHBOARD_WIDGETS = {
    todayWorkout: true,
    attendance: true,
    lastWorkout: true,
    weeklyActivity: true,
    personalRecords: true,
    upcomingWorkout: true,
    quickAccess: true
};
function uid(prefix) {
    return `${prefix}_${__TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].randomUUID().replace(/-/g, '').slice(0, 12)}`;
}
function getLocalToday() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
function sanitizeImageUrl(url) {
    if (typeof url !== 'string' || !url.trim()) return '';
    const trimmed = url.trim();
    if (trimmed.startsWith('/images/') || trimmed.startsWith('/src/assets/')) return trimmed;
    if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
        return trimmed;
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return trimmed;
        }
    } catch  {
        return '';
    }
    return '';
}
function normalizeSet(s) {
    return {
        ...s,
        completed: s.completed ? 1 : 0,
        is_pr: s.is_pr ? 1 : 0
    };
}
function formatSettingsRow(row) {
    return {
        ...row,
        welcome_screen_enabled: Boolean(row.welcome_screen_enabled),
        motivational_visuals_enabled: Boolean(row.motivational_visuals_enabled),
        sound_effects_enabled: Boolean(row.sound_effects_enabled),
        diet_tracker_enabled: Boolean(row.diet_tracker_enabled),
        attendance_tracking_enabled: Boolean(row.attendance_tracking_enabled),
        workout_reminders_enabled: Boolean(row.workout_reminders_enabled),
        performance_reminders_enabled: Boolean(row.performance_reminders_enabled),
        pr_notifications_enabled: Boolean(row.pr_notifications_enabled),
        persistent_reminders_enabled: Boolean(row.persistent_reminders_enabled),
        attendance_auto_on_workout: Boolean(row.attendance_auto_on_workout),
        location_checkin_enabled: Boolean(row.location_checkin_enabled),
        dashboard_widgets: typeof row.dashboard_widgets_json === 'string' ? JSON.parse(row.dashboard_widgets_json) : row.dashboard_widgets_json || DEFAULT_DASHBOARD_WIDGETS
    };
}
async function ensureSeededDefaultUser() {
    const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
    const { count, error } = await sb.from('users').select('id', {
        count: 'exact',
        head: true
    });
    if (error) throw error;
    if ((count ?? 0) === 0) {
        const { error: insErr } = await sb.from('users').insert({
            id: 'user_kunal',
            name: 'Kunal',
            email: 'bansalg6376@gmail.com',
            password_hash: null,
            avatar_url: '/images/profile_athlete_avatar_1796577770371.jpg',
            created_at: new Date().toISOString()
        });
        if (insErr) throw insErr;
        await seedUserDefaults('user_kunal');
    }
}
async function seedUserDefaults(userId) {
    const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
    const now = new Date().toISOString();
    const { data: existingSettings } = await sb.from('user_settings').select('user_id').eq('user_id', userId).maybeSingle();
    if (!existingSettings) {
        const { error: sErr } = await sb.from('user_settings').insert({
            user_id: userId,
            theme: 'dark',
            welcome_screen_enabled: false,
            motivational_visuals_enabled: true,
            sound_effects_enabled: true,
            diet_tracker_enabled: true,
            attendance_tracking_enabled: true,
            workout_reminders_enabled: true,
            performance_reminders_enabled: true,
            pr_notifications_enabled: true,
            persistent_reminders_enabled: true,
            min_comparison_reps: 1,
            attendance_auto_on_workout: true,
            location_checkin_enabled: false,
            dashboard_widgets_json: DEFAULT_DASHBOARD_WIDGETS,
            daily_protein_target: 150,
            daily_calorie_target: 2500,
            daily_carbs_target: 280,
            daily_fat_target: 75,
            daily_water_target_ml: 3500
        });
        if (sErr) throw sErr;
    }
    const { count: exCount } = await sb.from('exercises').select('id', {
        count: 'exact',
        head: true
    }).eq('user_id', userId);
    if ((exCount ?? 0) === 0) {
        const IMG_BENCH = '/images/workout_strength_bench_1796577769543.jpg';
        const IMG_DUMBBELL = '/images/workout_dumbbell_rack_1796577769649.jpg';
        const IMG_PULL = '/images/workout_pull_back_1796577770506.jpg';
        const IMG_LEGS = '/images/workout_legs_squat_1796577769993.jpg';
        const prefix = userId === 'user_kunal' ? '' : `${userId}_`;
        const ex = (slug)=>`${prefix}ex_${slug}`;
        const starterExercises = [
            {
                id: ex('bench_press'),
                name: 'Bench Press',
                category: 'Barbell',
                muscle_group: 'Chest',
                image_url: IMG_BENCH,
                notes: 'Retract shoulder blades, controlled descent to mid-chest.'
            },
            {
                id: ex('incline_db_press'),
                name: 'Incline Dumbbell Press',
                category: 'Dumbbell',
                muscle_group: 'Chest',
                image_url: IMG_DUMBBELL,
                notes: '30-degree bench angle for upper chest focus.'
            },
            {
                id: ex('shoulder_press'),
                name: 'Overhead Shoulder Press',
                category: 'Dumbbell',
                muscle_group: 'Shoulders',
                image_url: IMG_DUMBBELL,
                notes: 'Brace core, avoid excessive lower back arch.'
            },
            {
                id: ex('lateral_raises'),
                name: 'Lateral Raises',
                category: 'Dumbbell',
                muscle_group: 'Shoulders',
                image_url: IMG_DUMBBELL,
                notes: 'Lead with elbows, slight forward lean.'
            },
            {
                id: ex('tricep_pushdown'),
                name: 'Cable Tricep Pushdown',
                category: 'Cable',
                muscle_group: 'Arms',
                image_url: IMG_PULL,
                notes: 'Keep elbows pinned at sides.'
            },
            {
                id: ex('cable_chest_fly'),
                name: 'Cable Chest Fly',
                category: 'Cable',
                muscle_group: 'Chest',
                image_url: IMG_PULL,
                notes: 'Full stretch at top, squeeze across chest.'
            },
            {
                id: ex('lat_pulldown'),
                name: 'Lat Pulldown',
                category: 'Cable',
                muscle_group: 'Back',
                image_url: IMG_PULL,
                notes: 'Drive elbows down toward hips.'
            },
            {
                id: ex('barbell_row'),
                name: 'Barbell Bent-Over Row',
                category: 'Barbell',
                muscle_group: 'Back',
                image_url: IMG_BENCH,
                notes: 'Neutral spine, pull toward lower ribs.'
            },
            {
                id: ex('seated_cable_row'),
                name: 'Seated Cable Row',
                category: 'Cable',
                muscle_group: 'Back',
                image_url: IMG_PULL,
                notes: 'Pause briefly at full contraction.'
            },
            {
                id: ex('face_pulls'),
                name: 'Face Pulls',
                category: 'Cable',
                muscle_group: 'Shoulders',
                image_url: IMG_PULL,
                notes: 'External rotation at end range for rear delts.'
            },
            {
                id: ex('bicep_curl'),
                name: 'Dumbbell Bicep Curl',
                category: 'Dumbbell',
                muscle_group: 'Arms',
                image_url: IMG_DUMBBELL,
                notes: 'Controlled eccentric, zero swinging.'
            },
            {
                id: ex('hammer_curl'),
                name: 'Hammer Curl',
                category: 'Dumbbell',
                muscle_group: 'Arms',
                image_url: IMG_DUMBBELL,
                notes: 'Neutral grip for brachialis and forearm thickness.'
            },
            {
                id: ex('barbell_squat'),
                name: 'Barbell Back Squat',
                category: 'Barbell',
                muscle_group: 'Legs',
                image_url: IMG_LEGS,
                notes: 'Break at hips and knees together, hit parallel or below.'
            },
            {
                id: ex('romanian_deadlift'),
                name: 'Romanian Deadlift',
                category: 'Barbell',
                muscle_group: 'Legs',
                image_url: IMG_LEGS,
                notes: 'Hinge at hips, keep bar close to shins.'
            },
            {
                id: ex('leg_press'),
                name: 'Leg Press',
                category: 'Machine',
                muscle_group: 'Legs',
                image_url: IMG_LEGS,
                notes: 'Full knee flexion without lower back lifting off pad.'
            },
            {
                id: ex('leg_curl'),
                name: 'Seated Leg Curl',
                category: 'Machine',
                muscle_group: 'Legs',
                image_url: IMG_LEGS,
                notes: 'Control the return phase.'
            },
            {
                id: ex('calf_raise'),
                name: 'Standing Calf Raise',
                category: 'Machine',
                muscle_group: 'Legs',
                image_url: IMG_LEGS,
                notes: '2-second pause at bottom stretch.'
            },
            {
                id: ex('hanging_leg_raise'),
                name: 'Hanging Leg Raise',
                category: 'Bodyweight',
                muscle_group: 'Core',
                image_url: IMG_PULL,
                notes: 'Curl pelvis up, minimize swing.'
            }
        ].map((item)=>({
                ...item,
                user_id: userId,
                created_at: now
            }));
        const { error: exErr } = await sb.from('exercises').insert(starterExercises);
        if (exErr) throw exErr;
        const sp = (slug)=>`${prefix}split_${slug}`;
        const dy = (slug)=>`${prefix}day_${slug}`;
        const wde = (slug)=>`${prefix}wde_${slug}`;
        const splitsRows = [
            {
                id: sp('ppl'),
                user_id: userId,
                name: 'Push / Pull / Legs',
                description: 'High-frequency strength & hypertrophy split with varied Push rotations.',
                is_active: true,
                created_at: now
            },
            {
                id: sp('ul'),
                user_id: userId,
                name: 'Upper / Lower',
                description: '4-day balanced strength & hypertrophy split.',
                is_active: false,
                created_at: now
            },
            {
                id: sp('fb'),
                user_id: userId,
                name: 'Full Body',
                description: '3-day compound-focused strength routine.',
                is_active: false,
                created_at: now
            },
            {
                id: sp('bro'),
                user_id: userId,
                name: 'Bro Split',
                description: 'Dedicated body-part focus across the week.',
                is_active: false,
                created_at: now
            }
        ];
        await sb.from('workout_splits').insert(splitsRows);
        const daysRows = [
            {
                id: dy('push_1'),
                user_id: userId,
                split_id: sp('ppl'),
                name: 'Push Day 1',
                category: 'Push',
                sort_order: 0,
                notes: 'Heavy flat bench focus',
                created_at: now
            },
            {
                id: dy('push_2'),
                user_id: userId,
                split_id: sp('ppl'),
                name: 'Push Day 2',
                category: 'Push',
                sort_order: 1,
                notes: 'Overhead & lateral focus',
                created_at: now
            },
            {
                id: dy('push_3'),
                user_id: userId,
                split_id: sp('ppl'),
                name: 'Push Day 3',
                category: 'Push',
                sort_order: 2,
                notes: 'Bench & upper chest progression',
                created_at: now
            },
            {
                id: dy('pull_1'),
                user_id: userId,
                split_id: sp('ppl'),
                name: 'Pull Day 1',
                category: 'Pull',
                sort_order: 3,
                notes: 'Back width, thickness & biceps',
                created_at: now
            },
            {
                id: dy('legs_1'),
                user_id: userId,
                split_id: sp('ppl'),
                name: 'Leg Day 1',
                category: 'Legs',
                sort_order: 4,
                notes: 'Squats & posterior chain',
                created_at: now
            },
            {
                id: dy('upper_a'),
                user_id: userId,
                split_id: sp('ul'),
                name: 'Upper Body A',
                category: 'Upper',
                sort_order: 0,
                notes: 'Horizontal push/pull emphasis',
                created_at: now
            },
            {
                id: dy('lower_a'),
                user_id: userId,
                split_id: sp('ul'),
                name: 'Lower Body A',
                category: 'Lower',
                sort_order: 1,
                notes: 'Quad & hamstring strength',
                created_at: now
            },
            {
                id: dy('fb_a'),
                user_id: userId,
                split_id: sp('fb'),
                name: 'Full Body A',
                category: 'Full Body',
                sort_order: 0,
                notes: 'Core compound lifts',
                created_at: now
            },
            {
                id: dy('bro_chest'),
                user_id: userId,
                split_id: sp('bro'),
                name: 'Chest Day',
                category: 'Chest',
                sort_order: 0,
                notes: 'All chest angles',
                created_at: now
            },
            {
                id: dy('bro_back'),
                user_id: userId,
                split_id: sp('bro'),
                name: 'Back Day',
                category: 'Back',
                sort_order: 1,
                notes: 'Width & thickness',
                created_at: now
            }
        ];
        await sb.from('workout_days').insert(daysRows);
        const wdeRows = [
            {
                id: wde('p1_1'),
                workout_day_id: dy('push_1'),
                exercise_id: ex('bench_press'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('p1_2'),
                workout_day_id: dy('push_1'),
                exercise_id: ex('incline_db_press'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('p1_3'),
                workout_day_id: dy('push_1'),
                exercise_id: ex('shoulder_press'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('p1_4'),
                workout_day_id: dy('push_1'),
                exercise_id: ex('tricep_pushdown'),
                sort_order: 3,
                target_sets: 3
            },
            {
                id: wde('p2_1'),
                workout_day_id: dy('push_2'),
                exercise_id: ex('shoulder_press'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('p2_2'),
                workout_day_id: dy('push_2'),
                exercise_id: ex('lateral_raises'),
                sort_order: 1,
                target_sets: 4
            },
            {
                id: wde('p2_3'),
                workout_day_id: dy('push_2'),
                exercise_id: ex('cable_chest_fly'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('p2_4'),
                workout_day_id: dy('push_2'),
                exercise_id: ex('tricep_pushdown'),
                sort_order: 3,
                target_sets: 3
            },
            {
                id: wde('p3_1'),
                workout_day_id: dy('push_3'),
                exercise_id: ex('bench_press'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('p3_2'),
                workout_day_id: dy('push_3'),
                exercise_id: ex('incline_db_press'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('p3_3'),
                workout_day_id: dy('push_3'),
                exercise_id: ex('lateral_raises'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('pl1_1'),
                workout_day_id: dy('pull_1'),
                exercise_id: ex('lat_pulldown'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('pl1_2'),
                workout_day_id: dy('pull_1'),
                exercise_id: ex('barbell_row'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('pl1_3'),
                workout_day_id: dy('pull_1'),
                exercise_id: ex('face_pulls'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('pl1_4'),
                workout_day_id: dy('pull_1'),
                exercise_id: ex('bicep_curl'),
                sort_order: 3,
                target_sets: 3
            },
            {
                id: wde('lg1_1'),
                workout_day_id: dy('legs_1'),
                exercise_id: ex('barbell_squat'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('lg1_2'),
                workout_day_id: dy('legs_1'),
                exercise_id: ex('romanian_deadlift'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('lg1_3'),
                workout_day_id: dy('legs_1'),
                exercise_id: ex('leg_press'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('lg1_4'),
                workout_day_id: dy('legs_1'),
                exercise_id: ex('calf_raise'),
                sort_order: 3,
                target_sets: 4
            },
            {
                id: wde('ua_1'),
                workout_day_id: dy('upper_a'),
                exercise_id: ex('bench_press'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('ua_2'),
                workout_day_id: dy('upper_a'),
                exercise_id: ex('barbell_row'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('ua_3'),
                workout_day_id: dy('upper_a'),
                exercise_id: ex('shoulder_press'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('ua_4'),
                workout_day_id: dy('upper_a'),
                exercise_id: ex('bicep_curl'),
                sort_order: 3,
                target_sets: 3
            },
            {
                id: wde('la_1'),
                workout_day_id: dy('lower_a'),
                exercise_id: ex('barbell_squat'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('la_2'),
                workout_day_id: dy('lower_a'),
                exercise_id: ex('romanian_deadlift'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('la_3'),
                workout_day_id: dy('lower_a'),
                exercise_id: ex('leg_curl'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('la_4'),
                workout_day_id: dy('lower_a'),
                exercise_id: ex('calf_raise'),
                sort_order: 3,
                target_sets: 4
            },
            {
                id: wde('fb_1'),
                workout_day_id: dy('fb_a'),
                exercise_id: ex('barbell_squat'),
                sort_order: 0,
                target_sets: 3
            },
            {
                id: wde('fb_2'),
                workout_day_id: dy('fb_a'),
                exercise_id: ex('bench_press'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('fb_3'),
                workout_day_id: dy('fb_a'),
                exercise_id: ex('lat_pulldown'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('fb_4'),
                workout_day_id: dy('fb_a'),
                exercise_id: ex('hanging_leg_raise'),
                sort_order: 3,
                target_sets: 3
            },
            {
                id: wde('bc_1'),
                workout_day_id: dy('bro_chest'),
                exercise_id: ex('bench_press'),
                sort_order: 0,
                target_sets: 4
            },
            {
                id: wde('bc_2'),
                workout_day_id: dy('bro_chest'),
                exercise_id: ex('incline_db_press'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('bc_3'),
                workout_day_id: dy('bro_chest'),
                exercise_id: ex('cable_chest_fly'),
                sort_order: 2,
                target_sets: 3
            },
            {
                id: wde('bb_1'),
                workout_day_id: dy('bro_back'),
                exercise_id: ex('lat_pulldown'),
                sort_order: 0,
                target_sets: 4
            },
            {
                id: wde('bb_2'),
                workout_day_id: dy('bro_back'),
                exercise_id: ex('barbell_row'),
                sort_order: 1,
                target_sets: 3
            },
            {
                id: wde('bb_3'),
                workout_day_id: dy('bro_back'),
                exercise_id: ex('seated_cable_row'),
                sort_order: 2,
                target_sets: 3
            }
        ];
        await sb.from('workout_day_exercises').insert(wdeRows);
    }
}
async function getLatestCompletedExercisePerformance(userId, exerciseId) {
    const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
    const { data: rows, error } = await sb.from('session_exercises').select(`
      id,
      notes,
      workout_sessions!inner (
        id,
        user_id,
        status,
        session_date,
        workout_day_name,
        completed_at,
        started_at
      )
    `).eq('exercise_id', exerciseId).eq('workout_sessions.user_id', userId).eq('workout_sessions.status', 'completed');
    if (error || !rows || rows.length === 0) return null;
    const sorted = [
        ...rows
    ].sort((a, b)=>{
        const wa = a.workout_sessions;
        const wb = b.workout_sessions;
        if (wb.session_date !== wa.session_date) return wb.session_date.localeCompare(wa.session_date);
        return String(wb.completed_at || wb.started_at).localeCompare(String(wa.completed_at || wa.started_at));
    });
    const latest = sorted[0];
    const ws = latest.workout_sessions;
    const { data: sets } = await sb.from('exercise_sets').select('id, set_number, weight, reps, completed, is_pr, notes').eq('session_exercise_id', latest.id).order('set_number', {
        ascending: true
    });
    return {
        sessionId: ws.id,
        sessionDate: ws.session_date,
        workoutDayName: ws.workout_day_name,
        completedAt: ws.completed_at,
        notes: latest.notes || '',
        sets: (sets || []).map(normalizeSet)
    };
}
async function recalculatePersonalRecordForExercise(userId, exerciseId) {
    const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
    const { data: rows, error } = await sb.from('exercise_sets').select(`
      weight,
      reps,
      session_exercises!inner (
        exercise_id,
        workout_sessions!inner (
          id,
          user_id,
          status,
          session_date,
          completed_at
        )
      )
    `).eq('session_exercises.exercise_id', exerciseId).eq('session_exercises.workout_sessions.user_id', userId).eq('session_exercises.workout_sessions.status', 'completed');
    if (error) throw error;
    const valid = (rows || []).filter((r)=>r.weight !== null || r.reps !== null);
    if (valid.length === 0) {
        await sb.from('personal_records').delete().eq('user_id', userId).eq('exercise_id', exerciseId);
        return null;
    }
    const getWs = (row)=>{
        const se = Array.isArray(row.session_exercises) ? row.session_exercises[0] : row.session_exercises;
        return Array.isArray(se?.workout_sessions) ? se.workout_sessions[0] : se?.workout_sessions;
    };
    let maxWeight = -1;
    let repsAtMaxWeight = 0;
    let maxReps = 0;
    let best1RM = 0;
    const firstWs = getWs(valid[0]);
    let achievedAt = firstWs?.completed_at || firstWs?.session_date || new Date().toISOString();
    let bestSessionId = firstWs?.id || null;
    for (const r of valid){
        const w = r.weight ?? 0;
        const rep = r.reps ?? 0;
        const ws = getWs(r);
        if (w > maxWeight || w === maxWeight && rep > repsAtMaxWeight) {
            maxWeight = w;
            repsAtMaxWeight = rep;
            achievedAt = ws?.completed_at || ws?.session_date || achievedAt;
            bestSessionId = ws?.id || bestSessionId;
        }
        if (rep > maxReps) maxReps = rep;
        const est1RM = rep > 0 ? Math.round(w * (1 + rep / 30) * 10) / 10 : w;
        if (est1RM > best1RM) best1RM = est1RM;
    }
    if (maxWeight < 0) maxWeight = 0;
    const { data: saved, error: upErr } = await sb.from('personal_records').upsert({
        id: uid('pr'),
        user_id: userId,
        exercise_id: exerciseId,
        session_id: bestSessionId,
        max_weight: maxWeight,
        reps_at_max_weight: repsAtMaxWeight,
        max_reps: maxReps,
        estimated_1rm: best1RM,
        achieved_at: achievedAt
    }, {
        onConflict: 'user_id,exercise_id'
    }).select().single();
    if (upErr) throw upErr;
    return saved;
}
async function hydrateSession(userId, sessionRow) {
    const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
    const { data: sessionExercises, error } = await sb.from('session_exercises').select(`
      id, session_id, exercise_id, sort_order, notes,
      exercises!inner (
        name, category, muscle_group, image_url, notes
      )
    `).eq('session_id', sessionRow.id).order('sort_order', {
        ascending: true
    });
    if (error) throw error;
    const hydratedExercises = await Promise.all((sessionExercises || []).map(async (se)=>{
        const [{ data: sets }, previousSession, { data: personalRecord }, { data: dismissed }] = await Promise.all([
            sb.from('exercise_sets').select('id, session_exercise_id, set_number, weight, reps, completed, is_pr, notes').eq('session_exercise_id', se.id).order('set_number', {
                ascending: true
            }),
            getLatestCompletedExercisePerformance(userId, se.exercise_id),
            sb.from('personal_records').select('*').eq('user_id', userId).eq('exercise_id', se.exercise_id).maybeSingle(),
            sb.from('dismissed_reminders').select('dismissed_for_session_id').eq('user_id', userId).eq('exercise_id', se.exercise_id).maybeSingle()
        ]);
        return {
            id: se.id,
            session_id: se.session_id,
            exercise_id: se.exercise_id,
            sort_order: se.sort_order,
            notes: se.notes || '',
            exercise_name: se.exercises.name,
            exercise_category: se.exercises.category,
            muscle_group: se.exercises.muscle_group,
            image_url: se.exercises.image_url,
            library_notes: se.exercises.notes || '',
            sets: (sets || []).map(normalizeSet),
            previousSession,
            personalRecord: personalRecord || null,
            reminderDismissedForSessionId: dismissed?.dismissed_for_session_id || null
        };
    }));
    return {
        ...sessionRow,
        exercises: hydratedExercises
    };
}
function toCsv(headers, rows) {
    const escape = (val)=>{
        const str = val === null || val === undefined ? '' : String(val);
        if (/[",\n\r]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    };
    return [
        headers.map(escape).join(','),
        ...rows.map((r)=>r.map(escape).join(','))
    ].join('\n');
}
}),"[project]/src/lib/server-auth.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "hashPassword",
    ()=>hashPassword,
    "requireUserId",
    ()=>requireUserId,
    "signAuthToken",
    ()=>signAuthToken,
    "verifyAuthToken",
    ()=>verifyAuthToken,
    "verifyPassword",
    ()=>verifyPassword
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/node:crypto [external] (node:crypto, cjs)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
const globalForAuth = globalThis;
if (!globalForAuth.__kunalGymSecret) {
    globalForAuth.__kunalGymSecret = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].randomBytes(32).toString('hex');
}
function getSessionSecret() {
    return process.env.SESSION_SECRET || globalForAuth.__kunalGymSecret;
}
function hashPassword(password) {
    const salt = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].randomBytes(16).toString('hex');
    const hash = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}
function verifyPassword(password, storedHash) {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    const derived = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].timingSafeEqual(derived, keyBuf);
}
function signAuthToken(userId) {
    const payload = Buffer.from(JSON.stringify({
        uid: userId,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30
    })).toString('base64url');
    const sig = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}
async function verifyAuthToken(token) {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!__TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].timingSafeEqual(sigBuf, expectedBuf)) return null;
    try {
        const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
            return null;
        }
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const { data, error } = await sb.from('users').select('id').eq('id', parsed.uid).maybeSingle();
        if (error || !data) return null;
        return data.id;
    } catch  {
        return null;
    }
}
async function requireUserId(req) {
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.slice(7).trim();
    return verifyAuthToken(token);
}
}),"[project]/src/lib/supabase-server.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "formatDbError",
    ()=>formatDbError,
    "getSupabaseAdmin",
    ()=>getSupabaseAdmin,
    "getSupabaseEnv",
    ()=>getSupabaseEnv,
    "isSupabaseConfigured",
    ()=>isSupabaseConfigured
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$supabase$2d$js$2f$dist$2f$index$2e$mjs__$5b$app$2d$route$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/@supabase/supabase-js/dist/index.mjs [app-route] (ecmascript) <locals>");
;
function getSupabaseEnv() {
    const url = (("TURBOPACK compile-time value", "https://anhucfeldkykjxipbomp.supabase.co") || process.env.SUPABASE_URL || "").trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || ("TURBOPACK compile-time value", "sb_publishable_UXGFMySbrLARbkEfH6ZAzw_KFF8xjTV") || "").trim();
    const isPlaceholder = !url || !key || url.includes("YOUR_SUPABASE") || key.includes("YOUR_SUPABASE") || !url.startsWith("http");
    // console.log("urlLK", url, "keyLK", key, "isPlaceholderLK", isPlaceholder);
    return {
        url,
        key,
        configured: !isPlaceholder
    };
}
function isSupabaseConfigured() {
    // console.log("isSupabaseConfigured", getSupabaseEnv().configured);
    return getSupabaseEnv().configured;
}
let cachedClient = null;
let cachedSig = "";
function getSupabaseAdmin() {
    const { url, key, configured } = getSupabaseEnv();
    // console.log("getSupabaseAdmin", { url, key, configured });
    if (!configured) {
        throw new Error("SUPABASE_NOT_CONFIGURED");
    }
    const sig = `${url}::${key}`;
    if (!cachedClient || cachedSig !== sig) {
        cachedClient = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$supabase$2d$js$2f$dist$2f$index$2e$mjs__$5b$app$2d$route$5d$__$28$ecmascript$29$__$3c$locals$3e$__["createClient"])(url, key, {
            auth: {
                persistSession: false,
                autoRefreshToken: false
            }
        });
        cachedSig = sig;
    }
    return cachedClient;
}
function formatDbError(err) {
    const errorRecords = [];
    let currentError = err;
    for(let depth = 0; depth < 3; depth += 1){
        if (typeof currentError !== "object" || currentError === null) break;
        const record = currentError;
        errorRecords.push(record);
        currentError = record.error ?? record.cause;
    }
    const getStringField = (field)=>{
        for (const record of errorRecords){
            const value = record[field];
            if (typeof value === "string") return value;
        }
        return undefined;
    };
    const code = getStringField("code");
    const unknownErrorFields = errorRecords[0] ? Object.keys(errorRecords[0]) : [];
    const fallbackMessage = errorRecords.length ? `Database request failed (unrecognized error fields: ${unknownErrorFields.join(", ") || "none"})` : "Database request failed";
    const msg = err instanceof Error ? err.message : typeof err === "string" ? err : getStringField("message") || getStringField("error_description") || getStringField("error") || getStringField("details") || getStringField("hint") || getStringField("statusText") || fallbackMessage;
    if (msg === "SUPABASE_NOT_CONFIGURED") {
        return {
            status: 503,
            code: "SUPABASE_NOT_CONFIGURED",
            message: "Supabase environment variables are not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) to your environment."
        };
    }
    if (code === "42P01" || code === "PGRST205") {
        return {
            status: 503,
            code: "SUPABASE_SCHEMA_MISSING",
            message: "Supabase database tables were not found. Run supabase/schema.sql in your Supabase SQL Editor."
        };
    }
    return {
        status: 500,
        code,
        message: msg
    };
}
})]})(),"[externals]/crypto [external] (crypto, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),"[externals]/next/dist/compiled/next-server/app-page-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-page-turbo.runtime.dev.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js"));

module.exports = mod;
}),"[externals]/next/dist/compiled/next-server/app-route-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-route-turbo.runtime.dev.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/action-async-storage.external.js [external] (next/dist/server/app-render/action-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/action-async-storage.external.js", () => require("next/dist/server/app-render/action-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/after-task-async-storage.external.js [external] (next/dist/server/app-render/after-task-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/after-task-async-storage.external.js", () => require("next/dist/server/app-render/after-task-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/runtime-reacts.external.js [external] (next/dist/server/runtime-reacts.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/runtime-reacts.external.js", () => require("next/dist/server/runtime-reacts.external.js"));

module.exports = mod;
}),"[externals]/next/dist/shared/lib/no-fallback-error.external.js [external] (next/dist/shared/lib/no-fallback-error.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/shared/lib/no-fallback-error.external.js", () => require("next/dist/shared/lib/no-fallback-error.external.js"));

module.exports = mod;
}),"[externals]/node:crypto [external] (node:crypto, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:crypto", () => require("node:crypto"));

module.exports = mod;
}),"[externals]/node:stream [external] (node:stream, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),"[externals]/path [external] (path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
})];

//# sourceMappingURL=%5Broot-of-the-server%5D__1cd3szvdu1h05._.js.map