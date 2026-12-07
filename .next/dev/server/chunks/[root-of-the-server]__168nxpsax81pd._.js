module.exports=[(()=>{"use strict";return["[project]/src/app/api/schedules/[id]/route.ts [app-route] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "DELETE",
    ()=>DELETE,
    "PATCH",
    ()=>PATCH
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/api-handler.ts [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase-server.ts [app-route] (ecmascript)");
;
;
;
async function PATCH(req, context) {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["withAuth"])(req, async (userId)=>{
        const { id } = await context.params;
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const { data: existing } = await sb.from('workout_schedules').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
        if (!existing) {
            return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Schedule entry not found', 404);
        }
        const body = await req.json().catch(()=>({}));
        const { scheduled_date, workout_day_id, title, category, status, notes, assigned_exercise_ids } = body || {};
        let nextTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : existing.title;
        let nextCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : existing.category;
        let nextDayId = existing.workout_day_id;
        if (workout_day_id !== undefined) {
            if (!workout_day_id) {
                nextDayId = null;
            } else {
                const { data: day } = await sb.from('workout_days').select('id, name, category').eq('id', workout_day_id).eq('user_id', userId).maybeSingle();
                if (day) {
                    nextDayId = day.id;
                    if (!title) nextTitle = day.name;
                    if (!category) nextCat = day.category;
                }
            }
        }
        const { data: updated, error } = await sb.from('workout_schedules').update({
            scheduled_date: typeof scheduled_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(scheduled_date) ? scheduled_date : existing.scheduled_date,
            workout_day_id: nextDayId,
            title: nextTitle,
            category: nextCat,
            status: [
                'planned',
                'rest',
                'missed',
                'completed'
            ].includes(status) ? status : existing.status,
            notes: typeof notes === 'string' ? notes.slice(0, 300) : existing.notes,
            assigned_exercise_ids_json: Array.isArray(assigned_exercise_ids) ? assigned_exercise_ids : existing.assigned_exercise_ids_json
        }).eq('id', existing.id).eq('user_id', userId).select().single();
        if (error) throw error;
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            ...updated,
            assigned_exercise_ids_json: typeof updated.assigned_exercise_ids_json === 'string' ? updated.assigned_exercise_ids_json : JSON.stringify(updated.assigned_exercise_ids_json || [])
        });
    });
}
async function DELETE(req, context) {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["withAuth"])(req, async (userId)=>{
        const { id } = await context.params;
        const sb = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2d$server$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getSupabaseAdmin"])();
        const { data: existing } = await sb.from('workout_schedules').select('id').eq('id', id).eq('user_id', userId).maybeSingle();
        if (!existing) {
            return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$api$2d$handler$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["jsonError"])('Schedule entry not found', 404);
        }
        const { error } = await sb.from('workout_schedules').delete().eq('id', id).eq('user_id', userId);
        if (error) throw error;
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            deleted: true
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

//# sourceMappingURL=%5Broot-of-the-server%5D__168nxpsax81pd._.js.map