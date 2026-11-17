# Driver pay history

Driver defaults describe future compensation. `DriverPayPolicy` is append-only; a profile edit creates a new effective policy and an audit event. `Trip.payPolicyId` and `TripLoad.payPolicyId` identify the terms applicable when their work starts. Planned work has no snapshot. Loads added during a trip snapshot their own start time, not the earlier trip start time.

`DriverEarning` stores the policy, driver, source, earning date, original calculation inputs and rounded Decimal amount. Its unique company/source key prevents duplicate earnings. A unique settlement earning reference prevents concurrent settlement reservations. Profitability sums earnings directly, regardless of settlement status; settlement lines do not add the same cost a second time.

| Pay method | Earning source and timing |
| --- | --- |
| Per mile | One completed trip; actual odometer miles × its start-time rate |
| Percentage | One explicitly delivered load; its eligible revenue × its start-time percentage / 100 |
| Flat rate / Per Load | One explicitly delivered load at its start-time amount |
| Flat rate / Per Trip | One completed trip at its start-time amount, regardless of load count |
| Hourly | Approved daily hours × the policy effective on the supplied work date |
| Salary | One full completed salary period using the policy applicable to that period |

Trip completion does not mark loads delivered. A delivery can be confirmed after trip completion. Driver reassignment after work starts is blocked. Retained earnings also prevent deleting their trip, load, or driver. Operational date and odometer corrections leave earnings and pay snapshots intact.

## Hourly and salary periods

The settlement Earnings step records approved hours or completed salary periods through `POST /settlements/earnings`. It accepts `driverId`, `workDate`, and (for hourly pay) `approvedHours`. Hourly entries cover a UTC work date and are unique per driver/date; the UI supplies that date at midnight UTC. A profile change during that day applies to subsequent work dates. Salary and hourly pay are company/driver costs, not duplicated on every trip.

Initial salary cycles use UTC calendar periods: Monday weeks, alternating weeks anchored on January 5, 1970, calendar months, or calendar years. A new salary arrangement starts at the next full period. `salaryEffectiveAt` preserves the current salary period across profile edits. A frequency change starts the new cycle at the old period's end, with `salaryAnchor` retaining that cycle's start day. Month-end boundaries clamp to the month's last day without drifting in later months. Rate-only changes keep the existing anchor. Overlapping salary earnings are rejected. A period must finish before its earning is recorded; selecting any date inside the same period resolves to the same earning.

The current active salary period remains owed even when a profile changes away from salary. Other compensation follows the start time/work date for newly eligible work. No proration is inferred.

## Corrections and settlements

Draft previews return unreserved historical earnings. The API accepts `earningId`; older load-linked requests resolve to their existing load earning where possible. Submitted earning amounts must equal the ledger amount.

The Earnings step offers **Correct earning**, backed by `PATCH /settlements/earnings/:id` with `amount` and a required `reason`. Corrections preserve original terms/inputs and audit the original amount, corrected amount and reason. Earnings reserved in any settlement cannot be corrected. Release a draft first; finalized or paid compensation requires an explicit separate settlement adjustment. Driver edits never modify any settlement.

## Migration limits

The migrations are additive. Existing `FLAT_RATE` drivers become `PER_LOAD`. Existing settlement earning lines, including drafts, are imported verbatim and linked to their earnings without changing amounts or totals. Previously missing salary periods retain the old display default of Monthly.

Earlier versions did not keep effective pay policies or snapshots. The migration cannot reconstruct an unrecorded historical rate. It marks its baseline policies and derived inputs as legacy, freezing the available pre-migration configuration for started work. Existing settlement amounts take precedence. An already partly settled mileage trip retains its recorded amounts rather than guessing an unpaid remainder; missing mileage or partial legacy compensation is flagged for confirmation in profitability. Review legacy exceptions against original payroll records before making audited corrections. No previously saved compensation is discarded.

## Verification

Prisma generation and both migrations were run against the configured local development database. Backend and frontend builds and backend lint were run. A temporary database smoke script (all fixture writes rolled back) checks rate changes during work, planned work, per-load/per-trip pay, delivered revenue, draft/finalized settlement stability, duplicate prevention, explicit corrections, work-date hourly pay, salary frequency changes, tenant isolation and aggregate cost reconciliation. No unit tests were added.

Verification results: backend build, frontend build, Prisma validation and backend lint pass. The rollback-only database smoke run passed 33 assertions. The existing unit suite has 276 passing tests and four failures reproduced on the original code: driver-name column filters, load statistics filters, zero-percent per diem calculation, and the settlement-deletion mock. The frontend style check reports two existing invalid utilities in `core/layout/workspace-search.html`; the build also reports the existing initial-bundle budget warning. No new lint warnings remain.
