# Record lifecycle

Lifecycle policies live beside each domain's service. List and detail responses expose
`lifecycle[action] = { allowed, reasons: [{ code, message, href? }] }`. The UI uses
these responses for its shared action menu and confirmation dialog. Every mutation
rechecks eligibility in the existing serializable transaction, with serialization
retries. Authentication, tenant context, and area permissions use the existing guards.

## Policy matrix

| Record             | Delete                                                                                                                                            | Retained-history action                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Load               | Soft delete with no active assignment, execution, billing, compensation, or protected documents. Removed, never-executed assignments are allowed. | Cancel an undelivered, unassigned load with a reason.                                                       |
| Trip               | Soft delete only before execution, with no remaining loads, odometer history, costs, per diems, or documents.                                     | Cancel planned/dispatched/in-progress trips; preserve costs and completed deliveries.                       |
| Truck / trailer    | Soft delete without active dependencies or protected operational, maintenance, or cost history.                                                                            | Deactivate to `OUT_OF_SERVICE`; reactivate to `AVAILABLE`. Active trips block availability changes.         |
| Driver             | Soft delete without active dependencies or protected operational or compensation history.                                                                                  | Deactivate/reactivate; existing pay obligations remain. Active trips block availability changes.            |
| Customer / vendor  | Soft delete without active dependencies or protected commercial or financial history.                                                                                      | Deactivate/reactivate; existing relationships and balances remain.                                          |
| Invoice            | Soft delete an unpaid draft with no allocation history.                                                                                           | Void issued invoices only after effective payments are reversed. Retain lines and invoice number.           |
| Payment            | Unsupported: payments are posted records, with no draft model.                                                                                    | Reverse the internal payment once; retain allocations and recalculate invoice/load payment states.          |
| Expense            | Soft delete an unsettled erroneous standalone expense without protected documents.                                                                | Void with a reason; reserved/settled compensation blocks both actions.                                      |
| Fuel / maintenance | Coordinated soft deletion of erroneous records and costs without measurements or protected history.                                                                                   | Coordinated void of both records; preserve maintenance schedules.                                           |
| Settlement         | Soft delete unpaid drafts, retaining lines and releasing source reservations.                                                                     | Void approved, unpaid settlements; release eligible compensation and restore approved per diems.            |
| Per diem           | Soft delete unsettled, unreserved entries.                                                                                                        | Existing rejection/review workflow; settled entries require settlement correction.                          |
| Driver adjustment  | Set an unreserved adjustment to `NONE`, retaining the original expense and audit event.                                                           | Paid/reserved sources require settlement correction.                                                        |
| Document           | Soft delete unprotected metadata; never delete stored files or parent records.                                                                    | Archive verified, executed, financial, or extraction-related evidence. Archived evidence remains protected. |
| Inbox item         | Soft delete unlinked, unprocessed items without confirmed extraction history.                                                                     | Dismiss unlinked review items or archive items while retaining processing state and source links.           |
| Expense category   | Soft delete custom categories with no active/protected costs or remaining children.                                                                                                | Deactivate/reactivate custom categories; system categories cannot be deleted or disabled.                   |

Domain-specific relation predicates count active dependencies and protected history,
not every foreign key. Deleted unexecuted trips, deleted disposable costs, deleted
draft invoices/settlements, removed unsettled adjustments, and deleted disposable
documents no longer block parents. Removed planning assignments retain their rows.
Inactive masters, rejected per diems, archived evidence and maintenance schedules
remain existing records; these states are not deletion.

Execution markers, actual odometer readings, issued/voided invoices, all posted
payments and reversals, finalized/voided settlements, and verified/confirmed source
evidence remain protected even on legacy soft-deleted rows. Fuel and maintenance
are checked independently of their expenses. Their measured records require voiding;
coordinated deletion can finish cleanup when an unprotected expense is already deleted.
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
`POST /{resource}/{id}/{cancel|deactivate|activate|void|reverse|archive|dismiss}`
where supported. Driver adjustment removal is
`DELETE /expenses/{id}/driver-adjustment`.

Cancel, void, and reverse requests require `{ "reason": "..." }` (trimmed,
nonempty, at most 2,000 characters). Cancelling a started trip also requires
`endDate` (ISO datetime) and `endOdometer` (decimal string). Actual mileage is
end minus start; the truck odometer advances only when the new reading is higher.
Uncompleted assignments close as `REMOVED`; completed deliveries remain attached.

Blocked eligibility returns HTTP 409 with code `LIFECYCLE_BLOCKED` and structured
`reasons`. Invalid workflow states return domain errors; missing/deleted or
tenant-foreign targets return 404. Repeated financial transitions fail without
another adjustment. The dialog keeps errors and refreshes eligibility after failure.
Swagger includes the explicit transition routes and validated request schemas.

## Queries and financial effects

- Normal business lists/details exclude `deletedAt` records. Retained relations
  still resolve historical parents; soft deletion never clears foreign keys.
- Fleet and partner pages default to active records. Assignment selectors exclude
  inactive records. Inactive customers can still be billed for delivered work and
  have existing invoices paid; inactive drivers can still receive settlements.
- Voided costs and reversed payments remain browsable. Financial totals exclude
  `voidedAt` costs and payments with `deletedAt` or `reversedAt`. A void invoice has
  zero collectible balance. Cancelled-trip costs and actual mileage remain included.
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
Legacy void invoices remain visible. Existing `deletedBy` database columns use the
Prisma property `deletedByUserId` through `@map`; no historical identifiers are reset.
No operational or financial cascade was introduced.

`20261029161000_lifecycle_constraints` updates the existing active-trip uniqueness
indexes to exclude soft-deleted trips and the deferred payment-allocation budget
trigger to exclude reversed receipts from invoice balances. Original payment
allocation limits remain enforced, including when payment state changes.

`20261030120000_category_soft_delete` adds deletion metadata and a tenant/deletion
index to custom expense categories. Historical expenses and deleted children keep
their category foreign keys; normal lists, edits and selectors exclude deleted categories.

Apply with `npm run prisma:deploy`, generate the client, and deploy API/UI together.
Older clients must use explicit cancellation/void/reversal routes; payment DELETE
and generic cancellation/status bypasses are no longer supported.

## Deliberate limits

Paid settlement correction, external bank refunds, and credit-note/accounting export
reversals are not modeled. These operations are blocked or explicitly described as
internal-only; they do not erase paid history or claim to move money externally.
Facilities are load-stop address snapshots, not independent records. Integrations
and file storage have provider interfaces but no configured connections/credentials;
there is no disconnect, upload, or extraction retry workflow to expose. Retained
documents and imported business records are unaffected by integration availability.

No new tests or suites were added. Existing fixtures were updated only for changed
response metadata and required reasons. Database-backed integration tests require
the existing dedicated `TEST_DATABASE_URL`; never point them at business data.
