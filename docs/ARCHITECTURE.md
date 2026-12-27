# Khata: architecture

## Constraint

Zero rupees. One laptop. Data stays on disk.

## Decision: integer paise

**Chose:** store `amount_paise INTEGER`.

**Rejected:** floating rupees. `0.1 + 0.2` is how ledgers rot.

## Decision: immutable journal

**Chose:** insert-only `entries` and `lines`. Corrections are reversing entries that point at `reverses_id`.

**Rejected:** UPDATE/DELETE of posted lines. Auditors and interviewers both ask "what happened to the old number?"

## Decision: SQLite in-process

**Chose:** `node:sqlite`, one file `data/khata.sqlite`.

**Rejected:** Postgres/Neon. Fine later. v1 has one writer.

## Decision: invariants in one module

`server/ledger.ts` is the only place that posts. HTTP handlers parse JSON and call it. Tests hit the module, not the UI.

Checks, in order:

1. Memo present
2. At least two lines
3. Each line has exactly one side
4. Amounts are positive integers
5. Accounts exist
6. Debits equal credits

If any check fails, nothing is written. The insert of entry + lines runs in one SQLite transaction.

## Reports

Balances are computed from lines, never stored. A stored balance is a second source of truth.

## What to talk about in an interview

- Why paise, not floats
- Why reverse, not edit
- Why balances are derived
- What a transaction buys you if the process dies mid-post
