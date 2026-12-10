import type { Env } from '../../src/worker/env';
import { testEnv } from './helpers';

/**
 * D1 "rows read" meter for tests. Wraps env.DB so every statement (run/all/first/raw/batch)
 * adds its meta.rows_read / rows_written to a counter. Free plan: 5,000,000 rows read and
 * 100,000 rows written per day for the whole app, so hot paths (things that run every few
 * seconds or every photo) must read a small, FIXED number of rows that does not grow with
 * old data. Tests seed lots of old rows and then check the meter.
 */
export interface Meter {
  read: number;
  written: number;
  /** Per-statement log (sql, rows read) for readable failure messages. */
  log: { sql: string; read: number }[];
}

export function meteredEnv(base: Env = testEnv): { env: Env; meter: Meter; reset(): void; top(n?: number): string } {
  const meter: Meter = { read: 0, written: 0, log: [] };
  const add = (sql: string, meta: any) => {
    const r = Number(meta?.rows_read ?? 0);
    meter.read += r;
    meter.written += Number(meta?.rows_written ?? 0);
    meter.log.push({ sql: sql.replace(/\s+/g, ' ').slice(0, 160), read: r });
  };
  const wrap = (sql: string, stmt: D1PreparedStatement): D1PreparedStatement => {
    const w: any = {
      __inner: stmt,
      __sql: sql,
      bind: (...args: unknown[]) => wrap(sql, stmt.bind(...args)),
      async run() {
        const r = await stmt.run();
        add(sql, r.meta);
        return r;
      },
      async all() {
        const r = await stmt.all();
        add(sql, r.meta);
        return r;
      },
      // first() and raw() do not return meta: run all() instead and shape the answer the same way.
      async first(col?: string) {
        const r = await stmt.all<any>();
        add(sql, r.meta);
        const row = r.results[0] ?? null;
        return col ? (row ? row[col] ?? null : null) : row;
      },
      async raw(opts?: any) {
        const r = await stmt.all<any>();
        add(sql, r.meta);
        const rows = r.results.map((x: any) => Object.values(x));
        return opts?.columnNames ? [Object.keys(r.results[0] ?? {}), ...rows] : rows;
      },
    };
    return w as D1PreparedStatement;
  };
  const db = base.DB;
  const DB = new Proxy(db, {
    get(target, prop) {
      if (prop === 'prepare') return (sql: string) => wrap(sql, target.prepare(sql));
      if (prop === 'batch')
        return async (stmts: any[]) => {
          const res = await target.batch(stmts.map((s) => s.__inner ?? s));
          res.forEach((r, i) => add(stmts[i].__sql ?? '(batch)', r.meta));
          return res;
        };
      const v = (target as any)[prop];
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  const env = { ...base, DB } as Env;
  return {
    env,
    meter,
    reset() {
      meter.read = 0;
      meter.written = 0;
      meter.log.length = 0;
    },
    top(n = 5) {
      return [...meter.log].sort((a, b) => b.read - a.read).slice(0, n).map((l) => `${l.read}  ${l.sql}`).join('\n');
    },
  };
}
