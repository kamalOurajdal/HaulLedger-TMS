# Trip, Load, and Expense lifecycle

Apply migrations through `20261118000100_trip_load_expense_lifecycle` before deploying this API. Do not reset the database. The preceding `20261117000100_flexible_trip_creation` migration consolidates Trip dates and adds deadhead miles. The new migration makes truck/driver references nullable, adds Load delivery dates and Expense.loadId, and replaces the Trip status enum. Review both migrations before deployment if the earlier migration has not been applied.

DISPATCHED Trips become IN_PROGRESS only when execution evidence, required start values, and conflict-free resources are present. Otherwise they become PLANNED for review. Each conversion is audited; dates, readings, Loads, earnings, CANCELLED Trips, and financial records are retained. Known Load delivery dates are recovered from generated load earnings; unknown historical dates stay null. No financial records are synthesized by migration.

## Trip forms and execution

Trip statuses are PLANNED, IN_PROGRESS, COMPLETED, and CANCELLED. There is no DISPATCHED Trip or Reopen Trip endpoint/action. LoadStatus.DISPATCHED, LoadStatus.CANCELLED, and assignment statuses remain.

| Status | Required fields |
| --- | --- |
| PLANNED | None of the resource, date, or odometer fields |
| IN_PROGRESS | Truck, driver, start date, start odometer |
| COMPLETED | Truck, driver, start/end dates, start/end odometers |

Trailer, notes, and deadhead miles are optional. Deadhead is manual: null means unknown and zero means confirmed zero. Dates/readings must be chronological, and deadhead cannot exceed end minus start when both readings exist.

`POST /trips` supports PLANNED (default), IN_PROGRESS, and COMPLETED. `PATCH /trips/:id` supports direct status changes, including COMPLETED to IN_PROGRESS or PLANNED. Changing status preserves all omitted fields and never changes linked Load statuses. Cancellation records aborted operations and preserves assignments, financial records, and delivery history. Resolve unfinished freight explicitly with the Load or assignment actions.

Retained completion values are provisional in every status other than COMPLETED. They contribute no final mileage or completion-dependent pay. Current truck readings never decrease automatically; provisional completion values do not constrain later corrections to the truck reading. IN_PROGRESS start readings and independent fuel/maintenance observations still protect real mileage history.

Resource selectors show nondeleted resources and their operational/current-trip status, including busy resources. Plans can share currently busy resources. New assignments require active drivers and in-service equipment. Only IN_PROGRESS execution reserves resources. The backend checks conflicts and historical intervals; serializable transactions and partial unique indexes protect concurrent starts. Unassigned plans remain readable in details, reports, and per-diem summaries.

`POST /trips/:id/start` uses the common status correction workflow without changing Load statuses. `POST /trips/:id/complete` remains an explicit delivery workflow: every current assignment must have a selected DELIVERED or NOT_PICKED_UP outcome. This explicit freight decision differs from a form status edit, which implies no Load outcome. Already recorded deliveries keep their dates and financial statuses.

## Assignments and compensation

Loads may be assigned to existing PLANNED or IN_PROGRESS Trips. Existing COMPLETED/CANCELLED Trips reject additions; save a status correction first. Completed creation may select eligible open or already-delivered, unassigned Loads and requires `confirmDelivered: true`. It records explicit historical delivery, captures historical driver terms, and uses the existing compensation/per-diem calculators atomically. Empty Trips are valid.

Adding/removing Loads never changes Trip status. Removed assignments retain their execution/pay-policy evidence with REMOVED status. Eligible generated earnings are removed with an audit snapshot; invoices, settlement reservations, finalized/paid settlements, and imported/manual pay must be explicitly resolved first. Released freight becomes available according to the existing release rules.

Only affected earnings are recalculated. A status-only change away from COMPLETED removes eligible completion-dependent pay while preserving delivered-load pay. Mileage changes affect mileage pay; rate changes affect percentage load pay. Driver/start-date corrections use historical policies. Unique earning source keys prevent duplicate pay. Salary periods and approved hourly pay remain independent.

Only unapproved automatic per-diem suggestions may be regenerated or removed. Manual, approved, and settled entries remain protected. Noncompleted or unassigned Trips never generate suggestions from retained completion dates.

Forms send `expectedUpdatedAt` to reject stale edits. The correction-preview endpoint runs the real workflow and rolls it back; saving repeats all checks because dependencies may change after preview.

## Load status and delivery

Load forms allow DRAFT, AVAILABLE, DISPATCHED, PICKED_UP, IN_TRANSIT, DELIVERED, and CANCELLED. A delivered Load does not require a Trip. `deliveredAt` is recorded from the provided delivery date or the first manual delivery time and preserved across operational status changes; corrections are audited.

INVOICED and PAID remain controlled by actual financial records. Protected invoices, settlements, and earnings block consequential edits. Standalone deliveries generate no Trip-based driver earnings. Assigned delivery may generate pay only when historical driver terms have been captured; it never changes Trip status. Trip completion and the legacy explicit delivery endpoint also record delivery dates.

## Expenses and deletion

An Expense may reference either a Trip or a Load, or neither. It can never reference both. The backend validates merged update values and company-scoped references; a database CHECK and composite foreign key enforce the invariant. A Load can have multiple Expenses without any Trip. Searchable selectors are available in ordinary expenses, fuel-linked expenses, and maintenance charge forms. Load details display a paginated Expenses tab through the existing accounting-permission endpoint.

Fuel and maintenance retain their existing relationships. Coordinated edits use the existing expense/adjustment guards in one transaction. Load-linked costs remain ledger expenses; there is no ExpenseAllocation or Load profitability calculation and no implicit reassignment to a Trip.

Load deletion is blocked by every linked Expense as well as existing invoice, settlement, and protected earning dependencies. Expenses are never automatically deleted when deleting a Load. Explicitly reassign or resolve those costs first. Trip deletion keeps its existing dependency rules. Both deletion workflows preserve audit evidence, protected financial records, and current truck readings.

## Verification

No new unit tests are introduced. Run API and Angular production builds after generating Prisma. PostgreSQL integration verification requires a dedicated migrated `TEST_DATABASE_URL` ending in `_test`; the application database is not reset or migrated by build commands.
