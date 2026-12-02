# Phase 15 — Installment collection integrity and payment history

**Status: Merged through PR #36 on 2026-12-02. Same-head Linux/Windows CI and CodeQL passed on commit `db96816`; merge commit `97b6e91`. Packaged Windows manual acceptance remains open.**

## Confirmed workflow gap

The Installments screen called the payment action with only the contract ID. The frontend service converted an omitted amount to zero and rejected it, even though the backend already supported an omitted amount by calculating the next split from the remaining balance and contract term.

The database stored only aggregate `paid` and `remaining` values. It did not persist an entry for each subsequent payment, so the activity log could not serve as a complete amount-and-balance ledger.

## Implementation

- Add an additive `installment_payments` table with installment, branch, amount, paid-before/after, remaining-after, entry type, actor snapshot, and creation timestamp.
- New non-zero amounts paid when a contract is created are recorded as `opening` entries in the same transaction as the contract.
- Subsequent payments append `payment` entries in the same IMMEDIATE transaction as the aggregate balance update.
- If the payment-ledger insert fails, the aggregate balance update rolls back.
- Provide a paginated `GET /api/installments/:id/payments` endpoint. It requires authentication, branch context, and the Installments resource.
- Show payment entry and paginated history dialogs in the Installments screen. A blank amount invokes the backend split calculation; a custom amount is validated against the remaining balance.

## Legacy data policy

No transaction rows are generated from old aggregate balances. For every contract, the history response reports:
- `currentPaid`: the current aggregate paid balance.
- `recordedPaid`: the sum of payment ledger entries.
- `unrecordedPaid`: the positive difference between the two.
- `historyMismatch`: true only if ledger entries exceed the current paid balance.

Legacy balance is shown in the UI as an earlier unrecorded amount. This avoids inventing payment dates, amounts, operators, or branch events.

## Security and integrity

- Every history query filters by both installment ID and authenticated branch ID.
- Ledger entries capture the authenticated actor's ID and username at write time.
- The application exposes no update/delete operation for payment entries.
- Initial opening records and later payments are committed atomically with their respective aggregate balance writes.
- Old paid balances remain usable; no destructive migration or forced backfill runs.

## Acceptance criteria

- [x] Payment helper tests prove balance update and ledger insert commit or roll back together.
- [x] HTTP tests prove opening entries, subsequent entries, pagination summary, and legacy unrecorded-balance reporting.
- [x] Branch-inaccessible payment history is denied by the authenticated branch context; the cross-branch request regression returns 403.
- [x] Backend suite (268/268), frontend production build, root/backend audits (zero known vulnerabilities), Windows backend/Electron tests, installer/portable build and package verification, and CodeQL passed on the same PR head (PR #36; commit `db96816`).
- [ ] Packaged Windows manual payment collection and history check is recorded with synthetic contracts.

## Non-goals

- No retroactive reconstruction of historical payments.
- No change to existing installment totals or payment balances.
- No refund/reversal workflow or editing/deleting historical payments.
- No production data migration beyond the additive table creation.
