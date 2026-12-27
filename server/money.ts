export function rupeesToPaise(raw: string): number | null {
  const text = raw.trim().replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const [r, p = ''] = text.split('.')
  return Number(r) * 100 + Number(p.padEnd(2, '0'))
}

export function paiseToRupees(paise: number): string {
  const sign = paise < 0 ? '-' : ''
  const abs = Math.abs(paise)
  const r = Math.floor(abs / 100)
  const p = String(abs % 100).padStart(2, '0')
  return `${sign}${r}.${p}`
}
