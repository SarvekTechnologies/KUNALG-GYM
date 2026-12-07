module.exports=[(()=>{"use strict";return["[project]/src/app/api/schedules/route.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "GET",
    ()=>GET,
    "POST",
    ()=>POST
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/api-handler.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/gym-repo.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/planner-server.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/planner-utils.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
;
;
;
;
function serializeScheduleRow(row) {
    return {
        ...row,
        assigned_exercise_ids_json: typeof row.assigned_exercise_ids_json === 'string' ? row.assigned_exercise_ids_json : JSON.stringify(row.assigned_exercise_ids_json || [])
    };
}
async function GET(req) {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["withAuth"])(req, async (userId)=>{
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const sp = req.nextUrl.searchParams;
        const startDate = sp.get('startDate');
        const endDate = sp.get('endDate');
        let query = sb.from('workout_schedules').select('*').eq('user_id', userId).order('scheduled_date', {
            ascending: true
        }).order('created_at', {
            ascending: true
        });
        if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
            query = query.gte('scheduled_date', startDate);
        }
        if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
            query = query.lte('scheduled_date', endDate);
        }
        const { data: rows, error } = await query;
        if (error) throw error;
        const scheduleRows = rows || [];
        if (scheduleRows.length === 0) {
            return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json([]);
        }
        const dayIds = Array.from(new Set(scheduleRows.map((r)=>r.workout_day_id).filter((x)=>Boolean(x))));
        const [{ data: wdeRows }, { data: allExercises }] = await Promise.all([
            dayIds.length > 0 ? sb.from('workout_day_exercises').select(`
              workout_day_id, sort_order,
              exercises!inner ( id, name, muscle_group, category )
            `).in('workout_day_id', dayIds).order('sort_order', {
                ascending: true
            }) : Promise.resolve({
                data: []
            }),
            sb.from('exercises').select('id, name, muscle_group, category').eq('user_id', userId)
        ]);
        const exMap = new Map();
        for (const e of allExercises || []){
            exMap.set(e.id, e);
        }
        const dayExMap = new Map();
        for (const wde of wdeRows || []){
            const list = dayExMap.get(wde.workout_day_id) || [];
            list.push(wde.exercises);
            dayExMap.set(wde.workout_day_id, list);
        }
        const today = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getLocalToday"])();
        const enriched = scheduleRows.map((row)=>{
            const dayExercises = row.workout_day_id ? dayExMap.get(row.workout_day_id) || [] : [];
            const extraIds = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(row.assigned_exercise_ids_json);
            const allAssigned = [
                ...dayExercises
            ];
            for (const eid of extraIds){
                const ee = exMap.get(eid);
                if (ee && !allAssigned.some((a)=>a.id === ee.id)) {
                    allAssigned.push(ee);
                }
            }
            let computedStatus = row.status;
            if (row.status === 'planned' && row.scheduled_date < today) {
                computedStatus = 'missed';
            }
            return {
                ...serializeScheduleRow(row),
                computedStatus,
                assignedExercises: allAssigned
            };
        });
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json(enriched);
    });
}
async function POST(req) {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["withAuth"])(req, async (userId)=>{
        const body = await req.json().catch(()=>({}));
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        // MODE 1: Customizable Rotating Split Plan (with fixed rest days & optional Session A/B exercises)
        if (body?.mode === 'rotating_plan') {
            const { start_date, repeat_until, fixed_rest_weekdays = [
                0
            ], replace_existing = true, auto_shift_on_absent = true, slots } = body;
            const startDate = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(start_date);
            const endDate = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(repeat_until);
            if (!startDate || !endDate) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Valid start_date and repeat_until (YYYY-MM-DD) are required', 400);
            }
            const spanDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000);
            if (spanDays < 0 || spanDays > __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["MAX_SCHEDULE_SPAN_DAYS"]) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Repeat end date must be on or after start date and within 1 year', 400);
            }
            const restWeekdays = Array.isArray(fixed_rest_weekdays) ? Array.from(new Set(fixed_rest_weekdays.filter((d)=>Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6))) : [
                0
            ];
            if (restWeekdays.length >= 7) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('At least one training day per week is required', 400);
            }
            if (!Array.isArray(slots) || slots.length < 1 || slots.length > 14) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Between 1 and 14 workout split slots are required', 400);
            }
            // Fetch user's valid exercises & workout days once for validation
            const [{ data: userExercises }, { data: userDays }] = await Promise.all([
                sb.from('exercises').select('id').eq('user_id', userId),
                sb.from('workout_days').select('id, name, category').eq('user_id', userId)
            ]);
            const validExSet = new Set((userExercises || []).map((e)=>e.id));
            const dayMap = new Map((userDays || []).map((d)=>[
                    d.id,
                    d
                ]));
            const filterValidIds = (raw)=>(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(raw).filter((id)=>validExSet.has(id));
            const normalizedSlots = slots.map((rawSlot, index)=>{
                const dayRef = typeof rawSlot?.workout_day_id === 'string' && dayMap.has(rawSlot.workout_day_id) ? dayMap.get(rawSlot.workout_day_id) : typeof rawSlot?.workoutDayId === 'string' && dayMap.has(rawSlot.workoutDayId) ? dayMap.get(rawSlot.workoutDayId) : null;
                const rawTitle = typeof rawSlot?.title === 'string' ? rawSlot.title.trim().slice(0, 80) : '';
                const rawCat = typeof rawSlot?.category === 'string' ? rawSlot.category.trim().slice(0, 40) : '';
                const exerciseIds = filterValidIds(rawSlot?.exercise_ids ?? rawSlot?.exerciseIds);
                const alternateExerciseIds = filterValidIds(rawSlot?.alternate_exercise_ids ?? rawSlot?.alternateExerciseIds);
                const alternateEnabled = Boolean(rawSlot?.alternate_enabled ?? rawSlot?.alternateEnabled);
                const alternateTitle = typeof (rawSlot?.alternate_title ?? rawSlot?.alternateTitle) === 'string' ? String(rawSlot?.alternate_title ?? rawSlot?.alternateTitle).trim().slice(0, 80) : '';
                return {
                    title: rawTitle || dayRef?.name || `Workout Day ${index + 1}`,
                    category: rawCat || dayRef?.category || 'Strength',
                    workoutDayId: dayRef?.id || null,
                    exerciseIds,
                    alternateEnabled,
                    alternateTitle,
                    alternateExerciseIds,
                    notes: typeof rawSlot?.notes === 'string' ? rawSlot.notes.slice(0, 300) : ''
                };
            });
            const blockedDates = new Set();
            if (replace_existing !== false) {
                const { data: existingInRange, error: exRangeErr } = await sb.from('workout_schedules').select('id, scheduled_date, status').eq('user_id', userId).gte('scheduled_date', start_date).lte('scheduled_date', repeat_until);
                if (exRangeErr) throw exRangeErr;
                for (const r of existingInRange || []){
                    if (r.status === 'completed' || r.status === 'missed') {
                        blockedDates.add(r.scheduled_date);
                    }
                }
                const { error: delErr } = await sb.from('workout_schedules').delete().eq('user_id', userId).gte('scheduled_date', start_date).lte('scheduled_date', repeat_until).in('status', [
                    'planned',
                    'rest'
                ]);
                if (delErr) throw delErr;
            }
            const generated = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["buildRotatingScheduleEntries"])({
                startDate: start_date,
                endDate: repeat_until,
                fixedRestWeekdays: restWeekdays,
                slots: normalizedSlots,
                blockedDates
            });
            if (generated.length === 0) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('No schedule days could be generated for the chosen range', 400);
            }
            const now = new Date().toISOString();
            const scheduleRows = generated.map((item)=>({
                    id: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["uid"])('sched'),
                    user_id: userId,
                    scheduled_date: item.scheduled_date,
                    workout_day_id: item.workout_day_id,
                    title: item.title,
                    category: item.category,
                    status: item.status,
                    assigned_exercise_ids_json: item.exercise_ids,
                    notes: item.notes,
                    created_at: now
                }));
            for(let i = 0; i < scheduleRows.length; i += 200){
                const chunk = scheduleRows.slice(i, i + 200);
                const { error: insErr } = await sb.from('workout_schedules').insert(chunk);
                if (insErr) throw insErr;
            }
            const existingPlannerCfg = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getUserPlannerConfig"])(sb, userId);
            const savedConfig = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["saveUserPlannerConfig"])(sb, userId, {
                ...existingPlannerCfg,
                fixedRestWeekdays: restWeekdays,
                autoShiftOnAbsent: Boolean(auto_shift_on_absent),
                repeatDaysSpan: Math.max(7, spanDays + 1),
                cycleSlots: normalizedSlots
            });
            return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
                created: scheduleRows.length,
                planner_config: savedConfig
            }, {
                status: 201
            });
        }
        // MODE 2 & 3: Single Day OR Fixed Weekly Pattern
        const { scheduled_date, workout_day_id, title, category, status, assigned_exercise_ids, notes, repeat_weekly, repeat_until, replace_existing, fixed_rest_weekdays } = body || {};
        const startDate = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(scheduled_date);
        if (!startDate) {
            return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Valid scheduled_date (YYYY-MM-DD) is required', 400);
        }
        const hasRepeatSettings = repeat_weekly !== undefined || repeat_until !== undefined;
        let repeatEndDate = null;
        let weeklyPattern = null;
        if (hasRepeatSettings) {
            repeatEndDate = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(repeat_until);
            if (!Array.isArray(repeat_weekly) || repeat_weekly.length < 1 || repeat_weekly.length > 7 || !repeatEndDate) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('At least one weekly workout pattern and a valid end date are required', 400);
            }
            const spanDays = Math.floor((repeatEndDate.getTime() - startDate.getTime()) / 86_400_000);
            if (spanDays < 0 || spanDays > __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["MAX_SCHEDULE_SPAN_DAYS"]) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Repeat end date must be on or after the scheduled date and within 1 year', 400);
            }
            const { data: userExercises } = await sb.from('exercises').select('id').eq('user_id', userId);
            const validExSet = new Set((userExercises || []).map((e)=>e.id));
            const requestedWeeklyPattern = repeat_weekly.map((entry)=>{
                if (!entry || ![
                    'planned',
                    'rest'
                ].includes(entry.status)) return null;
                const dayId = typeof entry.workout_day_id === 'string' ? entry.workout_day_id : '';
                const dayTitle = typeof entry.title === 'string' ? entry.title.trim().slice(0, 80) : '';
                const dayCategory = typeof entry.category === 'string' ? entry.category.trim().slice(0, 40) : '';
                const weekdays = Array.isArray(entry.weekdays) ? entry.weekdays : [];
                const exIds = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(entry.assigned_exercise_ids).filter((id)=>validExSet.has(id));
                if (entry.status === 'planned' && !dayId && !dayTitle || weekdays.length === 0 || weekdays.length > 7 || weekdays.some((weekday)=>!Number.isInteger(weekday) || Number(weekday) < 0 || Number(weekday) > 6) || new Set(weekdays).size !== weekdays.length) {
                    return null;
                }
                return {
                    status: entry.status,
                    workout_day_id: entry.status === 'planned' && dayId ? dayId : null,
                    title: dayTitle,
                    category: dayCategory,
                    weekdays,
                    exercise_ids: entry.status === 'rest' ? [] : exIds
                };
            });
            if (requestedWeeklyPattern.some((entry)=>!entry)) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Each weekly pattern needs a workout or rest day and at least one weekday', 400);
            }
            const validWeeklyPattern = requestedWeeklyPattern.filter((entry)=>entry !== null);
            const assignedWeekdays = validWeeklyPattern.flatMap((entry)=>entry.weekdays);
            if (new Set(assignedWeekdays).size !== assignedWeekdays.length) {
                return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('A weekday can only be assigned to one workout pattern', 400);
            }
            const dayIds = Array.from(new Set(validWeeklyPattern.map((entry)=>entry.workout_day_id).filter((id)=>Boolean(id))));
            const daysById = new Map();
            if (dayIds.length > 0) {
                const { data: days, error } = await sb.from('workout_days').select('id, name, category').eq('user_id', userId).in('id', dayIds);
                if (error) throw error;
                for (const day of days || [])daysById.set(day.id, day);
                if (daysById.size !== dayIds.length) {
                    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('One or more selected workout templates were not found', 400);
                }
            }
            weeklyPattern = validWeeklyPattern.map((item)=>{
                if (item.status === 'rest') {
                    return {
                        status: 'rest',
                        workout_day_id: null,
                        title: 'Rest & Recovery',
                        category: 'Rest',
                        weekdays: item.weekdays,
                        exercise_ids: []
                    };
                }
                const workoutDay = item.workout_day_id ? daysById.get(item.workout_day_id) : null;
                return {
                    status: 'planned',
                    workout_day_id: item.exercise_ids.length > 0 ? null : workoutDay?.id || null,
                    title: item.title || workoutDay?.name || 'Planned Workout',
                    category: item.category || workoutDay?.category || 'Strength',
                    weekdays: item.weekdays,
                    exercise_ids: item.exercise_ids
                };
            });
            if (replace_existing) {
                await sb.from('workout_schedules').delete().eq('user_id', userId).gte('scheduled_date', scheduled_date).lte('scheduled_date', repeat_until).in('status', [
                    'planned',
                    'rest'
                ]);
            }
            if (Array.isArray(fixed_rest_weekdays)) {
                const existingCfg = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getUserPlannerConfig"])(sb, userId);
                await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["saveUserPlannerConfig"])(sb, userId, {
                    ...existingCfg,
                    fixedRestWeekdays: fixed_rest_weekdays
                });
            }
        }
        let resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : 'Planned Workout';
        let resolvedCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength';
        let resolvedDayId = null;
        const validAssignedIds = assigned_exercise_ids !== undefined ? await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["validateUserExerciseIds"])(sb, userId, assigned_exercise_ids) : [];
        if (typeof workout_day_id === 'string' && workout_day_id) {
            const { data: day } = await sb.from('workout_days').select('id, name, category').eq('id', workout_day_id).eq('user_id', userId).maybeSingle();
            if (day) {
                resolvedDayId = validAssignedIds.length > 0 ? null : day.id;
                if (!title) resolvedTitle = day.name;
                if (!category) resolvedCat = day.category;
            }
        }
        const safeStatus = [
            'planned',
            'rest',
            'missed',
            'completed'
        ].includes(status) ? status : 'planned';
        if (safeStatus === 'rest' && !title) {
            resolvedTitle = 'Rest & Recovery';
            resolvedCat = 'Rest';
            resolvedDayId = null;
        }
        const spanDays = repeatEndDate ? Math.floor((repeatEndDate.getTime() - startDate.getTime()) / 86_400_000) : 0;
        const scheduleRows = [];
        const now = new Date().toISOString();
        for(let offset = 0; offset <= spanDays; offset += 1){
            const date = new Date(startDate);
            date.setUTCDate(date.getUTCDate() + offset);
            const weekday = date.getUTCDay();
            const cycleItem = weeklyPattern?.find((item)=>item.weekdays.includes(weekday)) || null;
            if (weeklyPattern && !cycleItem) continue;
            scheduleRows.push({
                id: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["uid"])('sched'),
                user_id: userId,
                scheduled_date: date.toISOString().slice(0, 10),
                workout_day_id: cycleItem ? cycleItem.workout_day_id : resolvedDayId,
                title: cycleItem ? cycleItem.title : resolvedTitle,
                category: cycleItem ? cycleItem.category : resolvedCat,
                status: cycleItem ? cycleItem.status : safeStatus,
                assigned_exercise_ids_json: cycleItem ? cycleItem.exercise_ids : safeStatus === 'rest' ? [] : validAssignedIds,
                notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
                created_at: now
            });
        }
        if (scheduleRows.length === 0) {
            return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('No selected weekdays fall within the chosen date range', 400);
        }
        if (scheduleRows.length === 1) {
            const { data: created, error } = await sb.from('workout_schedules').insert(scheduleRows).select();
            if (error) throw error;
            if (!created || created.length === 0) {
                throw new Error('Schedule entry was not returned after insert');
            }
            return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json(serializeScheduleRow(created[0]), {
                status: 201
            });
        }
        for(let i = 0; i < scheduleRows.length; i += 200){
            const chunk = scheduleRows.slice(i, i + 200);
            const { error } = await sb.from('workout_schedules').insert(chunk);
            if (error) throw error;
        }
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            created: scheduleRows.length
        }, {
            status: 201
        });
    });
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
    "DEFAULT_PLANNER_CONFIG",
    ()=>DEFAULT_PLANNER_CONFIG,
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
    "normalizePlannerConfig",
    ()=>normalizePlannerConfig,
    "normalizeSet",
    ()=>normalizeSet,
    "pickDashboardWidgets",
    ()=>pickDashboardWidgets,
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
const DEFAULT_PLANNER_CONFIG = {
    fixedRestWeekdays: [
        0
    ],
    autoShiftOnAbsent: true,
    repeatDaysSpan: 90,
    cycleSlots: []
};
function pickDashboardWidgets(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        todayWorkout: typeof src.todayWorkout === 'boolean' ? src.todayWorkout : DEFAULT_DASHBOARD_WIDGETS.todayWorkout,
        attendance: typeof src.attendance === 'boolean' ? src.attendance : DEFAULT_DASHBOARD_WIDGETS.attendance,
        lastWorkout: typeof src.lastWorkout === 'boolean' ? src.lastWorkout : DEFAULT_DASHBOARD_WIDGETS.lastWorkout,
        weeklyActivity: typeof src.weeklyActivity === 'boolean' ? src.weeklyActivity : DEFAULT_DASHBOARD_WIDGETS.weeklyActivity,
        personalRecords: typeof src.personalRecords === 'boolean' ? src.personalRecords : DEFAULT_DASHBOARD_WIDGETS.personalRecords,
        upcomingWorkout: typeof src.upcomingWorkout === 'boolean' ? src.upcomingWorkout : DEFAULT_DASHBOARD_WIDGETS.upcomingWorkout,
        quickAccess: typeof src.quickAccess === 'boolean' ? src.quickAccess : DEFAULT_DASHBOARD_WIDGETS.quickAccess
    };
}
function normalizePlannerConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawRest = Array.isArray(src.fixedRestWeekdays) ? Array.from(new Set(src.fixedRestWeekdays.filter((d)=>Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6))) : DEFAULT_PLANNER_CONFIG.fixedRestWeekdays;
    const fixedRestWeekdays = rawRest.length >= 7 ? [
        0
    ] : rawRest;
    const rawSlots = Array.isArray(src.cycleSlots) ? src.cycleSlots : [];
    const cycleSlots = rawSlots.slice(0, 14).map((slot)=>({
            title: typeof slot?.title === 'string' ? slot.title.trim().slice(0, 80) : 'Workout',
            category: typeof slot?.category === 'string' && slot.category.trim() ? slot.category.trim().slice(0, 40) : 'Strength',
            workoutDayId: typeof slot?.workoutDayId === 'string' && slot.workoutDayId ? slot.workoutDayId : null,
            exerciseIds: Array.isArray(slot?.exerciseIds) ? Array.from(new Set(slot.exerciseIds.filter((id)=>typeof id === 'string' && Boolean(id)))) : [],
            alternateEnabled: Boolean(slot?.alternateEnabled),
            alternateTitle: typeof slot?.alternateTitle === 'string' ? slot.alternateTitle.trim().slice(0, 80) : '',
            alternateExerciseIds: Array.isArray(slot?.alternateExerciseIds) ? Array.from(new Set(slot.alternateExerciseIds.filter((id)=>typeof id === 'string' && Boolean(id)))) : [],
            notes: typeof slot?.notes === 'string' ? slot.notes.slice(0, 300) : ''
        }));
    const span = Number(src.repeatDaysSpan);
    const repeatDaysSpan = Number.isFinite(span) && span >= 7 && span <= 366 ? Math.round(span) : 90;
    return {
        fixedRestWeekdays,
        autoShiftOnAbsent: typeof src.autoShiftOnAbsent === 'boolean' ? src.autoShiftOnAbsent : DEFAULT_PLANNER_CONFIG.autoShiftOnAbsent,
        repeatDaysSpan,
        cycleSlots
    };
}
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
    const rawWidgets = typeof row.dashboard_widgets_json === 'string' ? JSON.parse(row.dashboard_widgets_json || '{}') : row.dashboard_widgets_json || {};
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
        dashboard_widgets: pickDashboardWidgets(rawWidgets),
        planner_config: normalizePlannerConfig(rawWidgets.__planner_config)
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
    if (error) throw error;
    if (!rows || rows.length === 0) return null;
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
    const { data: sets, error: setsError } = await sb.from('exercise_sets').select('id, set_number, weight, reps, completed, is_pr, notes').eq('session_exercise_id', latest.id).order('set_number', {
        ascending: true
    });
    if (setsError) throw setsError;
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
}),"[project]/src/lib/local-database.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "getLocalDatabaseClient",
    ()=>getLocalDatabaseClient
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$better$2d$sqlite3__$5b$external$5d$__$28$better$2d$sqlite3$2c$__cjs$2c$__$5b$project$5d2f$node_modules$2f$better$2d$sqlite3$29$__ = __turbopack_context__.i("[externals]/better-sqlite3 [external] (better-sqlite3, cjs, [project]/node_modules/better-sqlite3)");
var __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$fs__$5b$external$5d$__$28$node$3a$fs$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/node:fs [external] (node:fs, cjs)");
var __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$path__$5b$external$5d$__$28$node$3a$path$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/node:path [external] (node:path, cjs)");
;
;
;
const TABLES = new Set([
    'users',
    'user_settings',
    'exercises',
    'workout_splits',
    'workout_days',
    'workout_day_exercises',
    'workout_sessions',
    'session_exercises',
    'exercise_sets',
    'personal_records',
    'workout_schedules',
    'attendance_records',
    'nutrition_entries',
    'water_logs',
    'dismissed_reminders'
]);
const RELATIONS = {
    workout_days: {
        workout_splits: {
            table: 'workout_splits',
            foreignKey: 'split_id',
            targetKey: 'id'
        },
        workout_day_exercises: {
            table: 'workout_day_exercises',
            foreignKey: 'id',
            targetKey: 'workout_day_id',
            many: true
        }
    },
    workout_day_exercises: {
        workout_days: {
            table: 'workout_days',
            foreignKey: 'workout_day_id',
            targetKey: 'id'
        },
        exercises: {
            table: 'exercises',
            foreignKey: 'exercise_id',
            targetKey: 'id'
        }
    },
    workout_sessions: {
        workout_days: {
            table: 'workout_days',
            foreignKey: 'workout_day_id',
            targetKey: 'id'
        },
        session_exercises: {
            table: 'session_exercises',
            foreignKey: 'id',
            targetKey: 'session_id',
            many: true
        }
    },
    workout_schedules: {
        workout_days: {
            table: 'workout_days',
            foreignKey: 'workout_day_id',
            targetKey: 'id'
        }
    },
    session_exercises: {
        workout_sessions: {
            table: 'workout_sessions',
            foreignKey: 'session_id',
            targetKey: 'id'
        },
        exercises: {
            table: 'exercises',
            foreignKey: 'exercise_id',
            targetKey: 'id'
        },
        exercise_sets: {
            table: 'exercise_sets',
            foreignKey: 'id',
            targetKey: 'session_exercise_id',
            many: true
        }
    },
    exercise_sets: {
        session_exercises: {
            table: 'session_exercises',
            foreignKey: 'session_exercise_id',
            targetKey: 'id'
        }
    }
};
const globalForDatabase = globalThis;
function getDatabase() {
    if (globalForDatabase.__kunalGymDatabase) {
        return globalForDatabase.__kunalGymDatabase;
    }
    const filePath = process.env.GYM_TRACKER_DB_PATH || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$path__$5b$external$5d$__$28$node$3a$path$2c$__cjs$29$__["join"])(process.cwd(), '.data', 'gym-tracker.sqlite');
    (0, __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$fs__$5b$external$5d$__$28$node$3a$fs$2c$__cjs$29$__["mkdirSync"])((0, __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$path__$5b$external$5d$__$28$node$3a$path$2c$__cjs$29$__["dirname"])(filePath), {
        recursive: true
    });
    const database = new __TURBOPACK__imported__module__$5b$externals$5d2f$better$2d$sqlite3__$5b$external$5d$__$28$better$2d$sqlite3$2c$__cjs$2c$__$5b$project$5d2f$node_modules$2f$better$2d$sqlite3$29$__["default"](filePath);
    database.pragma('journal_mode = WAL');
    database.exec(`
    CREATE TABLE IF NOT EXISTS local_rows (
      table_name TEXT NOT NULL,
      row_id TEXT NOT NULL,
      row_json TEXT NOT NULL,
      PRIMARY KEY (table_name, row_id)
    );
    CREATE INDEX IF NOT EXISTS idx_local_rows_table ON local_rows(table_name);
  `);
    globalForDatabase.__kunalGymDatabase = database;
    return database;
}
function rowKey(table, row) {
    if (table === 'user_settings') return String(row.user_id);
    if (table === 'attendance_records') return `${row.user_id}:${row.date}`;
    if (table === 'water_logs') return `${row.user_id}:${row.log_date}`;
    if (table === 'personal_records') return `${row.user_id}:${row.exercise_id}`;
    if (table === 'dismissed_reminders') {
        return `${row.user_id}:${row.exercise_id}`;
    }
    if (typeof row.id === 'string' && row.id) return row.id;
    throw new Error(`A primary key is required for table ${table}`);
}
function splitSelection(selection) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for(let index = 0; index < selection.length; index += 1){
        const character = selection[index];
        if (character === '(') depth += 1;
        if (character === ')') depth -= 1;
        if (character === ',' && depth === 0) {
            parts.push(selection.slice(start, index).trim());
            start = index + 1;
        }
    }
    const last = selection.slice(start).trim();
    if (last) parts.push(last);
    return parts;
}
function parseSelection(selection) {
    return splitSelection(selection || '*').map((part)=>{
        const open = part.indexOf('(');
        if (open < 0 || !part.endsWith(')')) {
            return {
                field: part,
                inner: false
            };
        }
        const relationSpec = part.slice(0, open).trim();
        const relation = (relationSpec.split(':').pop() || relationSpec).split('!')[0].trim();
        return {
            field: relation,
            relation,
            inner: relationSpec.includes('!inner'),
            children: parseSelection(part.slice(open + 1, -1))
        };
    });
}
function getRows(table, database, cache) {
    const cached = cache.get(table);
    if (cached) return cached;
    const rows = database.prepare('SELECT row_json FROM local_rows WHERE table_name = ?').all(table).map((item)=>item).map((item)=>JSON.parse(item.row_json));
    cache.set(table, rows);
    return rows;
}
function relatedRows(table, row, relationName, database, cache) {
    const relation = RELATIONS[table]?.[relationName];
    if (!relation) return [];
    const value = row[relation.foreignKey];
    if (value === null || value === undefined) return [];
    return getRows(relation.table, database, cache).filter((related)=>related[relation.targetKey] === value);
}
function resolveField(table, row, field, database, cache) {
    const [relationName, ...remaining] = field.split('.');
    if (remaining.length === 0) return row[relationName];
    const related = relatedRows(table, row, relationName, database, cache);
    if (related.length === 0) return undefined;
    const relation = RELATIONS[table]?.[relationName];
    const values = related.map((relatedRow)=>resolveField(relation?.table || relationName, relatedRow, remaining.join('.'), database, cache));
    return relation?.many ? values : values[0];
}
function compareValues(left, right) {
    if (left === right) return 0;
    if (left === null || left === undefined) return -1;
    if (right === null || right === undefined) return 1;
    if (typeof left === 'number' && typeof right === 'number') {
        return left - right;
    }
    return String(left).localeCompare(String(right));
}
function matchesFilter(table, row, filter, database, cache) {
    const actual = resolveField(table, row, filter.field, database, cache);
    const values = Array.isArray(actual) ? actual : [
        actual
    ];
    const matches = values.some((value)=>{
        switch(filter.operator){
            case 'eq':
                return value === filter.value;
            case 'neq':
                return value !== filter.value;
            case 'gt':
                return compareValues(value, filter.value) > 0;
            case 'gte':
                return compareValues(value, filter.value) >= 0;
            case 'lt':
                return compareValues(value, filter.value) < 0;
            case 'lte':
                return compareValues(value, filter.value) <= 0;
            case 'in':
                return Array.isArray(filter.value) && filter.value.includes(value);
            case 'is':
                return value === filter.value;
            case 'ilike':
                {
                    if (typeof value !== 'string' || typeof filter.value !== 'string') {
                        return false;
                    }
                    const pattern = filter.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
                    return new RegExp(`^${pattern}$`, 'i').test(value);
                }
            case 'not':
                return value !== filter.value;
        }
    });
    return filter.negate ? !matches : matches;
}
function hasRequiredRelations(table, row, selections, database, cache) {
    return selections.every((selection)=>{
        if (!selection.relation || !selection.children) return true;
        const related = relatedRows(table, row, selection.relation, database, cache);
        if (selection.inner && (related.length === 0 || !related.every((relatedRow)=>hasRequiredRelations(RELATIONS[table]?.[selection.relation]?.table || selection.relation, relatedRow, selection.children, database, cache)))) {
            return false;
        }
        return related.every((relatedRow)=>hasRequiredRelations(RELATIONS[table]?.[selection.relation]?.table || selection.relation, relatedRow, selection.children, database, cache));
    });
}
function projectRow(table, row, selections, database, cache) {
    const projected = {};
    for (const selection of selections){
        if (selection.field === '*') {
            Object.assign(projected, row);
            continue;
        }
        if (selection.relation && selection.children) {
            const relation = RELATIONS[table]?.[selection.relation];
            const related = relatedRows(table, row, selection.relation, database, cache);
            const nested = related.map((relatedRow)=>projectRow(relation?.table || selection.relation, relatedRow, selection.children, database, cache));
            projected[selection.relation] = relation?.many ? nested : nested[0] || null;
            continue;
        }
        const [alias, field] = selection.field.split(':');
        projected[alias || field] = row[field || alias];
    }
    return projected;
}
class LocalQueryBuilder {
    table;
    database;
    action;
    filters;
    orders;
    limitValue;
    selection;
    returnRows;
    countRequested;
    headOnly;
    cardinality;
    mutationValues;
    updateValues;
    conflictFields;
    constructor(table, database){
        this.table = table;
        this.database = database;
        this.action = 'select';
        this.filters = [];
        this.orders = [];
        this.selection = '*';
        this.returnRows = false;
        this.countRequested = false;
        this.headOnly = false;
        this.cardinality = 'many';
        this.mutationValues = [];
        this.updateValues = {};
        this.conflictFields = [];
    }
    select(selection = '*', options) {
        this.selection = selection;
        this.returnRows = this.action !== 'select';
        this.countRequested = options?.count === 'exact';
        this.headOnly = options?.head === true;
        return this;
    }
    insert(values) {
        this.action = 'insert';
        this.mutationValues = Array.isArray(values) ? values : [
            values
        ];
        return this;
    }
    upsert(values, options) {
        this.action = 'upsert';
        this.mutationValues = Array.isArray(values) ? values : [
            values
        ];
        this.conflictFields = options?.onConflict ? options.onConflict.split(',').map((field)=>field.trim()) : [];
        return this;
    }
    update(values) {
        this.action = 'update';
        this.updateValues = values;
        return this;
    }
    delete() {
        this.action = 'delete';
        return this;
    }
    eq(field, value) {
        return this.addFilter(field, 'eq', value);
    }
    neq(field, value) {
        return this.addFilter(field, 'neq', value);
    }
    gt(field, value) {
        return this.addFilter(field, 'gt', value);
    }
    gte(field, value) {
        return this.addFilter(field, 'gte', value);
    }
    lt(field, value) {
        return this.addFilter(field, 'lt', value);
    }
    lte(field, value) {
        return this.addFilter(field, 'lte', value);
    }
    in(field, values) {
        return this.addFilter(field, 'in', values);
    }
    is(field, value) {
        return this.addFilter(field, 'is', value);
    }
    ilike(field, pattern) {
        return this.addFilter(field, 'ilike', pattern);
    }
    not(field, operator, value) {
        this.filters.push({
            field,
            operator: 'not',
            value: operator === 'is' && value === 'null' ? null : value
        });
        return this;
    }
    order(field, options) {
        this.orders.push({
            field,
            ascending: options?.ascending !== false
        });
        return this;
    }
    limit(value) {
        this.limitValue = Math.max(0, value);
        return this;
    }
    single() {
        this.cardinality = 'single';
        return this;
    }
    maybeSingle() {
        this.cardinality = 'maybeSingle';
        return this;
    }
    then(onfulfilled, onrejected) {
        return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
    }
    addFilter(field, operator, value) {
        this.filters.push({
            field,
            operator,
            value
        });
        return this;
    }
    execute() {
        try {
            const cache = new Map();
            const selections = parseSelection(this.selection);
            let rows = getRows(this.table, this.database, cache);
            if (this.action === 'select') {
                rows = rows.filter((row)=>this.filters.every((filter)=>matchesFilter(this.table, row, filter, this.database, cache)));
                rows = rows.filter((row)=>hasRequiredRelations(this.table, row, selections, this.database, cache));
                const count = rows.length;
                for (const order of [
                    ...this.orders
                ].reverse()){
                    rows.sort((left, right)=>{
                        const comparison = compareValues(resolveField(this.table, left, order.field, this.database, cache), resolveField(this.table, right, order.field, this.database, cache));
                        return order.ascending ? comparison : -comparison;
                    });
                }
                if (this.limitValue !== undefined) {
                    rows = rows.slice(0, this.limitValue);
                }
                if (this.headOnly) {
                    return {
                        data: null,
                        error: null,
                        count: this.countRequested ? count : null
                    };
                }
                const data = rows.map((row)=>projectRow(this.table, row, selections, this.database, cache));
                return this.formatCardinality(data, count);
            }
            const changedRows = this.executeMutation(rows, cache);
            if (!this.returnRows) {
                return {
                    data: null,
                    error: null,
                    count: null
                };
            }
            const data = changedRows.map((row)=>projectRow(this.table, row, selections, this.database, cache));
            return this.formatCardinality(data, null);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Local database request failed';
            return {
                data: null,
                error: {
                    message,
                    code: 'LOCAL_DATABASE_ERROR'
                },
                count: null
            };
        }
    }
    formatCardinality(data, count) {
        if (this.cardinality === 'single') {
            if (data.length !== 1) {
                return {
                    data: null,
                    error: {
                        message: `Expected one row from ${this.table}, received ${data.length}`,
                        code: 'PGRST116'
                    },
                    count
                };
            }
            return {
                data: data[0],
                error: null,
                count
            };
        }
        if (this.cardinality === 'maybeSingle') {
            if (data.length > 1) {
                return {
                    data: null,
                    error: {
                        message: `Expected at most one row from ${this.table}, received ${data.length}`,
                        code: 'PGRST116'
                    },
                    count
                };
            }
            return {
                data: data[0] || null,
                error: null,
                count
            };
        }
        return {
            data,
            error: null,
            count
        };
    }
    executeMutation(rows, cache) {
        const database = this.database;
        const readMatching = ()=>rows.filter((row)=>this.filters.every((filter)=>matchesFilter(this.table, row, filter, database, cache)));
        if (this.action === 'insert' || this.action === 'upsert') {
            const changedRows = [];
            const conflictFields = this.conflictFields.length > 0 ? this.conflictFields : [
                'id'
            ];
            const insertRow = database.prepare('INSERT INTO local_rows (table_name, row_id, row_json) VALUES (?, ?, ?)');
            const updateRow = database.prepare('UPDATE local_rows SET row_id = ?, row_json = ? WHERE table_name = ? AND row_id = ?');
            const transaction = database.transaction(()=>{
                for (const input of this.mutationValues){
                    const current = this.action === 'upsert' ? rows.find((row)=>conflictFields.every((field)=>input[field] !== undefined && row[field] === input[field])) : undefined;
                    if (current) {
                        const merged = {
                            ...current,
                            ...input
                        };
                        const oldKey = rowKey(this.table, current);
                        const newKey = rowKey(this.table, merged);
                        updateRow.run(newKey, JSON.stringify(merged), this.table, oldKey);
                        Object.assign(current, merged);
                        changedRows.push(merged);
                    } else {
                        const key = rowKey(this.table, input);
                        insertRow.run(this.table, key, JSON.stringify(input));
                        rows.push(input);
                        changedRows.push(input);
                    }
                }
            });
            transaction();
            cache.set(this.table, rows);
            return changedRows;
        }
        if (this.action === 'update') {
            const changedRows = [];
            const updateRow = database.prepare('UPDATE local_rows SET row_id = ?, row_json = ? WHERE table_name = ? AND row_id = ?');
            const transaction = database.transaction(()=>{
                for (const row of readMatching()){
                    const oldKey = rowKey(this.table, row);
                    const updated = {
                        ...row,
                        ...this.updateValues
                    };
                    const newKey = rowKey(this.table, updated);
                    updateRow.run(newKey, JSON.stringify(updated), this.table, oldKey);
                    Object.assign(row, updated);
                    changedRows.push(updated);
                }
            });
            transaction();
            cache.set(this.table, rows);
            return changedRows;
        }
        const matching = new Set(readMatching());
        const deleteRow = database.prepare('DELETE FROM local_rows WHERE table_name = ? AND row_id = ?');
        const transaction = database.transaction(()=>{
            for (const row of matching){
                deleteRow.run(this.table, rowKey(this.table, row));
            }
        });
        transaction();
        cache.set(this.table, rows.filter((row)=>!matching.has(row)));
        return [
            ...matching
        ];
    }
}
function getLocalDatabaseClient() {
    return {
        from (table) {
            if (!TABLES.has(table)) {
                throw new Error(`Unknown local database table: ${table}`);
            }
            return new LocalQueryBuilder(table, getDatabase());
        }
    };
}
}),"[project]/src/lib/planner-server.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "getUserPlannerConfig",
    ()=>getUserPlannerConfig,
    "saveUserPlannerConfig",
    ()=>saveUserPlannerConfig,
    "shiftScheduleOnAbsent",
    ()=>shiftScheduleOnAbsent,
    "undoAbsentShift",
    ()=>undoAbsentShift,
    "validateUserExerciseIds",
    ()=>validateUserExerciseIds
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/gym-repo.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/planner-utils.ts [app-route] (ecmascript)");
;
;
async function getUserPlannerConfig(sb, userId) {
    const { data } = await sb.from('user_settings').select('dashboard_widgets_json').eq('user_id', userId).maybeSingle();
    if (!data) return {
        ...__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["DEFAULT_PLANNER_CONFIG"]
    };
    const raw = typeof data.dashboard_widgets_json === 'string' ? JSON.parse(data.dashboard_widgets_json || '{}') : data.dashboard_widgets_json || {};
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["normalizePlannerConfig"])(raw.__planner_config);
}
async function saveUserPlannerConfig(sb, userId, config) {
    const normalized = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["normalizePlannerConfig"])(config);
    const { data: current } = await sb.from('user_settings').select('dashboard_widgets_json').eq('user_id', userId).maybeSingle();
    if (!current) return normalized;
    const raw = typeof current.dashboard_widgets_json === 'string' ? JSON.parse(current.dashboard_widgets_json || '{}') : current.dashboard_widgets_json || {};
    const nextJson = {
        ...(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["pickDashboardWidgets"])(raw),
        __planner_config: normalized
    };
    const { error } = await sb.from('user_settings').update({
        dashboard_widgets_json: nextJson
    }).eq('user_id', userId);
    if (error) throw error;
    return normalized;
}
async function validateUserExerciseIds(sb, userId, requestedIds) {
    const ids = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(requestedIds);
    if (ids.length === 0) return [];
    const { data: rows, error } = await sb.from('exercises').select('id').eq('user_id', userId).in('id', ids);
    if (error) throw error;
    const validSet = new Set((rows || []).map((r)=>r.id));
    return ids.filter((id)=>validSet.has(id));
}
function stripAbsentTag(notes) {
    if (typeof notes !== 'string') return '';
    return notes.replace(/\s*\[Absent -> shifted to \d{4}-\d{2}-\d{2}\]/g, '').trim();
}
async function shiftScheduleOnAbsent(params) {
    const { sb, userId, date, scheduleId, fixedRestWeekdays, syncAttendance = true } = params;
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(date)) {
        throw Object.assign(new Error('Valid date (YYYY-MM-DD) is required'), {
            status: 400
        });
    }
    const plannerConfig = await getUserPlannerConfig(sb, userId);
    const restWeekdays = Array.isArray(fixedRestWeekdays) ? Array.from(new Set(fixedRestWeekdays.filter((d)=>Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6))) : plannerConfig.fixedRestWeekdays;
    if (restWeekdays.length >= 7) {
        throw Object.assign(new Error('Cannot have all 7 days as fixed rest days'), {
            status: 400
        });
    }
    const restSet = new Set(restWeekdays);
    const { data: futureRows, error } = await sb.from('workout_schedules').select('*').eq('user_id', userId).gte('scheduled_date', date).order('scheduled_date', {
        ascending: true
    }).order('created_at', {
        ascending: true
    });
    if (error) throw error;
    const rows = futureRows || [];
    const sameDateRows = rows.filter((r)=>r.scheduled_date === date);
    const targetRow = scheduleId ? sameDateRows.find((r)=>r.id === scheduleId) : sameDateRows.find((r)=>r.status === 'planned') || sameDateRows[0];
    if (!targetRow) {
        if (restSet.has((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWeekdayIndex"])(date))) {
            throw Object.assign(new Error('This date is a fixed rest day and cannot be marked absent'), {
                status: 400
            });
        }
        throw Object.assign(new Error('No planned workout found on this date to shift'), {
            status: 404
        });
    }
    if (targetRow.status === 'rest') {
        throw Object.assign(new Error('Rest days cannot be marked absent'), {
            status: 400
        });
    }
    if (targetRow.status === 'completed') {
        throw Object.assign(new Error('Completed workouts cannot be marked absent'), {
            status: 400
        });
    }
    if (targetRow.status === 'missed') {
        throw Object.assign(new Error('This day is already marked absent/missed'), {
            status: 400
        });
    }
    const movable = [
        targetRow,
        ...rows.filter((r)=>r.scheduled_date > date && r.status === 'planned')
    ];
    const blockedDates = new Set(rows.filter((r)=>r.scheduled_date > date && (r.status === 'rest' || r.status === 'completed' || r.status === 'missed')).map((r)=>r.scheduled_date));
    const existingRowDates = new Set(rows.map((r)=>r.scheduled_date));
    const missingRestDates = [];
    const targetDates = [];
    let cursor = date;
    for(let i = 0; i < movable.length; i += 1){
        const item = movable[i];
        const minFromItem = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["addIsoDays"])(item.scheduled_date, 1);
        const minFromCursor = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["addIsoDays"])(cursor, 1);
        let candidate = minFromItem > minFromCursor ? minFromItem : minFromCursor;
        let guard = 0;
        while((restSet.has((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWeekdayIndex"])(candidate)) || blockedDates.has(candidate)) && guard < 420){
            if (restSet.has((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWeekdayIndex"])(candidate)) && !existingRowDates.has(candidate) && !missingRestDates.includes(candidate)) {
                missingRestDates.push(candidate);
            }
            candidate = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["addIsoDays"])(candidate, 1);
            guard += 1;
        }
        targetDates.push(candidate);
        cursor = candidate;
    }
    const now = new Date().toISOString();
    const shiftedToDate = targetDates[0];
    // 1. Mark the absent date row as 'missed' while preserving its title/exercises for display & undo
    const cleanOriginalNotes = stripAbsentTag(targetRow.notes);
    const missedNotes = cleanOriginalNotes ? `${cleanOriginalNotes} [Absent -> shifted to ${shiftedToDate}]` : `[Absent -> shifted to ${shiftedToDate}]`;
    const { error: missErr } = await sb.from('workout_schedules').update({
        status: 'missed',
        notes: missedNotes.slice(0, 300)
    }).eq('id', targetRow.id).eq('user_id', userId);
    if (missErr) throw missErr;
    // 2. Move movable[1..k-1] to targetDates[1..k-1] and insert shifted copy of targetRow on targetDates[0]
    const rowsToUpsert = [
        {
            id: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["uid"])('sched'),
            user_id: userId,
            scheduled_date: shiftedToDate,
            workout_day_id: targetRow.workout_day_id || null,
            title: targetRow.title,
            category: targetRow.category || 'Strength',
            status: 'planned',
            assigned_exercise_ids_json: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(targetRow.assigned_exercise_ids_json),
            notes: cleanOriginalNotes.slice(0, 300),
            created_at: now
        }
    ];
    for(let i = 1; i < movable.length; i += 1){
        const row = movable[i];
        rowsToUpsert.push({
            id: row.id,
            user_id: userId,
            scheduled_date: targetDates[i],
            workout_day_id: row.workout_day_id || null,
            title: row.title,
            category: row.category || 'Strength',
            status: row.status,
            assigned_exercise_ids_json: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(row.assigned_exercise_ids_json),
            notes: typeof row.notes === 'string' ? row.notes : '',
            created_at: row.created_at || now
        });
    }
    // 4. Populate any newly crossed fixed rest days (e.g. next Sunday) so the calendar shows Rest
    for (const rd of missingRestDates){
        rowsToUpsert.push({
            id: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["uid"])('sched'),
            user_id: userId,
            scheduled_date: rd,
            workout_day_id: null,
            title: 'Rest & Recovery',
            category: 'Rest',
            status: 'rest',
            assigned_exercise_ids_json: [],
            notes: 'Fixed Rest Day',
            created_at: now
        });
    }
    for(let i = 0; i < rowsToUpsert.length; i += 200){
        const chunk = rowsToUpsert.slice(i, i + 200);
        const { error: upErr } = await sb.from('workout_schedules').upsert(chunk, {
            onConflict: 'id'
        });
        if (upErr) throw upErr;
    }
    // 5. Keep attendance synced unless already marked present
    if (syncAttendance) {
        const { data: existingAtt } = await sb.from('attendance_records').select('id, status').eq('user_id', userId).eq('date', date).maybeSingle();
        if (!existingAtt || existingAtt.status !== 'present') {
            await sb.from('attendance_records').upsert({
                id: existingAtt?.id || (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gym$2d$repo$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["uid"])('att'),
                user_id: userId,
                date,
                status: 'missed',
                arrival_time: '',
                departure_time: '',
                duration_minutes: null,
                notes: `Absent — shifted to ${shiftedToDate}`,
                updated_at: now
            }, {
                onConflict: 'user_id,date'
            });
        }
    }
    return {
        shiftedCount: movable.length,
        absentDate: date,
        shiftedToDate,
        fixedRestWeekdays: restWeekdays
    };
}
async function undoAbsentShift(params) {
    const { sb, userId, date, scheduleId, fixedRestWeekdays, syncAttendance = true } = params;
    if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseIsoDate"])(date)) {
        throw Object.assign(new Error('Valid date (YYYY-MM-DD) is required'), {
            status: 400
        });
    }
    const plannerConfig = await getUserPlannerConfig(sb, userId);
    const restWeekdays = Array.isArray(fixedRestWeekdays) ? fixedRestWeekdays : plannerConfig.fixedRestWeekdays;
    const restSet = new Set(restWeekdays);
    const { data: futureRows, error } = await sb.from('workout_schedules').select('*').eq('user_id', userId).gte('scheduled_date', date).order('scheduled_date', {
        ascending: true
    }).order('created_at', {
        ascending: true
    });
    if (error) throw error;
    const rows = futureRows || [];
    const missedRow = scheduleId ? rows.find((r)=>r.id === scheduleId && r.scheduled_date === date && r.status === 'missed') : rows.find((r)=>r.scheduled_date === date && r.status === 'missed');
    if (!missedRow) {
        throw Object.assign(new Error('No absent/missed entry found on this date to undo'), {
            status: 404
        });
    }
    const plannedAfter = rows.filter((r)=>r.scheduled_date > date && r.status === 'planned');
    if (plannedAfter.length === 0) {
        const { error: uErr } = await sb.from('workout_schedules').update({
            status: 'planned',
            notes: stripAbsentTag(missedRow.notes).slice(0, 300)
        }).eq('id', missedRow.id).eq('user_id', userId);
        if (uErr) throw uErr;
    } else {
        const blockedDates = new Set(rows.filter((r)=>r.scheduled_date > date && (r.status === 'rest' || r.status === 'completed' || r.status === 'missed')).map((r)=>r.scheduled_date));
        const targetDates = [
            date
        ];
        let prevAssigned = date;
        for(let j = 1; j < plannedAfter.length; j += 1){
            let cand = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["addIsoDays"])(plannedAfter[j].scheduled_date, -1);
            while(cand > prevAssigned && (restSet.has((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWeekdayIndex"])(cand)) || blockedDates.has(cand))){
                cand = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["addIsoDays"])(cand, -1);
            }
            if (cand <= prevAssigned) {
                cand = plannedAfter[j - 1].scheduled_date;
            }
            targetDates.push(cand);
            prevAssigned = cand;
        }
        const { error: delErr } = await sb.from('workout_schedules').delete().eq('id', missedRow.id).eq('user_id', userId);
        if (delErr) throw delErr;
        const now = new Date().toISOString();
        const pullBackRows = plannedAfter.map((row, j)=>({
                id: row.id,
                user_id: userId,
                scheduled_date: targetDates[j],
                workout_day_id: row.workout_day_id || null,
                title: row.title,
                category: row.category || 'Strength',
                status: row.status,
                assigned_exercise_ids_json: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$planner$2d$utils$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["parseAssignedExerciseIds"])(row.assigned_exercise_ids_json),
                notes: typeof row.notes === 'string' ? row.notes : '',
                created_at: row.created_at || now
            }));
        for(let i = 0; i < pullBackRows.length; i += 200){
            const chunk = pullBackRows.slice(i, i + 200);
            const { error: mvErr } = await sb.from('workout_schedules').upsert(chunk, {
                onConflict: 'id'
            });
            if (mvErr) throw mvErr;
        }
    }
    if (syncAttendance) {
        await sb.from('attendance_records').delete().eq('user_id', userId).eq('date', date).eq('status', 'missed');
    }
    return {
        restored: true,
        date,
        pulledBackCount: plannedAfter.length
    };
}
}),"[project]/src/lib/planner-utils.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "MAX_SCHEDULE_SPAN_DAYS",
    ()=>MAX_SCHEDULE_SPAN_DAYS,
    "WEEKDAY_OPTIONS",
    ()=>WEEKDAY_OPTIONS,
    "addIsoDays",
    ()=>addIsoDays,
    "buildRotatingScheduleEntries",
    ()=>buildRotatingScheduleEntries,
    "formatIsoDate",
    ()=>formatIsoDate,
    "formatShortDate",
    ()=>formatShortDate,
    "getSlotOccurrencePreview",
    ()=>getSlotOccurrencePreview,
    "getWeekdayIndex",
    ()=>getWeekdayIndex,
    "getWeekdayShort",
    ()=>getWeekdayShort,
    "parseAssignedExerciseIds",
    ()=>parseAssignedExerciseIds,
    "parseIsoDate",
    ()=>parseIsoDate
]);
const MAX_SCHEDULE_SPAN_DAYS = 366;
const WEEKDAY_OPTIONS = [
    {
        value: 1,
        short: 'Mon',
        label: 'Monday'
    },
    {
        value: 2,
        short: 'Tue',
        label: 'Tuesday'
    },
    {
        value: 3,
        short: 'Wed',
        label: 'Wednesday'
    },
    {
        value: 4,
        short: 'Thu',
        label: 'Thursday'
    },
    {
        value: 5,
        short: 'Fri',
        label: 'Friday'
    },
    {
        value: 6,
        short: 'Sat',
        label: 'Saturday'
    },
    {
        value: 0,
        short: 'Sun',
        label: 'Sunday'
    }
];
function parseIsoDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}
function formatIsoDate(date) {
    return date.toISOString().slice(0, 10);
}
function addIsoDays(dateStr, days) {
    const d = new Date(`${dateStr}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return formatIsoDate(d);
}
function getWeekdayIndex(dateStr) {
    return new Date(`${dateStr}T00:00:00.000Z`).getUTCDay();
}
function getWeekdayShort(weekday) {
    return WEEKDAY_OPTIONS.find((w)=>w.value === weekday)?.short || '';
}
function formatShortDate(dateStr) {
    return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC'
    });
}
function parseAssignedExerciseIds(raw) {
    if (Array.isArray(raw)) {
        return Array.from(new Set(raw.filter((id)=>typeof id === 'string' && Boolean(id.trim()))));
    }
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return Array.from(new Set(parsed.filter((id)=>typeof id === 'string' && Boolean(id.trim()))));
            }
        } catch  {
            return [];
        }
    }
    return [];
}
function buildRotatingScheduleEntries(params) {
    const start = parseIsoDate(params.startDate);
    const end = parseIsoDate(params.endDate);
    if (!start || !end || end < start || params.slots.length === 0) return [];
    const restSet = new Set(params.fixedRestWeekdays);
    if (restSet.size >= 7) return [];
    const spanDays = Math.min(MAX_SCHEDULE_SPAN_DAYS, Math.floor((end.getTime() - start.getTime()) / 86_400_000));
    const entries = [];
    let trainingIndex = 0;
    for(let offset = 0; offset <= spanDays; offset += 1){
        const dateStr = addIsoDays(params.startDate, offset);
        if (params.blockedDates?.has(dateStr)) {
            continue;
        }
        const weekday = getWeekdayIndex(dateStr);
        if (restSet.has(weekday)) {
            entries.push({
                scheduled_date: dateStr,
                status: 'rest',
                title: 'Rest & Recovery',
                category: 'Rest',
                workout_day_id: null,
                exercise_ids: [],
                notes: 'Fixed Rest Day',
                slotIndex: null,
                roundIndex: null,
                isAlternate: false
            });
            continue;
        }
        const slotIndex = trainingIndex % params.slots.length;
        const roundIndex = Math.floor(trainingIndex / params.slots.length);
        const slot = params.slots[slotIndex];
        const isAlternate = Boolean(slot.alternateEnabled) && roundIndex % 2 === 1;
        const chosenExerciseIds = isAlternate ? slot.alternateExerciseIds : slot.exerciseIds;
        const chosenTitle = isAlternate && slot.alternateTitle.trim() ? slot.alternateTitle.trim() : slot.title.trim();
        entries.push({
            scheduled_date: dateStr,
            status: 'planned',
            title: chosenTitle || `Workout Day ${slotIndex + 1}`,
            category: slot.category.trim() || 'Strength',
            workout_day_id: chosenExerciseIds.length > 0 ? null : slot.workoutDayId || null,
            exercise_ids: chosenExerciseIds,
            notes: slot.notes || '',
            slotIndex,
            roundIndex,
            isAlternate
        });
        trainingIndex += 1;
    }
    return entries;
}
function getSlotOccurrencePreview(startDate, fixedRestWeekdays, cycleLength) {
    const start = parseIsoDate(startDate);
    if (!start || cycleLength < 1 || fixedRestWeekdays.length >= 7) {
        return Array.from({
            length: Math.max(1, cycleLength)
        }, ()=>({
                firstDate: '',
                secondDate: '',
                firstShort: '',
                secondShort: ''
            }));
    }
    const restSet = new Set(fixedRestWeekdays);
    const trainingDates = [];
    let cursor = startDate;
    let guard = 0;
    while(trainingDates.length < cycleLength * 2 && guard < 60){
        if (!restSet.has(getWeekdayIndex(cursor))) {
            trainingDates.push(cursor);
        }
        cursor = addIsoDays(cursor, 1);
        guard += 1;
    }
    return Array.from({
        length: cycleLength
    }, (_, idx)=>{
        const firstDate = trainingDates[idx] || '';
        const secondDate = trainingDates[idx + cycleLength] || '';
        return {
            firstDate,
            secondDate,
            firstShort: firstDate ? getWeekdayShort(getWeekdayIndex(firstDate)) : '',
            secondShort: secondDate ? getWeekdayShort(getWeekdayIndex(secondDate)) : ''
        };
    });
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
    globalForAuth.__kunalGymSecret = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].randomBytes(32).toString("hex");
}
function getSessionSecret() {
    const configuredSecret = process.env.SESSION_SECRET?.trim();
    if (configuredSecret && configuredSecret.length >= 32) return configuredSecret;
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    return globalForAuth.__kunalGymSecret;
}
function hashPassword(password) {
    const salt = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].randomBytes(16).toString("hex");
    const hash = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${hash}`;
}
function verifyPassword(password, storedHash) {
    const parts = storedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    const derived = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].timingSafeEqual(derived, keyBuf);
}
function signAuthToken(userId) {
    const payload = Buffer.from(JSON.stringify({
        uid: userId,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30
    })).toString("base64url");
    const sig = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
    return `${payload}.${sig}`;
}
async function verifyAuthToken(token) {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = __TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!__TURBOPACK__imported__module__$5b$externals$5d2f$node$3a$crypto__$5b$external$5d$__$28$node$3a$crypto$2c$__cjs$29$__["default"].timingSafeEqual(sigBuf, expectedBuf)) return null;
    try {
        const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
            return null;
        }
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const { data, error } = await sb.from("users").select("id").eq("id", parsed.uid).maybeSingle();
        if (error || !data) return null;
        return data.id;
    } catch  {
        return null;
    }
}
async function requireUserId(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }
    const token = authHeader.slice(7).trim();
    return verifyAuthToken(token);
}
}),"[project]/src/lib/supabase-server.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "formatDbError",
    ()=>formatDbError,
    "getStorageMode",
    ()=>getStorageMode,
    "getSupabaseAdmin",
    ()=>getSupabaseAdmin,
    "getSupabaseEnv",
    ()=>getSupabaseEnv,
    "isSupabaseConfigured",
    ()=>isSupabaseConfigured
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$local$2d$database$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/local-database.ts [app-route] (ecmascript)");
;
;
function getSupabaseEnv() {
    const url = (("TURBOPACK compile-time value", "https://anhucfeldkykjxipbomp.supabase.co") || process.env.SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const configured = Boolean(url && key) && url.startsWith('https://') && !url.includes('YOUR_SUPABASE') && !key.includes('YOUR_SUPABASE');
    return {
        url,
        key,
        configured
    };
}
function isSupabaseConfigured() {
    return ("TURBOPACK compile-time value", "development") !== 'production' || getSupabaseEnv().configured;
}
function getStorageMode() {
    return ("TURBOPACK compile-time falsy", 0) ? "TURBOPACK unreachable" : 'local';
}
let cachedClient = null;
let cachedSignature = '';
function getSupabaseAdmin() {
    if (getStorageMode() === 'local') {
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$local$2d$database$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getLocalDatabaseClient"])();
    }
    //TURBOPACK unreachable
    ;
    const url = undefined, key = undefined, configured = undefined;
    const signature = undefined;
}
function formatDbError(err) {
    const errorRecords = [];
    let currentError = err;
    for(let depth = 0; depth < 3; depth += 1){
        if (typeof currentError !== 'object' || currentError === null) break;
        const record = currentError;
        errorRecords.push(record);
        currentError = record.error ?? record.cause;
    }
    const getStringField = (field)=>{
        for (const record of errorRecords){
            const value = record[field];
            if (typeof value === 'string') return value;
        }
        return undefined;
    };
    const code = getStringField('code');
    const unknownErrorFields = errorRecords[0] ? Object.keys(errorRecords[0]) : [];
    const fallbackMessage = errorRecords.length ? `Database request failed (unrecognized error fields: ${unknownErrorFields.join(', ') || 'none'})` : 'Database request failed';
    const message = err instanceof Error ? err.message : typeof err === 'string' ? err : getStringField('message') || getStringField('error_description') || getStringField('error') || getStringField('details') || getStringField('hint') || getStringField('statusText') || fallbackMessage;
    if (message === 'SUPABASE_NOT_CONFIGURED') {
        return {
            status: 503,
            code: 'SUPABASE_NOT_CONFIGURED',
            message: 'Supabase is not configured for production. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the deployment environment.'
        };
    }
    if (message === 'SESSION_SECRET_NOT_CONFIGURED') {
        return {
            status: 503,
            code: 'SESSION_SECRET_NOT_CONFIGURED',
            message: 'Set SESSION_SECRET in the production environment so sessions work across Vercel functions.'
        };
    }
    if (code === '42P01' || code === 'PGRST205') {
        return {
            status: 503,
            code: 'SUPABASE_SCHEMA_MISSING',
            message: 'Supabase database tables were not found. Run supabase/schema.sql in your Supabase SQL Editor.'
        };
    }
    return {
        status: 500,
        message,
        code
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
}),"[externals]/node:fs [external] (node:fs, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:fs", () => require("node:fs"));

module.exports = mod;
}),"[externals]/node:path [external] (node:path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:path", () => require("node:path"));

module.exports = mod;
}),"[externals]/node:stream [external] (node:stream, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),"[externals]/path [external] (path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
})];

//# sourceMappingURL=%5Broot-of-the-server%5D__0dtsdmq9hsz5f._.js.map