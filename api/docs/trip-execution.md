# Odometer-based trip execution

Apply `20261028234500_simplify_trip_execution` after the existing financial simplification migration. Earlier migrations remain unchanged. The migration removes the trip route tables and enums, consolidates actual execution dates into `startDate` / `endDate`, and clears planned odometer values. LoadStop and TripLoad remain intact.

Historical completed trips without measured odometers retain unknown mileage. No route estimate is converted into an odometer. Correct dates using the existing `PATCH /trips/:id/actual-dates` API, then record verified historical readings using `PATCH /trips/:id/odometers`. For an in-progress legacy trip missing a start reading, this latter endpoint accepts only `startOdometer`; completion still requires both end fields through `/complete`. Corrections are audited and never lower the truck reading. Conflicting completed-trip dates/readings are rejected.

Normal PATCH status updates cannot start or complete a trip. Dedicated start/complete transactions validate lifecycle, assets, dates and odometers, advance truck readings only when higher, update load assignment statuses, and retain per-diem generation. New database completions also require start/end dates and readings. Zero-mile trips are allowed; their per-mile financial metrics are unavailable.

Truck mileage uses the union of completed-trip odometer intervals per truck, avoiding double counting overlapping historical records. MPG uses that measured mileage and linked diesel purchases. Financial totals remain trip revenue minus ledger expenses minus driver cost; fuel is already included in ledger expenses.

Multi-load settlements require confirmed pay amounts for mileage or flat pay, rather than distributing route mileage between loads. Existing settled amounts remain unchanged. Percentage pay and single-load mileage pay remain automatic.
