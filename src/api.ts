export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Request failed')
  return body as T
}

export function rupees(paise: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)
}

export function toPaise(raw: string) {
  const text = raw.trim().replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const [r, p = ''] = text.split('.')
  return Number(r) * 100 + Number(p.padEnd(2, '0'))
}
