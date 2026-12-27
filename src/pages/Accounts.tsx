import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'

type Account = { id: number; code: string; name: string; type: string; seed: number }

export default function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState('expense')
  const [error, setError] = useState('')

  async function reload() {
    setAccounts(await api<Account[]>('/api/accounts'))
  }

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message))
  }, [])

  async function add(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      setAccounts(
        await api<Account[]>('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({ code, name, type }),
        }),
      )
      setCode('')
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add')
    }
  }

  return (
    <main>
      <h1>Accounts</h1>
      <form className="row" onSubmit={add}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="5400" maxLength={4} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Internet" />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="asset">Asset</option>
          <option value="liability">Liability</option>
          <option value="equity">Equity</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
        <button className="btn primary" type="submit">
          Add account
        </button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      <table>
        <thead>
          <tr>
            <th>Code</th>
            <th>Name</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <tr key={account.id}>
              <td>{account.code}</td>
              <td>{account.name}</td>
              <td>{account.type}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}
