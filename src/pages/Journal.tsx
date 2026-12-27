import { useEffect, useState, type FormEvent } from 'react'
import { api, rupees, toPaise } from '../api'

type Account = { id: number; code: string; name: string }
type Entry = {
  id: number
  date: string
  memo: string
  reversesId: number | null
  lines: Array<{ code: string; name: string; debit: number; credit: number }>
}

type LineDraft = { accountId: string; side: 'debit' | 'credit'; amount: string }

const today = () => new Date().toISOString().slice(0, 10)

export default function Journal() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [date, setDate] = useState(today())
  const [memo, setMemo] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([
    { accountId: '', side: 'debit', amount: '' },
    { accountId: '', side: 'credit', amount: '' },
  ])
  const [error, setError] = useState('')

  async function reload() {
    const [nextAccounts, nextEntries] = await Promise.all([
      api<Account[]>('/api/accounts'),
      api<Entry[]>('/api/entries'),
    ])
    setAccounts(nextAccounts)
    setEntries(nextEntries)
    setLines((current) =>
      current.map((line, i) => ({
        ...line,
        accountId: line.accountId || String(nextAccounts[i]?.id || nextAccounts[0]?.id || ''),
      })),
    )
  }

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message))
  }, [])

  async function post(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await api('/api/entries', {
        method: 'POST',
        body: JSON.stringify({
          date,
          memo,
          lines: lines.map((line) => {
            const paise = toPaise(line.amount)
            if (paise == null) throw new Error('Enter amounts like 1500 or 1500.50')
            return {
              accountId: Number(line.accountId),
              debit: line.side === 'debit' ? paise : 0,
              credit: line.side === 'credit' ? paise : 0,
            }
          }),
        }),
      })
      setMemo('')
      setLines([
        { accountId: String(accounts[0]?.id || ''), side: 'debit', amount: '' },
        { accountId: String(accounts[1]?.id || ''), side: 'credit', amount: '' },
      ])
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post')
    }
  }

  return (
    <main>
      <h1>Journal</h1>
      <form className="journal" onSubmit={post}>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Memo
          <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="December salary" />
        </label>
        {lines.map((line, index) => (
          <div className="line" key={index}>
            <select
              value={line.accountId}
              onChange={(e) =>
                setLines((current) => current.map((item, i) => (i === index ? { ...item, accountId: e.target.value } : item)))
              }
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} {account.name}
                </option>
              ))}
            </select>
            <select
              value={line.side}
              onChange={(e) =>
                setLines((current) =>
                  current.map((item, i) => (i === index ? { ...item, side: e.target.value as 'debit' | 'credit' } : item)),
                )
              }
            >
              <option value="debit">Debit</option>
              <option value="credit">Credit</option>
            </select>
            <input
              value={line.amount}
              onChange={(e) =>
                setLines((current) => current.map((item, i) => (i === index ? { ...item, amount: e.target.value } : item)))
              }
              placeholder="0.00"
              inputMode="decimal"
            />
          </div>
        ))}
        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() => setLines((current) => [...current, { accountId: String(accounts[0]?.id || ''), side: 'debit', amount: '' }])}
          >
            Add line
          </button>
          <button className="btn primary" type="submit">
            Post entry
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </form>

      <section className="entries">
        {entries.map((entry) => (
          <article key={entry.id}>
            <header>
              <b>
                #{entry.id} {entry.memo}
              </b>
              <span>{entry.date}</span>
            </header>
            <table>
              <tbody>
                {entry.lines.map((line, i) => (
                  <tr key={i}>
                    <td>
                      {line.code} {line.name}
                    </td>
                    <td>{line.debit ? rupees(line.debit) : ''}</td>
                    <td>{line.credit ? rupees(line.credit) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!entry.reversesId && !entries.some((other) => other.reversesId === entry.id) ? (
              <button
                className="btn"
                onClick={() =>
                  api(`/api/entries/${entry.id}/reverse`, { method: 'POST', body: JSON.stringify({ date: today() }) })
                    .then(reload)
                    .catch((err: Error) => setError(err.message))
                }
              >
                Reverse
              </button>
            ) : null}
          </article>
        ))}
      </section>
    </main>
  )
}
