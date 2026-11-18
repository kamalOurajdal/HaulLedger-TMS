BEGIN;

-- Audit the old status before removing it. Ambiguous or conflicting execution
-- stays planned for review; no dates, readings, assignments, or pay are discarded.
CREATE TEMP TABLE trip_status_migration ON COMMIT DROP AS
SELECT t."id", t."companyId", CASE
  WHEN t."startDate" IS NOT NULL AND t."startOdometer" IS NOT NULL
    AND t."truckId" IS NOT NULL AND t."driverId" IS NOT NULL
    AND (t."startedAt" IS NOT NULL OR EXISTS (
      SELECT 1 FROM "TripLoad" l WHERE l."companyId" = t."companyId"
        AND l."tripId" = t."id" AND l."executionStartedAt" IS NOT NULL))
    AND NOT EXISTS (
      SELECT 1 FROM "Trip" other WHERE other."companyId" = t."companyId"
        AND other."id" <> t."id" AND other."status" IN ('IN_PROGRESS', 'DISPATCHED')
        AND (other."truckId" = t."truckId" OR other."driverId" = t."driverId"
          OR (t."trailerId" IS NOT NULL AND other."trailerId" = t."trailerId")))
  THEN 'IN_PROGRESS' ELSE 'PLANNED' END AS next_status
FROM "Trip" t WHERE t."status" = 'DISPATCHED';

INSERT INTO "AuditLog" ("id", "companyId", "entityType", "entityId", "action", "oldValue", "newValue", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "companyId", 'Trip', "id"::text, 'TRIP_STATUS_MIGRATED',
  jsonb_build_object('status', 'DISPATCHED'), jsonb_build_object('status', next_status),
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM trip_status_migration;

UPDATE "Trip" t SET "status" = m.next_status::"TripStatus"
FROM trip_status_migration m WHERE t."id" = m."id";

DROP INDEX "Trip_one_active_truck";
DROP INDEX "Trip_one_active_driver";
DROP INDEX "Trip_one_active_trailer";
ALTER TABLE "Trip" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "TripStatus" RENAME TO "TripStatus_old";
CREATE TYPE "TripStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
ALTER TABLE "Trip" ALTER COLUMN "status" TYPE "TripStatus" USING "status"::text::"TripStatus";
ALTER TABLE "Trip" ALTER COLUMN "status" SET DEFAULT 'PLANNED';
DROP TYPE "TripStatus_old";
ALTER TABLE "Trip" ALTER COLUMN "truckId" DROP NOT NULL;
ALTER TABLE "Trip" ALTER COLUMN "driverId" DROP NOT NULL;

-- The unique indexes are the final guard when two dispatchers start work together.
CREATE UNIQUE INDEX "Trip_one_active_truck" ON "Trip" ("companyId", "truckId") WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip" ("companyId", "driverId") WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX "Trip_one_active_trailer" ON "Trip" ("companyId", "trailerId") WHERE "trailerId" IS NOT NULL AND "status" = 'IN_PROGRESS';

ALTER TABLE "Load" ADD COLUMN "deliveredAt" TIMESTAMP(3);
-- Recover known delivery times; unknown historical dates remain unknown.
UPDATE "Load" l SET "deliveredAt" = known.delivered_at FROM (
  SELECT "companyId", "loadId", MIN("earnedAt") AS delivered_at FROM "DriverEarning"
  WHERE "loadId" IS NOT NULL AND "sourceKey" LIKE 'load:%' GROUP BY "companyId", "loadId"
) known WHERE l."companyId" = known."companyId" AND l."id" = known."loadId"
  AND l."status" IN ('DELIVERED', 'INVOICED', 'PAID');

ALTER TABLE "Expense" ADD COLUMN "loadId" UUID;
CREATE INDEX "Expense_companyId_loadId_idx" ON "Expense" ("companyId", "loadId");
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_loadId_fkey"
  FOREIGN KEY ("companyId", "loadId") REFERENCES "Load" ("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_one_operational_source"
  CHECK ("tripId" IS NULL OR "loadId" IS NULL);

COMMIT;
