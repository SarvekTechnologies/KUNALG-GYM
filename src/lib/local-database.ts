import Database from 'better-sqlite3';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

type Row = Record<string, any>;
type Filter = {
  field: string;
  operator:
    | 'eq'
    | 'neq'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'in'
    | 'is'
    | 'ilike'
    | 'not';
  value: unknown;
  negate?: boolean;
};
type Order = { field: string; ascending: boolean };
type QueryAction = 'select' | 'insert' | 'upsert' | 'update' | 'delete';
type Cardinality = 'many' | 'single' | 'maybeSingle';
type LocalError = { message: string; code?: string };
type QueryResult = { data: any; error: LocalError | null; count: number | null };
type Relation = {
  table: string;
  foreignKey: string;
  targetKey: string;
  many?: boolean;
};
type Selection = {
  field: string;
  relation?: string;
  inner: boolean;
  children?: Selection[];
};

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
  'dismissed_reminders',
]);

const RELATIONS: Record<string, Record<string, Relation>> = {
  workout_days: {
    workout_splits: {
      table: 'workout_splits',
      foreignKey: 'split_id',
      targetKey: 'id',
    },
    workout_day_exercises: {
      table: 'workout_day_exercises',
      foreignKey: 'id',
      targetKey: 'workout_day_id',
      many: true,
    },
  },
  workout_day_exercises: {
    workout_days: {
      table: 'workout_days',
      foreignKey: 'workout_day_id',
      targetKey: 'id',
    },
    exercises: {
      table: 'exercises',
      foreignKey: 'exercise_id',
      targetKey: 'id',
    },
  },
  workout_sessions: {
    workout_days: {
      table: 'workout_days',
      foreignKey: 'workout_day_id',
      targetKey: 'id',
    },
    session_exercises: {
      table: 'session_exercises',
      foreignKey: 'id',
      targetKey: 'session_id',
      many: true,
    },
  },
  workout_schedules: {
    workout_days: {
      table: 'workout_days',
      foreignKey: 'workout_day_id',
      targetKey: 'id',
    },
  },
  session_exercises: {
    workout_sessions: {
      table: 'workout_sessions',
      foreignKey: 'session_id',
      targetKey: 'id',
    },
    exercises: {
      table: 'exercises',
      foreignKey: 'exercise_id',
      targetKey: 'id',
    },
    exercise_sets: {
      table: 'exercise_sets',
      foreignKey: 'id',
      targetKey: 'session_exercise_id',
      many: true,
    },
  },
  exercise_sets: {
    session_exercises: {
      table: 'session_exercises',
      foreignKey: 'session_exercise_id',
      targetKey: 'id',
    },
  },
  personal_records: {
    exercises: {
      table: 'exercises',
      foreignKey: 'exercise_id',
      targetKey: 'id',
    },
    workout_sessions: {
      table: 'workout_sessions',
      foreignKey: 'session_id',
      targetKey: 'id',
    },
  },
};

const globalForDatabase = globalThis as typeof globalThis & {
  __kunalGymDatabase?: Database.Database;
  __kunalGymTxQueue?: Promise<void>;
  __kunalGymTxStore?: AsyncLocalStorage<boolean>;
};

const txStorage =
  globalForDatabase.__kunalGymTxStore ||
  (globalForDatabase.__kunalGymTxStore = new AsyncLocalStorage<boolean>());

async function runSerializedWrite<T>(fn: () => Promise<T>): Promise<T> {
  if (txStorage.getStore()) {
    return fn();
  }
  const previous = globalForDatabase.__kunalGymTxQueue || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForDatabase.__kunalGymTxQueue = previous.then(() => gate, () => gate);
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function runLocalTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (txStorage.getStore()) {
    return fn();
  }
  return runSerializedWrite(async () => {
    const db = getDatabase();
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = await txStorage.run(true, fn);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        if (db.inTransaction) db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  });
}

function getDatabase(): Database.Database {
  if (globalForDatabase.__kunalGymDatabase) {
    return globalForDatabase.__kunalGymDatabase;
  }

  const filePath =
    process.env.GYM_TRACKER_DB_PATH ||
    join(process.cwd(), '.data', 'gym-tracker.sqlite');
  mkdirSync(dirname(filePath), { recursive: true });

  const database = new Database(filePath);
  database.pragma('journal_mode = WAL');
  database.pragma('busy_timeout = 5000');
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

function rowKey(table: string, row: Row): string {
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

function splitSelection(selection: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < selection.length; index += 1) {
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

function parseSelection(selection: string): Selection[] {
  return splitSelection(selection || '*').map((part) => {
    const open = part.indexOf('(');
    if (open < 0 || !part.endsWith(')')) {
      return { field: part, inner: false };
    }

    const relationSpec = part.slice(0, open).trim();
    const relation = (relationSpec.split(':').pop() || relationSpec)
      .split('!')[0]
      .trim();

    return {
      field: relation,
      relation,
      inner: relationSpec.includes('!inner'),
      children: parseSelection(part.slice(open + 1, -1)),
    };
  });
}

function getRows(
  table: string,
  database: Database.Database,
  cache: Map<string, Row[]>,
): Row[] {
  const cached = cache.get(table);
  if (cached) return cached;

  const rows = database
    .prepare('SELECT row_json FROM local_rows WHERE table_name = ?')
    .all(table)
    .map((item) => item as { row_json: string })
    .map((item) => JSON.parse(item.row_json) as Row);
  cache.set(table, rows);
  return rows;
}

function relatedRows(
  table: string,
  row: Row,
  relationName: string,
  database: Database.Database,
  cache: Map<string, Row[]>,
): Row[] {
  const relation = RELATIONS[table]?.[relationName];
  if (!relation) return [];

  const value = row[relation.foreignKey];
  if (value === null || value === undefined) return [];

  return getRows(relation.table, database, cache).filter(
    (related) => related[relation.targetKey] === value,
  );
}

function resolveField(
  table: string,
  row: Row,
  field: string,
  database: Database.Database,
  cache: Map<string, Row[]>,
): unknown {
  const [relationName, ...remaining] = field.split('.');
  if (remaining.length === 0) return row[relationName];

  const related = relatedRows(table, row, relationName, database, cache);
  if (related.length === 0) return undefined;

  const relation = RELATIONS[table]?.[relationName];
  const values = related.map((relatedRow) =>
    resolveField(
      relation?.table || relationName,
      relatedRow,
      remaining.join('.'),
      database,
      cache,
    ),
  );
  return relation?.many ? values : values[0];
}

function compareValues(left: unknown, right: unknown): number {
  if (left === right) return 0;
  if (left === null || left === undefined) return -1;
  if (right === null || right === undefined) return 1;
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return String(left).localeCompare(String(right));
}

function matchesFilter(
  table: string,
  row: Row,
  filter: Filter,
  database: Database.Database,
  cache: Map<string, Row[]>,
): boolean {
  const actual = resolveField(table, row, filter.field, database, cache);
  const values = Array.isArray(actual) ? actual : [actual];
  const matches = values.some((value) => {
    switch (filter.operator) {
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
      case 'ilike': {
        if (typeof value !== 'string' || typeof filter.value !== 'string') {
          return false;
        }
        const pattern = filter.value
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          .replace(/%/g, '.*')
          .replace(/_/g, '.');
        return new RegExp(`^${pattern}$`, 'i').test(value);
      }
      case 'not':
        return value !== filter.value;
    }
  });
  return filter.negate ? !matches : matches;
}

function hasRequiredRelations(
  table: string,
  row: Row,
  selections: Selection[],
  database: Database.Database,
  cache: Map<string, Row[]>,
): boolean {
  return selections.every((selection) => {
    if (!selection.relation || !selection.children) return true;
    const related = relatedRows(
      table,
      row,
      selection.relation,
      database,
      cache,
    );
    if (
      selection.inner &&
      (related.length === 0 ||
        !related.every((relatedRow) =>
          hasRequiredRelations(
            RELATIONS[table]?.[selection.relation!]?.table || selection.relation!,
            relatedRow,
            selection.children!,
            database,
            cache,
          ),
        ))
    ) {
      return false;
    }
    return related.every((relatedRow) =>
      hasRequiredRelations(
        RELATIONS[table]?.[selection.relation!]?.table || selection.relation!,
        relatedRow,
        selection.children!,
        database,
        cache,
      ),
    );
  });
}

function projectRow(
  table: string,
  row: Row,
  selections: Selection[],
  database: Database.Database,
  cache: Map<string, Row[]>,
): Row {
  const projected: Row = {};

  for (const selection of selections) {
    if (selection.field === '*') {
      Object.assign(projected, row);
      continue;
    }

    if (selection.relation && selection.children) {
      const relation = RELATIONS[table]?.[selection.relation];
      const related = relatedRows(
        table,
        row,
        selection.relation,
        database,
        cache,
      );
      const nested = related.map((relatedRow) =>
        projectRow(
          relation?.table || selection.relation!,
          relatedRow,
          selection.children!,
          database,
          cache,
        ),
      );
      projected[selection.relation] = relation?.many
        ? nested
        : nested[0] || null;
      continue;
    }

    const [alias, field] = selection.field.split(':');
    projected[alias || field] = row[field || alias];
  }

  return projected;
}

class LocalQueryBuilder implements PromiseLike<QueryResult> {
  private action: QueryAction = 'select';
  private filters: Filter[] = [];
  private orders: Order[] = [];
  private limitValue: number | undefined;
  private selection = '*';
  private returnRows = false;
  private countRequested = false;
  private headOnly = false;
  private cardinality: Cardinality = 'many';
  private mutationValues: Row[] = [];
  private updateValues: Row = {};
  private conflictFields: string[] = [];

  constructor(
    private readonly table: string,
    private readonly database: Database.Database,
  ) {}

  select(
    selection = '*',
    options?: { count?: string; head?: boolean },
  ): this {
    this.selection = selection;
    this.returnRows = this.action !== 'select';
    this.countRequested = options?.count === 'exact';
    this.headOnly = options?.head === true;
    return this;
  }

  insert(values: Row | Row[]): this {
    this.action = 'insert';
    this.mutationValues = Array.isArray(values) ? values : [values];
    return this;
  }

  upsert(values: Row | Row[], options?: { onConflict?: string }): this {
    this.action = 'upsert';
    this.mutationValues = Array.isArray(values) ? values : [values];
    this.conflictFields = options?.onConflict
      ? options.onConflict.split(',').map((field) => field.trim())
      : [];
    return this;
  }

  update(values: Row): this {
    this.action = 'update';
    this.updateValues = values;
    return this;
  }

  delete(): this {
    this.action = 'delete';
    return this;
  }

  eq(field: string, value: unknown): this {
    return this.addFilter(field, 'eq', value);
  }

  neq(field: string, value: unknown): this {
    return this.addFilter(field, 'neq', value);
  }

  gt(field: string, value: unknown): this {
    return this.addFilter(field, 'gt', value);
  }

  gte(field: string, value: unknown): this {
    return this.addFilter(field, 'gte', value);
  }

  lt(field: string, value: unknown): this {
    return this.addFilter(field, 'lt', value);
  }

  lte(field: string, value: unknown): this {
    return this.addFilter(field, 'lte', value);
  }

  in(field: string, values: unknown[]): this {
    return this.addFilter(field, 'in', values);
  }

  is(field: string, value: unknown): this {
    return this.addFilter(field, 'is', value);
  }

  ilike(field: string, pattern: string): this {
    return this.addFilter(field, 'ilike', pattern);
  }

  not(field: string, operator: string, value: unknown): this {
    if (operator === 'in') {
      const list = Array.isArray(value)
        ? value
        : typeof value === 'string'
          ? value
              .replace(/^\(|\)$/g, '')
              .split(',')
              .map((v) => v.trim().replace(/^"|"$/g, ''))
              .filter(Boolean)
          : [];
      this.filters.push({
        field,
        operator: 'in',
        value: list,
        negate: true,
      });
      return this;
    }
    this.filters.push({
      field,
      operator: 'not',
      value: operator === 'is' && value === 'null' ? null : value,
    });
    return this;
  }

  order(field: string, options?: { ascending?: boolean }): this {
    this.orders.push({ field, ascending: options?.ascending !== false });
    return this;
  }

  limit(value: number): this {
    this.limitValue = Math.max(0, value);
    return this;
  }

  single(): this {
    this.cardinality = 'single';
    return this;
  }

  maybeSingle(): this {
    this.cardinality = 'maybeSingle';
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?:
      | ((value: QueryResult) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): Promise<TResult1 | TResult2> {
    if (this.action !== 'select' && !txStorage.getStore()) {
      return runSerializedWrite(() => Promise.resolve(this.execute())).then(
        onfulfilled,
        onrejected,
      );
    }
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private addFilter(
    field: string,
    operator: Filter['operator'],
    value: unknown,
  ): this {
    this.filters.push({ field, operator, value });
    return this;
  }

  private execute(): QueryResult {
    try {
      const cache = new Map<string, Row[]>();
      const selections = parseSelection(this.selection);
      let rows = getRows(this.table, this.database, cache);

      if (this.action === 'select') {
        rows = rows.filter((row) =>
          this.filters.every((filter) =>
            matchesFilter(this.table, row, filter, this.database, cache),
          ),
        );
        rows = rows.filter((row) =>
          hasRequiredRelations(
            this.table,
            row,
            selections,
            this.database,
            cache,
          ),
        );
        const count = rows.length;

        for (const order of [...this.orders].reverse()) {
          rows.sort((left, right) => {
            const comparison = compareValues(
              resolveField(this.table, left, order.field, this.database, cache),
              resolveField(this.table, right, order.field, this.database, cache),
            );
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
            count: this.countRequested ? count : null,
          };
        }

        const data = rows.map((row) =>
          projectRow(this.table, row, selections, this.database, cache),
        );
        return this.formatCardinality(data, count);
      }

      const changedRows = this.executeMutation(cache);
      if (!this.returnRows) {
        return { data: null, error: null, count: null };
      }
      const data = changedRows.map((row) =>
        projectRow(this.table, row, selections, this.database, cache),
      );
      return this.formatCardinality(data, null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Local database request failed';
      return {
        data: null,
        error: { message, code: 'LOCAL_DATABASE_ERROR' },
        count: null,
      };
    }
  }

  private formatCardinality(data: Row[], count: number | null): QueryResult {
    if (this.cardinality === 'single') {
      if (data.length !== 1) {
        return {
          data: null,
          error: {
            message: `Expected one row from ${this.table}, received ${data.length}`,
            code: 'PGRST116',
          },
          count,
        };
      }
      return { data: data[0], error: null, count };
    }
    if (this.cardinality === 'maybeSingle') {
      if (data.length > 1) {
        return {
          data: null,
          error: {
            message: `Expected at most one row from ${this.table}, received ${data.length}`,
            code: 'PGRST116',
          },
          count,
        };
      }
      return { data: data[0] || null, error: null, count };
    }
    return { data, error: null, count };
  }

  private executeMutation(cache: Map<string, Row[]>): Row[] {
    const database = this.database;
    const readMatching = (rows: Row[]) =>
      rows.filter((row) =>
        this.filters.every((filter) =>
          matchesFilter(this.table, row, filter, database, cache),
        ),
      );

    if (this.action === 'insert' || this.action === 'upsert') {
      const changedRows: Row[] = [];
      const conflictFields =
        this.conflictFields.length > 0 ? this.conflictFields : ['id'];
      const insertRow = database.prepare(
        'INSERT INTO local_rows (table_name, row_id, row_json) VALUES (?, ?, ?)',
      );
      const updateRow = database.prepare(
        'UPDATE local_rows SET row_id = ?, row_json = ? WHERE table_name = ? AND row_id = ?',
      );

      const transaction = database.transaction(() => {
        cache.delete(this.table);
        const rows = getRows(this.table, database, cache);
        for (const input of this.mutationValues) {
          const current =
            this.action === 'upsert'
              ? rows.find((row) =>
                  conflictFields.every(
                    (field) =>
                      input[field] !== undefined && row[field] === input[field],
                  ),
                )
              : undefined;
          if (current) {
            const merged = { ...current, ...input };
            const oldKey = rowKey(this.table, current);
            const newKey = rowKey(this.table, merged);
            updateRow.run(
              newKey,
              JSON.stringify(merged),
              this.table,
              oldKey,
            );
            Object.assign(current, merged);
            changedRows.push(merged);
          } else {
            const key = rowKey(this.table, input);
            insertRow.run(this.table, key, JSON.stringify(input));
            rows.push(input);
            changedRows.push(input);
          }
        }
        cache.set(this.table, rows);
      });
      transaction();
      return changedRows;
    }

    if (this.action === 'update') {
      const changedRows: Row[] = [];
      const updateRow = database.prepare(
        'UPDATE local_rows SET row_id = ?, row_json = ? WHERE table_name = ? AND row_id = ?',
      );
      const transaction = database.transaction(() => {
        cache.delete(this.table);
        const rows = getRows(this.table, database, cache);
        for (const row of readMatching(rows)) {
          const oldKey = rowKey(this.table, row);
          const updated = { ...row, ...this.updateValues };
          const newKey = rowKey(this.table, updated);
          updateRow.run(newKey, JSON.stringify(updated), this.table, oldKey);
          Object.assign(row, updated);
          changedRows.push(updated);
        }
        cache.set(this.table, rows);
      });
      transaction();
      return changedRows;
    }

    const deleteRow = database.prepare(
      'DELETE FROM local_rows WHERE table_name = ? AND row_id = ?',
    );
    const updateChildRow = database.prepare(
      'UPDATE local_rows SET row_id = ?, row_json = ? WHERE table_name = ? AND row_id = ?',
    );
    const deleteChildRows = (
      childTable: string,
      foreignField: string,
      parentIds: Set<string>,
    ) => {
      if (parentIds.size === 0) return new Set<string>();
      const childRows = getRows(childTable, database, cache);
      const removedIds = new Set<string>();
      const remaining: Row[] = [];
      for (const child of childRows) {
        if (parentIds.has(String(child[foreignField] ?? ''))) {
          deleteRow.run(childTable, rowKey(childTable, child));
          if (typeof child.id === 'string') removedIds.add(child.id);
        } else {
          remaining.push(child);
        }
      }
      cache.set(childTable, remaining);
      return removedIds;
    };
    const nullifyChildForeignKey = (
      childTable: string,
      foreignField: string,
      parentIds: Set<string>,
    ) => {
      if (parentIds.size === 0) return;
      const childRows = getRows(childTable, database, cache);
      for (const child of childRows) {
        if (parentIds.has(String(child[foreignField] ?? ''))) {
          const key = rowKey(childTable, child);
          child[foreignField] = null;
          updateChildRow.run(key, JSON.stringify(child), childTable, key);
        }
      }
      cache.set(childTable, childRows);
    };

    let deletedRows: Row[] = [];
    const transaction = database.transaction(() => {
      cache.delete(this.table);
      const rows = getRows(this.table, database, cache);
      const matching = new Set(readMatching(rows));
      deletedRows = [...matching];

      const deletedIds = new Set<string>();
      for (const row of matching) {
        deleteRow.run(this.table, rowKey(this.table, row));
        if (typeof row.id === 'string') deletedIds.add(row.id);
      }

      if (this.table === 'workout_sessions' && deletedIds.size > 0) {
        const deletedSeIds = deleteChildRows('session_exercises', 'session_id', deletedIds);
        deleteChildRows('exercise_sets', 'session_exercise_id', deletedSeIds);
        nullifyChildForeignKey('personal_records', 'session_id', deletedIds);
      } else if (this.table === 'session_exercises' && deletedIds.size > 0) {
        deleteChildRows('exercise_sets', 'session_exercise_id', deletedIds);
      } else if (this.table === 'workout_splits' && deletedIds.size > 0) {
        const deletedDayIds = deleteChildRows('workout_days', 'split_id', deletedIds);
        deleteChildRows('workout_day_exercises', 'workout_day_id', deletedDayIds);
        nullifyChildForeignKey('workout_sessions', 'workout_day_id', deletedDayIds);
        nullifyChildForeignKey('workout_schedules', 'workout_day_id', deletedDayIds);
      } else if (this.table === 'workout_days' && deletedIds.size > 0) {
        deleteChildRows('workout_day_exercises', 'workout_day_id', deletedIds);
        nullifyChildForeignKey('workout_sessions', 'workout_day_id', deletedIds);
        nullifyChildForeignKey('workout_schedules', 'workout_day_id', deletedIds);
      } else if (this.table === 'exercises' && deletedIds.size > 0) {
        deleteChildRows('workout_day_exercises', 'exercise_id', deletedIds);
        deleteChildRows('personal_records', 'exercise_id', deletedIds);
        deleteChildRows('dismissed_reminders', 'exercise_id', deletedIds);
      }

      cache.set(
        this.table,
        rows.filter((row) => !matching.has(row)),
      );
    });
    transaction();
    return deletedRows;
  }
}

export function getLocalDatabaseClient() {
  return {
    from(table: string) {
      if (!TABLES.has(table)) {
        throw new Error(`Unknown local database table: ${table}`);
      }
      return new LocalQueryBuilder(table, getDatabase());
    },
  };
}
