BEGIN;

-- Preserve every populated legacy planning value, including values differing
-- from execution dates, before consolidating the user-facing date fields.
INSERT INTO "AuditLog" ("id", "companyId", "entityType", "entityId", "action", "oldValue", "newValue", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "companyId", 'Trip', "id"::text, 'TRIP_DATES_CONSOLIDATED',
  jsonb_build_object('plannedStartDate', "plannedStartDate", 'startDate', "startDate", 'startedAt', "startedAt", 'endDate', "endDate"),
  jsonb_build_object('startDate', CASE
    WHEN "startedAt" IS NOT NULL OR "startOdometer" IS NOT NULL OR "status" IN ('IN_PROGRESS', 'COMPLETED')
      THEN COALESCE("startedAt", "startDate", "plannedStartDate")
    ELSE COALESCE("plannedStartDate", "startDate") END),
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Trip" WHERE "plannedStartDate" IS NOT NULL;

UPDATE "Trip" SET "startDate" = CASE
  WHEN "startedAt" IS NOT NULL OR "startOdometer" IS NOT NULL OR "status" IN ('IN_PROGRESS', 'COMPLETED')
    THEN COALESCE("startedAt", "startDate", "plannedStartDate")
  ELSE COALESCE("plannedStartDate", "startDate") END
WHERE "plannedStartDate" IS NOT NULL;
ALTER TABLE "Trip" DROP COLUMN "plannedStartDate";
ALTER TABLE "Trip" ADD COLUMN "deadheadMiles" DECIMAL(12,2);
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_deadhead_miles_valid" CHECK (
  "deadheadMiles" IS NULL OR ("deadheadMiles" >= 0 AND
    ("startOdometer" IS NULL OR "endOdometer" IS NULL OR
     "deadheadMiles" <= "endOdometer" - "startOdometer"))
);

-- Planning does not reserve current availability. Concurrent executions do.
DROP INDEX IF EXISTS "Trip_one_active_truck";
DROP INDEX IF EXISTS "Trip_one_active_driver";
DROP INDEX IF EXISTS "Trip_one_active_trailer";
CREATE UNIQUE INDEX "Trip_one_active_truck" ON "Trip" ("companyId", "truckId") WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip" ("companyId", "driverId") WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX "Trip_one_active_trailer" ON "Trip" ("companyId", "trailerId") WHERE "trailerId" IS NOT NULL AND "status" = 'IN_PROGRESS';
COMMIT;
