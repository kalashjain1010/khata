# Khata: product spec

A personal double-entry ledger. Every rupee has two sides. The books always balance.

This is not another expense list. Expense Tracker already records spends. Khata records accounting: assets, liabilities, income, expenses, and equity, with a trial balance that must equal zero.

## Who it is for

One person keeping honest books for themselves or a tiny side business. Local first. No bank login. No paid API.

## Surfaces

| Route | Job |
|---|---|
| `/` | Trial balance, cash position, this month's profit |
| `/journal` | Post a balanced entry, list posted entries, reverse one |
| `/accounts` | Chart of accounts and balances |
| `/reports` | Trial balance and profit and loss |

## Rules

- Money is stored as integer paise. The UI shows rupees with two decimals.
- An entry has a date, a memo, and two or more lines.
- Each line is debit or credit, never both, never zero.
- Sum of debits equals sum of credits. Unbalanced entries are rejected.
- Posted entries are immutable. A mistake is fixed with a reversing entry, not an edit.
- Account types: asset, liability, equity, income, expense.
- Normal balance: assets and expenses are debit. Liabilities, equity, and income are credit.
- Trial balance lists every account's debit or credit balance. Totals must match.
- Profit and loss = income minus expenses for the chosen month.

## Seed chart

| Code | Name | Type |
|---|---|---|
| 1000 | Cash | asset |
| 1010 | Bank | asset |
| 2000 | Credit card | liability |
| 3000 | Opening equity | equity |
| 4000 | Salary | income |
| 4100 | Other income | income |
| 5000 | Food | expense |
| 5100 | Rent | expense |
| 5200 | Transport | expense |
| 5300 | Other expense | expense |

The user can add accounts. Seed accounts cannot be deleted.

## Copy

| Place | Copy |
|---|---|
| Title | Khata |
| Line | Every rupee has two sides. |
| Post | Post entry |
| Reverse | Reverse |
| Unbalanced | Debits and credits must match |
| Empty memo | Add a memo |

## Edge cases

- One-line entry: rejected.
- Debit and credit on the same line: rejected.
- Negative amount: rejected.
- Reverse of a reverse: allowed. It re-applies the original.
- Future date: allowed. The books are the user's.
- Empty journal: reports show zeros, not an error.

## Out of scope for v1

Bank sync, GST invoices, multi-user, multi-currency, and cloud backup.

## Success

A salary credit, a rent debit, and a food spend can be posted. Trial balance totals match. A reverse restores the previous balances. A refresh keeps the data.
