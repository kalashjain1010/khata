import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { openDb } from '../server/db.ts'
import { listAccounts, postEntry, profitAndLoss, reverseEntry, trialBalance } from '../server/ledger.ts'
import { rupeesToPaise } from '../server/money.ts'

async function fresh() {
  const dir = mkdtempSync(join(tmpdir(), 'khata-'))
  return openDb(join(dir, 'khata.sqlite'))
}

describe('ledger', () => {
  it('parses rupees into paise', () => {
    assert.equal(rupeesToPaise('12.5'), 1250)
    assert.equal(rupeesToPaise('12.50'), 1250)
    assert.equal(rupeesToPaise('12.505'), null)
  })

  it('rejects an unbalanced entry and writes nothing', async () => {
    const db = await fresh()
    const accounts = await listAccounts(db)
    const cash = accounts.find((a) => a.code === '1000')!
    const salary = accounts.find((a) => a.code === '4000')!
    await assert.rejects(() =>
      postEntry(db, {
        date: '2026-12-01',
        memo: 'Salary',
        lines: [
          { accountId: cash.id, debit: 10000, credit: 0 },
          { accountId: salary.id, debit: 0, credit: 9000 },
        ],
      }),
    )
    assert.equal((await trialBalance(db)).debit, 0)
  })

  it('posts salary and rent, then reverses rent', async () => {
    const db = await fresh()
    const accounts = await listAccounts(db)
    const bank = accounts.find((a) => a.code === '1010')!
    const salary = accounts.find((a) => a.code === '4000')!
    const rent = accounts.find((a) => a.code === '5100')!
    await postEntry(db, {
      date: '2026-12-01',
      memo: 'December salary',
      lines: [
        { accountId: bank.id, debit: 5000000, credit: 0 },
        { accountId: salary.id, debit: 0, credit: 5000000 },
      ],
    })
    const rentId = await postEntry(db, {
      date: '2026-12-02',
      memo: 'Rent',
      lines: [
        { accountId: rent.id, debit: 1500000, credit: 0 },
        { accountId: bank.id, debit: 0, credit: 1500000 },
      ],
    })
    let tb = await trialBalance(db)
    assert.equal(tb.balanced, true)
    assert.equal(tb.accounts.find((a) => a.code === '1010')?.debit, 3500000)
    const pnl = await profitAndLoss(db, '2026-12')
    assert.equal(pnl.profit, 3500000)
    await reverseEntry(db, rentId, '2026-12-03')
    tb = await trialBalance(db)
    assert.equal(tb.accounts.find((a) => a.code === '1010')?.debit, 5000000)
    assert.equal((await profitAndLoss(db, '2026-12')).profit, 5000000)
  })
})
