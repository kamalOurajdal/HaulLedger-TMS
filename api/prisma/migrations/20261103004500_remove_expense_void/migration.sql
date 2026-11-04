-- Resolve voided costs explicitly so dropping the metadata cannot reactivate them.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Expense" WHERE "voidedAt" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "FuelTransaction" WHERE "voidedAt" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "MaintenanceRecord" WHERE "voidedAt" IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Resolve existing voided expenses, fuel transactions, and maintenance records before removing expense void metadata.';
  END IF;
END $$;

BEGIN;

ALTER TABLE "Expense"
  DROP COLUMN "voidedAt",
  DROP COLUMN "voidedByUserId",
  DROP COLUMN "voidReason",
  DROP COLUMN "statusBeforeVoid";

ALTER TABLE "FuelTransaction"
  DROP COLUMN "voidedAt",
  DROP COLUMN "voidedByUserId",
  DROP COLUMN "voidReason",
  DROP COLUMN "statusBeforeVoid";

ALTER TABLE "MaintenanceRecord"
  DROP COLUMN "voidedAt",
  DROP COLUMN "voidedByUserId",
  DROP COLUMN "voidReason",
  DROP COLUMN "statusBeforeVoid";

COMMIT;
