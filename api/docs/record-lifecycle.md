# Record lifecycle

Lifecycle policies live beside each domain's service. List and detail responses expose
`lifecycle[action] = { allowed, reasons: [{ code, message, href? }] }`. The UI uses
these responses for its shared action menu and confirmation dialog. Every mutation
rechecks eligibility in the existing serializable transaction, with serialization
retries. Authentication, tenant context, and area permissions use the existing guards.

The load/trip rows and [trip execution guide](trip-execution.md) describe the current correction workflows; historical soft-deletion notes below do not override these rules.

## Policy matrix

| Record             | Delete                                                                                                                                            | Retained-history action                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Load | Permanently delete in any status without retained invoices, settlements, or protected earnings; remove assignments and eligible generated earnings. Retain document evidence and audit history. | See [trip execution and corrections](trip-execution.md) for current load/trip rules. |
| Trip | Permanently delete in any status without active costs/per diems, retained invoice/settlement history, or protected earnings. Preserve loads, genuine delivery states, current truck readings, and audit snapshots. | Completed trips remain editable through the shared correction workflow. |
| Truck / trailer    | Soft delete without active dependencies or protected operational, maintenance, or cost history.                                                                            | Deactivate to `OUT_OF_SERVICE`; reactivate to `AVAILABLE`. Active trips block availability changes.         |
| Driver             | Soft delete without active dependencies or protected operational or compensation history.                                                                                  | Deactivate/reactivate; existing pay obligations remain. Active trips block availability changes.            |
| Customer / vendor  | Soft delete without active dependencies or protected commercial or financial history.                                                                                      | Deactivate/reactivate; existing relationships and balances remain.                                          |
| Invoice | Permanently delete in any status, including its line items and payment records; release loads with no other invoice. | No void action or void status. |
| Payment | Permanently delete the payment, recalculate invoice/load payment states, and retain an audit entry. | No reversal action or payment status. |
| Expense            | Soft delete an unsettled erroneous expense and any active linked fuel purchase together; attached receipts remain linked and do not block deletion.                                                                | No void action or status; reserved/settled compensation blocks deletion.                                      |
| Fuel / maintenance | Coordinated soft deletion of erroneous records and costs without reserved/settled compensation; receipts and odometer readings do not block deletion.                                                                                   | No void action or status; soft deletion preserves readings and maintenance schedules.                                           |
| Settlement         | Soft delete unpaid drafts, retaining lines and releasing source reservations.                                                                     | Void approved, unpaid settlements; release eligible compensation and restore approved per diems.            |
| Per diem           | Soft delete unsettled, unreserved entries.                                                                                                        | Existing rejection/review workflow; settled entries require settlement correction.                          |
| Driver adjustment  | Set an unreserved adjustment to `NONE`, retaining the original expense and audit event.                                                           | Paid/reserved sources require settlement correction.                                                        |
| Document           | Soft delete unprotected metadata; never delete stored files or parent records.                                                                    | Archive verified, executed, financial, or extraction-related evidence. Archived evidence remains protected. |
| Inbox item         | Soft delete unlinked, unprocessed items without confirmed extraction history.                                                                     | Dismiss unlinked review items or archive items while retaining processing state and source links.           |
| Expense category   | Soft delete custom categories with no active/protected costs or remaining children.                                                                                                | Deactivate/reactivate custom categories; system categories cannot be deleted or disabled.                   |

Domain-specific relation predicates count active dependencies and protected history,
not every foreign key. Deleted unexecuted trips, deleted disposable costs, deleted
permanently deleted invoices, deleted draft settlements, removed unsettled adjustments, and deleted disposable
documents no longer block parents. Removed planning assignments retain their rows.
Inactive masters, rejected per diems, archived evidence and maintenance schedules
remain existing records; these states are not deletion.

Execution markers, trip odometer readings, issued invoices, posted
payments whose invoices still exist, finalized/voided settlements, and verified/confirmed source
evidence remain protected even on legacy soft-deleted rows. Fuel and maintenance
are checked independently of their expenses. Odometer readings do not block their
soft deletion; the stored readings remain retained but do not make deleted fuel or
maintenance records count as dependencies. Coordinated deletion can finish
cleanup when an unprotected expense is already deleted. Fuel purchases can be deleted
from either Fuel or Expenses; both records are soft-deleted in the same transaction,
with an audit event for each. Settlement locks apply from either module.
Approved unreserved per diems can be safely removed, but any finalized settlement
history protects them even after release. Draft settlement deletion releases eligible
reservations without changing source amounts, status, or deletion metadata.

Filtered relation counts are shared between list/detail eligibility and transactional
mutations. Blocker counts therefore exclude disposable deleted history. Financial
identifiers and foreign keys remain intact; there is no public financial restore or
universal recycle-bin endpoint.

## API conventions

All routes are under `/api/v1`. `DELETE /{resource}/{id}` performs only the safe
domain deletion described above. Lifecycle transitions use
`POST /{resource}/{id}/{cancel|deactivate|activate|archive|dismiss}`
where supported. Driver adjustment removal is
`DELETE /expenses/{id}/driver-adjustment`.

Cancel requests require `{ "reason": "..." }` (trimmed,
nonempty, at most 2,000 characters). Cancelling a started trip also requires
`endDate` (ISO datetime) and `endOdometer` (decimal string). Actual mileage is
end minus start; the truck odometer advances only when the new reading is higher.
Uncompleted assignments close as `REMOVED`; completed deliveries remain attached.

Blocked eligibility returns HTTP 409 with code `LIFECYCLE_BLOCKED` and structured
`reasons`. Invalid workflow states return domain errors; missing/deleted or
tenant-foreign targets return 404. Repeated financial transitions fail without
another adjustment. The dialog keeps errors and refreshes eligibility after failure.
Swagger includes the explicit transition routes and validated request schemas.

`POST /trips/:id/reopen` returns a completed trip to `IN_PROGRESS`. It clears only
the end date and end odometer, preserving the actual start, truck current odometer,
loads, delivery statuses, expenses, and fuel. Active asset assignments and later
overlapping work must be resolved first. Eligible completion-dependent trip/mileage
earnings and automatic per diem suggestions are removed with audit history;
settlement-linked or imported completion pay and protected automatic per diems
block reopening. Delivered-load earnings and independent manual per diems remain.
Completing the trip again preserves recorded deliveries and generates trip pay
through the existing unique earning source. Completed-trip edits and historical
load assignments do not require reopening.

## Queries and financial effects

- Normal business lists/details exclude `deletedAt` records. Retained relations
  still resolve historical parents; soft deletion never clears foreign keys.
- Fleet and partner pages default to active records. Assignment selectors exclude
  inactive records. Inactive customers can still be billed for delivered work and
  have existing invoices paid; inactive drivers can still receive settlements.
- Expenses, fuel, and maintenance expose only `RECORDED`; financial totals exclude deleted costs.
  Every remaining payment counts toward its invoice. Cancelled-trip costs and actual
  mileage remain included.
- Source reservations exclude deleted drafts and void settlements. Approved/paid
  settlements remain effective. Deletion/edit checks still retain finalized and voided
  settlement history. Reimbursement lines do not duplicate expense costs.
- Inbox creation workflows consume `sourceInboxId` in the same transaction as the
  new business record and source-document link. Repeating or concurrently consuming
  a source cannot create duplicate business records. Processed/archived items cannot
  reopen through a generic status update. Archived inbox items use `purpose=archived`.
- Deleted per diem dates remain reserved against automatic regeneration. Existing
  suggestion replacement touches only unreserved generated suggestions with no
  settlement-line history, and records their previous values in the audit log.

## Migration and deployment

`20261029160000_record_lifecycle` adds lifecycle timestamps, actors/reasons,
company/deleted indexes, persistent trip/assignment execution markers, payment
reversal fields, and inbox processing/archive metadata. It backfills execution
evidence and converts legacy payment deletions to visible internal reversals.
Legacy void invoices are resolved before the invoice void-removal migration. Existing `deletedBy` database columns use the
Prisma property `deletedByUserId` through `@map`; no historical identifiers are reset.
No operational or financial cascade was introduced.

`20261029161000_lifecycle_constraints` updates the existing active-trip uniqueness
indexes to exclude soft-deleted trips and the deferred payment-allocation budget
trigger to exclude reversed receipts from invoice balances. Original payment
allocation limits remained enforced until the invoice-owned payments migration below replaced that trigger.

`20261030120000_category_soft_delete` adds deletion metadata and a tenant/deletion
index to custom expense categories. Historical expenses and deleted children keep
their category foreign keys; normal lists, edits and selectors exclude deleted categories.

Apply with `npm run prisma:deploy`, generate the client, and deploy API/UI together.
Clients use explicit cancellation routes and `DELETE /payments/:id` for permanent payment deletion. The payment reversal route is retired.

## Deliberate limits

Paid settlement correction, external bank refunds, and credit-note/accounting export
reversals are not modeled. These operations are blocked or explicitly described as
internal-only; they do not erase paid history or claim to move money externally.
Facilities are load-stop address snapshots, not independent records. Integrations
and file storage have provider interfaces but no configured connections/credentials;
there is no disconnect, upload, or extraction retry workflow to expose. Retained
documents and imported business records are unaffected by integration availability.

Invoice/payment tests cover partial payments, overpayments, payment deletion, tenant scope,
and permanent deletion. Database-backed integration tests require
the existing dedicated `TEST_DATABASE_URL`; never point them at business data.

### Invoice-owned payments migration

`20261102235000_invoice_owned_payments` replaces `PaymentAllocation` with required
`Payment.invoiceId` and removes invoice soft-deletion columns. Every existing
payment must have exactly one allocation for its full amount to an invoice of the
same customer. The migration stops before schema changes if this is not true, or
if soft-deleted invoices still exist; resolve these legacy records explicitly.
No payment amounts or payment IDs are changed by the migration.

`POST /payments` now accepts `invoiceId` instead of `customerId` and `allocations`;
the customer comes from the invoice. `POST /invoices/:id/payments` is unchanged.
Payment reads expose `invoiceId` and `invoice`; invoice reads expose `payments`.
Deleting an invoice removes every associated payment,
and retains an audit entry with the invoice number, total, and deleted record IDs.

The replacement deferred database triggers validate invoice payment totals and
matching customers after payment changes and invoice updates. Every remaining payment contributes to the paid amount after the permanent-deletion migration.

### Permanent payment deletion migration

`20261103001500_permanent_payment_deletion` removes payment reversal and
soft-deletion columns and updates the invoice payment budget trigger. It stops
before schema changes if reversed or soft-deleted payments still exist, so these
records can be resolved explicitly without restoring them to invoice balances.

`DELETE /payments/:id` permanently removes one payment in the actor's company,
recalculates the invoice and load statuses, and records its amount, invoice,
date, method, and reference in the audit log. The UI requires confirmation.
`POST /payments/:id/reverse` is retired. Payment responses no longer include a
status; payment status filters and reversal timestamps are removed.

### Invoice void removal migration

`20261103003000_remove_invoice_void` removes invoice void metadata and the `VOID`
enum value. It stops before schema changes while any void invoice remains, so each
legacy record can be resolved explicitly. Invoices use permanent deletion with
confirmation; deleting one also removes its lines and payments and releases loads
that have no other invoice. `POST /invoices/:id/void` is retired.

### Expense void removal migration

`20261103004500_remove_expense_void` removes `voidedAt`, `voidedByUserId`,
`voidReason`, and `statusBeforeVoid` from expenses, fuel transactions, and
maintenance records. It stops before dropping columns if any voided record remains;
resolve those records explicitly first so excluded costs are not silently reactivated.
The three expense workflows expose only `RECORDED`, and their `POST /:id/void`
routes are retired. Existing coordinated deletion and compensation locks remain in force.
Odometer readings do not block fuel or maintenance deletion; soft deletion preserves them. Receipt retention does not block expense deletion: soft-deleted costs keep their document links and stored files.

### Maintenance reminders

`20261104140000_maintenance_schedule_link` adds a tenant-scoped schedule link and
repeat-interval snapshots to maintenance records. Saving next-due mileage or date
creates a one-time schedule; optional mileage/day intervals calculate missing due
values from the service odometer/date. Mileage recurrence requires an odometer or
an explicit next-due mileage. Both thresholds can be present; either makes it due.

Logging service with `scheduleId` reuses an active schedule for the same equipment.
Recurring reminders advance from the new service; a one-time reminder becomes
inactive unless another due value is supplied. Editing the latest service updates
its linked reminder; clearing both due values deactivates it. Older services can
still be edited without changing scheduling fields, but cannot overwrite the
latest reminder. Schedule changes, service records, expenses, and audit events
are saved in the same transaction. Deleting a service retains its schedule.
Existing unlinked historical records are not matched to schedules by name; saving
one with due values creates its link. Apply the migration before running the new API.
