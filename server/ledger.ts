import type { DatabaseSync } from 'node:sqlite'

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense'

export type Account = {
  id: number
  code: string
  name: string
  type: AccountType
  seed: number
}

export type LineInput = {
  accountId: number
  debit: number
  credit: number
}

export type EntryInput = {
  date: string
  memo: string
  lines: LineInput[]
}

export class LedgerError extends Error {}

const SEED: Array<[string, string, AccountType]> = [
  ['1000', 'Cash', 'asset'],
  ['1010', 'Bank', 'asset'],
  ['2000', 'Credit card', 'liability'],
  ['3000', 'Opening equity', 'equity'],
  ['4000', 'Salary', 'income'],
  ['4100', 'Other income', 'income'],
  ['5000', 'Food', 'expense'],
  ['5100', 'Rent', 'expense'],
  ['5200', 'Transport', 'expense'],
  ['5300', 'Other expense', 'expense'],
]

export function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      seed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      memo TEXT NOT NULL,
      reverses_id INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lines (
      id INTEGER PRIMARY KEY,
      entry_id INTEGER NOT NULL,
      account_id INTEGER NOT NULL,
      debit INTEGER NOT NULL,
      credit INTEGER NOT NULL
    );
  `)
  const count = db.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number }
  if (count.n === 0) {
    const insert = db.prepare('INSERT INTO accounts (code, name, type, seed) VALUES (?, ?, ?, 1)')
    for (const row of SEED) insert.run(...row)
  }
}

export function listAccounts(db: DatabaseSync): Account[] {
  return db.prepare('SELECT id, code, name, type, seed FROM accounts ORDER BY code').all() as Account[]
}

export function addAccount(db: DatabaseSync, code: string, name: string, type: AccountType) {
  if (!/^\d{4}$/.test(code)) throw new LedgerError('Account code must be 4 digits')
  if (!name.trim()) throw new LedgerError('Account name is required')
  if (!['asset', 'liability', 'equity', 'income', 'expense'].includes(type)) {
    throw new LedgerError('Unknown account type')
  }
  try {
    db.prepare('INSERT INTO accounts (code, name, type, seed) VALUES (?, ?, ?, 0)').run(code, name.trim(), type)
  } catch {
    throw new LedgerError('That account code is taken')
  }
}

function assertEntry(db: DatabaseSync, input: EntryInput) {
  const memo = input.memo.trim()
  if (!memo) throw new LedgerError('Add a memo')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new LedgerError('Use a date like 2026-12-27')
  if (input.lines.length < 2) throw new LedgerError('An entry needs at least two lines')
  const ids = new Set(listAccounts(db).map((a) => a.id))
  let debit = 0
  let credit = 0
  for (const line of input.lines) {
    if (!ids.has(line.accountId)) throw new LedgerError('Unknown account')
    if (!Number.isInteger(line.debit) || !Number.isInteger(line.credit)) {
      throw new LedgerError('Amounts must be whole paise')
    }
    if (line.debit < 0 || line.credit < 0) throw new LedgerError('Amounts cannot be negative')
    if ((line.debit === 0) === (line.credit === 0)) throw new LedgerError('Each line is debit or credit')
    debit += line.debit
    credit += line.credit
  }
  if (debit !== credit) throw new LedgerError('Debits and credits must match')
}

export function postEntry(db: DatabaseSync, input: EntryInput, reversesId: number | null = null) {
  assertEntry(db, input)
  db.exec('BEGIN')
  try {
    const result = db
      .prepare('INSERT INTO entries (date, memo, reverses_id, created_at) VALUES (?, ?, ?, ?)')
      .run(input.date, input.memo.trim(), reversesId, Date.now())
    const entryId = Number(result.lastInsertRowid)
    const insert = db.prepare('INSERT INTO lines (entry_id, account_id, debit, credit) VALUES (?, ?, ?, ?)')
    for (const line of input.lines) insert.run(entryId, line.accountId, line.debit, line.credit)
    db.exec('COMMIT')
    return entryId
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function reverseEntry(db: DatabaseSync, entryId: number, date: string) {
  const entry = db.prepare('SELECT id, memo FROM entries WHERE id = ?').get(entryId) as
    | { id: number; memo: string }
    | undefined
  if (!entry) throw new LedgerError('No entry with that id')
  const already = db.prepare('SELECT id FROM entries WHERE reverses_id = ?').get(entryId)
  if (already) throw new LedgerError('That entry is already reversed')
  const lines = db
    .prepare('SELECT account_id AS accountId, debit, credit FROM lines WHERE entry_id = ?')
    .all(entryId) as LineInput[]
  return postEntry(
    db,
    {
      date,
      memo: `Reversal of #${entryId}: ${entry.memo}`,
      lines: lines.map((line) => ({
        accountId: line.accountId,
        debit: line.credit,
        credit: line.debit,
      })),
    },
    entryId,
  )
}

export function listEntries(db: DatabaseSync) {
  const entries = db
    .prepare('SELECT id, date, memo, reverses_id AS reversesId FROM entries ORDER BY date DESC, id DESC')
    .all() as Array<{ id: number; date: string; memo: string; reversesId: number | null }>
  const lines = db
    .prepare(
      `SELECT lines.entry_id AS entryId, lines.debit, lines.credit, accounts.code, accounts.name
       FROM lines JOIN accounts ON accounts.id = lines.account_id
       ORDER BY lines.id`,
    )
    .all() as Array<{ entryId: number; debit: number; credit: number; code: string; name: string }>
  return entries.map((entry) => ({
    ...entry,
    lines: lines.filter((line) => line.entryId === entry.id),
  }))
}

export function trialBalance(db: DatabaseSync) {
  const rows = db
    .prepare(
      `SELECT accounts.id, accounts.code, accounts.name, accounts.type,
              COALESCE(SUM(lines.debit), 0) AS debit,
              COALESCE(SUM(lines.credit), 0) AS credit
       FROM accounts
       LEFT JOIN lines ON lines.account_id = accounts.id
       GROUP BY accounts.id
       ORDER BY accounts.code`,
    )
    .all() as Array<Account & { debit: number; credit: number }>

  const accounts = rows.map((row) => {
    const net = row.debit - row.credit
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      type: row.type,
      debit: net > 0 ? net : 0,
      credit: net < 0 ? -net : 0,
    }
  })
  const debit = accounts.reduce((sum, row) => sum + row.debit, 0)
  const credit = accounts.reduce((sum, row) => sum + row.credit, 0)
  return { accounts, debit, credit, balanced: debit === credit }
}

export function profitAndLoss(db: DatabaseSync, month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new LedgerError('Use a month like 2026-12')
  const rows = db
    .prepare(
      `SELECT accounts.code, accounts.name, accounts.type,
              COALESCE(SUM(lines.debit), 0) AS debit,
              COALESCE(SUM(lines.credit), 0) AS credit
       FROM accounts
       LEFT JOIN (
         SELECT lines.account_id, lines.debit, lines.credit
         FROM lines
         JOIN entries ON entries.id = lines.entry_id
         WHERE entries.date LIKE ?
       ) AS lines ON lines.account_id = accounts.id
       WHERE accounts.type IN ('income', 'expense')
       GROUP BY accounts.id
       ORDER BY accounts.code`,
    )
    .all(`${month}%`) as Array<{ code: string; name: string; type: AccountType; debit: number; credit: number }>

  const income = rows
    .filter((row) => row.type === 'income')
    .map((row) => ({ ...row, amount: row.credit - row.debit }))
  const expenses = rows
    .filter((row) => row.type === 'expense')
    .map((row) => ({ ...row, amount: row.debit - row.credit }))
  const incomeTotal = income.reduce((sum, row) => sum + row.amount, 0)
  const expenseTotal = expenses.reduce((sum, row) => sum + row.amount, 0)
  return { month, income, expenses, incomeTotal, expenseTotal, profit: incomeTotal - expenseTotal }
}
