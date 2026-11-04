CREATE TYPE "MaintenanceIntervalUnit" AS ENUM ('DAYS', 'MONTHS', 'YEARS');
ALTER TABLE "MaintenanceRecord" RENAME COLUMN "intervalDays" TO "intervalValue";
ALTER TABLE "MaintenanceRecord" ADD COLUMN "intervalUnit" "MaintenanceIntervalUnit" NOT NULL DEFAULT 'DAYS';
ALTER TABLE "MaintenanceSchedule" RENAME COLUMN "intervalDays" TO "intervalValue";
ALTER TABLE "MaintenanceSchedule"
  ADD COLUMN "intervalUnit" "MaintenanceIntervalUnit" NOT NULL DEFAULT 'DAYS',
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "deletedByUserId" TEXT;
CREATE INDEX "MaintenanceSchedule_companyId_deletedAt_idx" ON "MaintenanceSchedule" ("companyId", "deletedAt");
