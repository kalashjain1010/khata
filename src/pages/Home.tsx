import { useEffect, useState } from 'react'
import { api, rupees } from '../api'

type Trial = {
  balanced: boolean
  debit: number
  accounts: Array<{ code: string; name: string; debit: number; credit: number }>
}

type Pnl = { profit: number; incomeTotal: number; expenseTotal: number }

export default function Home() {
  const [trial, setTrial] = useState<Trial | null>(null)
  const [pnl, setPnl] = useState<Pnl | null>(null)
  const month = new Date().toISOString().slice(0, 7)

  useEffect(() => {
    Promise.all([
      api<Trial>('/api/reports/trial-balance'),
      api<Pnl>(`/api/reports/pnl?month=${month}`),
    ]).then(([nextTrial, nextPnl]) => {
      setTrial(nextTrial)
      setPnl(nextPnl)
    })
  }, [month])

  const cash = trial?.accounts.find((a) => a.code === '1000')
  const bank = trial?.accounts.find((a) => a.code === '1010')
  const cashPaise = (cash?.debit || 0) - (cash?.credit || 0) + (bank?.debit || 0) - (bank?.credit || 0)

  return (
    <main>
      <p className="eyebrow">Personal books</p>
      <h1>Every rupee has two sides.</h1>
      <section className="cards">
        <article>
          <span>Cash and bank</span>
          <b>{rupees(cashPaise)}</b>
        </article>
        <article>
          <span>This month</span>
          <b>{rupees(pnl?.profit || 0)}</b>
        </article>
        <article>
          <span>Trial balance</span>
          <b>{trial?.balanced ? 'Balanced' : 'Out of balance'}</b>
        </article>
      </section>
    </main>
  )
}
