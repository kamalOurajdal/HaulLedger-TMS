-- Company-wide trip date ranges cannot use the driver/truck-prefixed indexes.
CREATE INDEX "Trip_companyId_startDate_idx" ON "Trip"("companyId", "startDate");
-- The existing scheduleId/serviceDate index only serves an individual schedule.
CREATE INDEX "MaintenanceRecord_companyId_serviceDate_idx" ON "MaintenanceRecord"("companyId", "serviceDate");
