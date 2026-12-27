import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { migrate } from './ledger.ts'

export type SqlDb = {
  exec(sql: string): Promise<void>
  get<T>(sql: string, params?: unknown[]): Promise<T | undefined>
  all<T>(sql: string, params?: unknown[]): Promise<T[]>
  run(sql: string, params?: unknown[]): Promise<number>
  tx<T>(fn: (db: SqlDb) => Promise<T>): Promise<T>
}

function sqliteDb(raw: DatabaseSync): SqlDb {
  const db: SqlDb = {
    async exec(sql) {
      raw.exec(sql)
    },
    async get(sql, params = []) {
      return raw.prepare(sql).get(...params) as never
    },
    async all(sql, params = []) {
      return raw.prepare(sql).all(...params) as never
    },
    async run(sql, params = []) {
      const result = raw.prepare(sql).run(...params)
      return Number(result.lastInsertRowid)
    },
    async tx(fn) {
      raw.exec('BEGIN')
      try {
        const value = await fn(db)
        raw.exec('COMMIT')
        return value
      } catch (err) {
        raw.exec('ROLLBACK')
        throw err
      }
    },
  }
  return db
}

function pgSql(sql: string) {
  let i = 0
  return sql.replace(/\?/g, () => `$${++i}`)
}

function pgDb(query: (sql: string, params?: unknown[]) => Promise<pg.QueryResult>, tx: SqlDb['tx']): SqlDb {
  return {
    async exec(sql) {
      await query(sql)
    },
    async get(sql, params = []) {
      const result = await query(pgSql(sql), params)
      return result.rows[0] as never
    },
    async all(sql, params = []) {
      const result = await query(pgSql(sql), params)
      return result.rows as never
    },
    async run(sql, params = []) {
      const text = /^\s*insert/i.test(sql) && !/returning/i.test(sql) ? `${sql} RETURNING id` : sql
      const result = await query(pgSql(text), params)
      return Number(result.rows[0]?.id ?? 0)
    },
    tx,
  }
}

export async function openDb(path: string) {
  mkdirSync(dirname(path), { recursive: true })
  const raw = new DatabaseSync(path)
  const db = sqliteDb(raw)
  await migrate(db)
  return db
}

export async function openStore() {
  const url = process.env.DATABASE_URL
  if (!url) {
    const { fileURLToPath } = await import('node:url')
    const { join } = await import('node:path')
    return openDb(join(fileURLToPath(new URL('..', import.meta.url)), 'data', 'khata.sqlite'))
  }
  const local = /localhost|127\.0\.0\.1/.test(url)
  const pool = new pg.Pool({
    connectionString: url,
    ssl: local ? undefined : { rejectUnauthorized: false },
    options: local ? undefined : '-c search_path=khata,public',
  })
  if (!local) await pool.query('CREATE SCHEMA IF NOT EXISTS khata')
  const base = pgDb(
    (sql, params) => pool.query(sql, params),
    async (fn) => {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const scoped = pgDb(
          (sql, params) => client.query(sql, params),
          async (inner) => inner(scoped),
        )
        const value = await fn(scoped)
        await client.query('COMMIT')
        return value
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    },
  )
  await migrate(base)
  return base
}
