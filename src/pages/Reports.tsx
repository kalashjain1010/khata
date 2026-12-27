import { useEffect, useState } from 'react'
import { api, rupees } from '../api'

type Trial = {
  debit: number
  credit: number
  balanced: boolean
  accounts: Array<{ code: string; name: string; debit: number; credit: number }>
}

type Pnl = {
  month: string
  income: Array<{ name: string; amount: number }>
  expenses: Array<{ name: string; amount: number }>
  profit: number
}

export default function Reports() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [trial, setTrial] = useState<Trial | null>(null)
  const [pnl, setPnl] = useState<Pnl | null>(null)

  useEffect(() => {
    Promise.all([
      api<Trial>('/api/reports/trial-balance'),
      api<Pnl>(`/api/reports/pnl?month=${month}`),
    ]).then(([nextTrial, nextPnl]) => {
      setTrial(nextTrial)
      setPnl(nextPnl)
    })
  }, [month])

  return (
    <main>
      <h1>Reports</h1>
      <label>
        Month
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>
      <h2>Trial balance</h2>
      <table>
        <thead>
          <tr>
            <th>Account</th>
            <th>Debit</th>
            <th>Credit</th>
          </tr>
        </thead>
        <tbody>
          {trial?.accounts
            .filter((row) => row.debit || row.credit)
            .map((row) => (
              <tr key={row.code}>
                <td>
                  {row.code} {row.name}
                </td>
                <td>{row.debit ? rupees(row.debit) : ''}</td>
                <td>{row.credit ? rupees(row.credit) : ''}</td>
              </tr>
            ))}
          <tr>
            <td>Total</td>
            <td>{rupees(trial?.debit || 0)}</td>
            <td>{rupees(trial?.credit || 0)}</td>
          </tr>
        </tbody>
      </table>
      <h2>Profit and loss</h2>
      <table>
        <tbody>
          {pnl?.income
            .filter((row) => row.amount)
            .map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{rupees(row.amount)}</td>
              </tr>
            ))}
          {pnl?.expenses
            .filter((row) => row.amount)
            .map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{rupees(-row.amount)}</td>
              </tr>
            ))}
          <tr>
            <td>Profit</td>
            <td>{rupees(pnl?.profit || 0)}</td>
          </tr>
        </tbody>
      </table>
    </main>
  )
}
