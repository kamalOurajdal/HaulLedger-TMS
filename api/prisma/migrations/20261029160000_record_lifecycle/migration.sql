-- Add lifecycle metadata without deleting business records or changing identifiers.

ALTER TABLE "Trip" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Trip" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Trip" ADD COLUMN "cancelledAt" TIMESTAMP(3);

ALTER TABLE "Trip" ADD COLUMN "cancelledByUserId" TEXT;

ALTER TABLE "Trip" ADD COLUMN "cancellationReason" TEXT;

ALTER TABLE "Trip" ADD COLUMN "startedAt" TIMESTAMP(3);

ALTER TABLE "Truck" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Truck" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Trailer" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Trailer" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Driver" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Driver" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Customer" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Customer" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Vendor" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Vendor" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "DriverSettlement" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "DriverSettlement" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "DriverSettlement" ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "DriverSettlement" ADD COLUMN "voidedByUserId" TEXT;

ALTER TABLE "DriverSettlement" ADD COLUMN "voidReason" TEXT;

ALTER TABLE "DriverSettlement" ADD COLUMN "statusBeforeVoid" TEXT;

ALTER TABLE "PerDiemEntry" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "PerDiemEntry" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Document" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "Document" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "InboxItem" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "InboxItem" ADD COLUMN "deletedByUserId" TEXT;

ALTER TABLE "Invoice" ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "Invoice" ADD COLUMN "voidedByUserId" TEXT;

ALTER TABLE "Invoice" ADD COLUMN "voidReason" TEXT;

ALTER TABLE "Invoice" ADD COLUMN "statusBeforeVoid" TEXT;

ALTER TABLE "Expense" ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "Expense" ADD COLUMN "voidedByUserId" TEXT;

ALTER TABLE "Expense" ADD COLUMN "voidReason" TEXT;

ALTER TABLE "Expense" ADD COLUMN "statusBeforeVoid" TEXT;

ALTER TABLE "FuelTransaction" ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "FuelTransaction" ADD COLUMN "voidedByUserId" TEXT;

ALTER TABLE "FuelTransaction" ADD COLUMN "voidReason" TEXT;

ALTER TABLE "FuelTransaction" ADD COLUMN "statusBeforeVoid" TEXT;

ALTER TABLE "MaintenanceRecord" ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "MaintenanceRecord" ADD COLUMN "voidedByUserId" TEXT;

ALTER TABLE "MaintenanceRecord" ADD COLUMN "voidReason" TEXT;

ALTER TABLE "MaintenanceRecord" ADD COLUMN "statusBeforeVoid" TEXT;

ALTER TABLE "Load" ADD COLUMN "cancelledAt" TIMESTAMP(3);

ALTER TABLE "Load" ADD COLUMN "cancelledByUserId" TEXT;

ALTER TABLE "Load" ADD COLUMN "cancellationReason" TEXT;

ALTER TABLE "TripLoad" ADD COLUMN "executionStartedAt" TIMESTAMP(3);

ALTER TABLE "Payment" ADD COLUMN "reversedAt" TIMESTAMP(3);

ALTER TABLE "Payment" ADD COLUMN "reversedByUserId" TEXT;

ALTER TABLE "Payment" ADD COLUMN "reversalReason" TEXT;

CREATE INDEX "Trip_companyId_deletedAt_idx" ON "Trip"("companyId", "deletedAt");

CREATE INDEX "Truck_companyId_deletedAt_idx" ON "Truck"("companyId", "deletedAt");

CREATE INDEX "Trailer_companyId_deletedAt_idx" ON "Trailer"("companyId", "deletedAt");

CREATE INDEX "Driver_companyId_deletedAt_idx" ON "Driver"("companyId", "deletedAt");

CREATE INDEX "Customer_companyId_deletedAt_idx" ON "Customer"("companyId", "deletedAt");

CREATE INDEX "Vendor_companyId_deletedAt_idx" ON "Vendor"("companyId", "deletedAt");

CREATE INDEX "DriverSettlement_companyId_deletedAt_idx" ON "DriverSettlement"("companyId", "deletedAt");

CREATE INDEX "PerDiemEntry_companyId_deletedAt_idx" ON "PerDiemEntry"("companyId", "deletedAt");

CREATE INDEX "Document_companyId_deletedAt_idx" ON "Document"("companyId", "deletedAt");

CREATE INDEX "InboxItem_companyId_deletedAt_idx" ON "InboxItem"("companyId", "deletedAt");

CREATE INDEX "Load_companyId_deletedAt_idx" ON "Load"("companyId", "deletedAt");

CREATE INDEX "Invoice_companyId_deletedAt_idx" ON "Invoice"("companyId", "deletedAt");

CREATE INDEX "Expense_companyId_deletedAt_idx" ON "Expense"("companyId", "deletedAt");

CREATE INDEX "FuelTransaction_companyId_deletedAt_idx" ON "FuelTransaction"("companyId", "deletedAt");

CREATE INDEX "MaintenanceRecord_companyId_deletedAt_idx" ON "MaintenanceRecord"("companyId", "deletedAt");

CREATE INDEX "Payment_companyId_deletedAt_idx" ON "Payment"("companyId", "deletedAt");

UPDATE "Trip" SET "startedAt" = COALESCE("startDate", "updatedAt")
WHERE "startOdometer" IS NOT NULL OR "endOdometer" IS NOT NULL OR "status" IN ('IN_PROGRESS', 'COMPLETED');

-- Preserve evidence of execution, including legacy assignments removed after starting.
UPDATE "TripLoad" AS link SET "executionStartedAt" = COALESCE(trip."startedAt", link."updatedAt")
FROM "Trip" AS trip WHERE link."companyId" = trip."companyId" AND link."tripId" = trip."id"
AND (link."status" IN ('IN_PROGRESS', 'COMPLETED') OR (link."status" = 'REMOVED'
AND trip."startedAt" IS NOT NULL AND link."updatedAt" >= trip."startedAt"));

-- Previous DELETE payment actions were internal reversals. Keep them visible as reversals.
UPDATE "Payment" SET "reversedAt" = "deletedAt", "reversedByUserId" = "deletedBy",
"reversalReason" = 'Legacy internal payment reversal', "deletedAt" = NULL, "deletedBy" = NULL
WHERE "deletedAt" IS NOT NULL;

UPDATE "Invoice" SET "voidedAt" = "updatedAt", "voidReason" = 'Legacy invoice void', "deletedAt" = NULL
WHERE "status" = 'VOID';

UPDATE "DriverSettlement" SET "voidedAt" = "updatedAt", "voidReason" = 'Legacy settlement void'
WHERE "status" = 'VOID';

ALTER TABLE "InboxItem" ADD COLUMN "archivedAt" TIMESTAMP(3), ADD COLUMN "archivedByUserId" TEXT, ADD COLUMN "processedEntityType" TEXT, ADD COLUMN "processedEntityId" TEXT;
