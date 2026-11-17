# Trip execution and corrections

Apply `20261115000300_trip_lifecycle_corrections` after the historical driver-pay migrations before running this API. It adds `Trip.plannedStartDate`, backfilled from the existing start date, and changes the earning protection trigger to allow removal of generated, unreserved earnings only with a matching audit snapshot written in the transaction. Existing historical planned dates cannot be reconstructed if execution previously overwrote them. No settled earning or pay-policy protections are removed.

`startDate` in create/update requests is the planned departure. Start Trip records `startedAt` and the actual `startDate` without overwriting `plannedStartDate`. Execution uses the actual start/end dates and measured odometers. Financial summaries are calculated from current assignments, earnings, expenses, and per diems on read; there is no persisted summary to synchronize.

## Completion

`POST /trips/:id/complete` requires `endDate`, `endOdometer`, and `loadOutcomes: [{ loadId, outcome }]`. Every current assignment must appear exactly once, including already delivered assignments. An empty array is valid for a trip without loads. Outcomes use `TripLoadOutcome.DELIVERED` or `TripLoadOutcome.NOT_PICKED_UP`.

Delivered loads retain a completed assignment and generate eligible pay. Existing invoiced/paid load states are retained. Not-picked-up loads lose their assignment, become available, and have eligible generated load earnings removed. Retained invoices, settlements, and protected earnings block reversal. All outcomes, trip completion, mileage, earnings, suggestions, and audit writes commit together. Completion never assumes all loads were delivered. The UI starts with no outcomes selected and provides bulk selection actions.

## Corrections

Completed and cancelled trips use the existing Trip form. `PATCH /trips/:id` accepts driver, truck, trailer, planned start, `actualStartDate`, `actualEndDate`, odometers, and notes; `removeTrailer` explicitly clears a trailer. Consequential changes to completed trips require `correctionReason`. `expectedUpdatedAt` rejects stale submissions; assignment and delivery changes also advance that revision. The actual-dates and odometers endpoints delegate to the same correction service and accept the reason/revision fields.

`POST /trips/:id/correction-preview` accepts the same update body. It runs the same transaction and calculators, returns affected earnings and consequences, and rolls back all simulated changes. Saving revalidates dependencies. No preview is treated as authorization to bypass later settlement reservations.

Driver changes replace eligible generated earnings using the replacement driver's historical work-date policies. Actual-start corrections reselect historical terms; load starts independently recorded after departure retain their own work dates. Mileage changes recalculate only mileage pay. End-date changes update trip earning dates. Per-load percentage/flat pay and per-trip mileage/flat pay use the existing calculators and unique source keys. Previous earning amounts, inputs, driver, policy, and source remain in audit snapshots. Hourly pay requires approved hours; salary is earned by its independent calendar period. Neither is invented, reassigned, or duplicated by changing a trip.

Draft settlement reservations, finalized/paid settlements, imported compensation, and manual compensation require explicit accounting correction first. Driver/date changes also reject affected manual, approved, or settled per diems; only automatic suggestions are regenerated. Planned-date, notes, truck, or trailer changes do not reprice earnings. Existing expenses, fuel, and maintenance retain their original asset assignments and should be reviewed separately when equipment changes.

Trip dates/readings are checked against other execution history. Independent fuel/maintenance dates are date-only, so only observations on earlier/later days establish ordering. Same-day relative ordering cannot be inferred. Current truck readings never decrease automatically. After correcting/deleting mistaken trip readings, the Truck form can correct the live reading down to the maximum remaining trip/fuel/maintenance observation; that change is audited.

## Deletion

Loads can be permanently deleted in any status when retained invoices, settlements, and protected earnings permit it. Assignments and eligible generated load earnings are removed; unrelated trip costs and other loads remain. Documents shared with another parent are detached; exclusively owned evidence is archived when protected or soft-deleted otherwise. Storage and document audit history remain.

Trips can be permanently deleted in any status without active expenses, fuel, per diems, retained invoice/settlement history, or protected earnings. Eligible generated trip and attributable load earnings are removed. Unprotected soft-deleted fuel links are detached; protected financial adjustments still block deletion. Loads remain, delivered/invoiced/paid statuses remain, and operational assignments without another retained trip are released to AVAILABLE. Deletion does not infer that a completed delivery was a mistake. Explicitly use NOT_PICKED_UP during completion for a planned load that never moved; deletion itself preserves recorded delivery evidence in audit.

Deleting a measured trip checks the remaining truck observations and preserves its current reading. It never subtracts trip miles. Inconsistent live readings return a link to the truck correction workflow. Audit snapshots retain deleted trip readings and assignment consequences. Zero-mile trips remain valid; mileage ratios are unavailable when miles are zero.

Validation: API type check, API/Angular production builds, and selected existing domain/read-model/compensation tests. No new unit tests were added. Full PostgreSQL integration verification requires a migrated dedicated `TEST_DATABASE_URL` ending in `_test`.
