import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openStore } from './db.ts'
import {
  addAccount,
  LedgerError,
  listAccounts,
  listEntries,
  postEntry,
  profitAndLoss,
  reverseEntry,
  trialBalance,
  type AccountType,
  type EntryInput,
} from './ledger.ts'

const PORT = Number(process.env.PORT || 8788)
const DEV = process.env.KHATA_DEV === '1'
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'dist')
const db = await openStore()

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}

function json(res: import('node:http').ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

async function readBody(req: import('node:http').IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

function serveStatic(url: string, res: import('node:http').ServerResponse) {
  if (DEV || !existsSync(DIST)) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Khata API. In dev, open the Vite URL.')
    return
  }
  const safe = normalize(url.split('?')[0]).replace(/^(\.\.[/\\])+/, '')
  let file = join(DIST, safe === '/' ? 'index.html' : safe)
  if (!file.startsWith(DIST)) {
    res.writeHead(403)
    res.end()
    return
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`)
    if (req.method === 'GET' && url.pathname === '/api/accounts') return json(res, 200, await listAccounts(db))
    if (req.method === 'POST' && url.pathname === '/api/accounts') {
      const body = await readBody(req)
      await addAccount(db, String(body.code || ''), String(body.name || ''), body.type as AccountType)
      return json(res, 201, await listAccounts(db))
    }
    if (req.method === 'GET' && url.pathname === '/api/entries') return json(res, 200, await listEntries(db))
    if (req.method === 'POST' && url.pathname === '/api/entries') {
      const body = (await readBody(req)) as unknown as EntryInput
      const id = await postEntry(db, body)
      return json(res, 201, { id })
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/entries/') && url.pathname.endsWith('/reverse')) {
      const id = Number(url.pathname.split('/')[3])
      const body = await readBody(req)
      const date = String(body.date || new Date().toISOString().slice(0, 10))
      return json(res, 201, { id: await reverseEntry(db, id, date) })
    }
    if (req.method === 'GET' && url.pathname === '/api/reports/trial-balance') {
      return json(res, 200, await trialBalance(db))
    }
    if (req.method === 'GET' && url.pathname === '/api/reports/pnl') {
      const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7)
      return json(res, 200, await profitAndLoss(db, month))
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found' })
    serveStatic(req.url || '/', res)
  } catch (err) {
    const message = err instanceof LedgerError ? err.message : 'Bad request'
    json(res, err instanceof LedgerError ? 400 : 500, { error: message })
  }
})

export default server

if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`Khata server on http://localhost:${PORT}`)
  })
}
