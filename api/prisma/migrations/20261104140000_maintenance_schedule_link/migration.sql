ALTER TABLE "MaintenanceRecord"
  ADD COLUMN "scheduleId" UUID,
  ADD COLUMN "intervalMiles" INTEGER,
  ADD COLUMN "intervalDays" INTEGER;

ALTER TABLE "MaintenanceRecord"
  ADD CONSTRAINT "MaintenanceRecord_companyId_scheduleId_fkey"
  FOREIGN KEY ("companyId", "scheduleId")
  REFERENCES "MaintenanceSchedule" ("companyId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX "MaintenanceRecord_companyId_scheduleId_serviceDate_idx"
  ON "MaintenanceRecord" ("companyId", "scheduleId", "serviceDate");
