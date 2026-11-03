-- Resolve legacy rows before retiring their enum values. This migration does not
-- choose whether those records should be permanently deleted or converted.
-- Run the guard outside the transaction so Prisma can report the original error.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "PerDiemEntry" WHERE "status" = 'REJECTED') THEN
    RAISE EXCEPTION 'Resolve existing REJECTED per diems before removing the rejection workflow.';
  END IF;
  IF EXISTS (SELECT 1 FROM "DriverSettlement" WHERE "status" = 'VOID') THEN
    RAISE EXCEPTION 'Resolve existing VOID settlements before removing the void workflow.';
  END IF;
END $$;

BEGIN;

ALTER TABLE "PerDiemEntry"
  DROP CONSTRAINT "PerDiemEntry_companyId_rejectedByUserId_fkey",
  DROP COLUMN "rejectedAt",
  DROP COLUMN "rejectedByUserId",
  DROP COLUMN "rejectionReason";

ALTER TABLE "DriverSettlement"
  DROP COLUMN "voidedAt",
  DROP COLUMN "voidedByUserId",
  DROP COLUMN "voidReason",
  DROP COLUMN "statusBeforeVoid";

ALTER TABLE "PerDiemEntry" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "PerDiemStatus" RENAME TO "PerDiemStatus_old";
CREATE TYPE "PerDiemStatus" AS ENUM ('SUGGESTED', 'APPROVED', 'SETTLED');
ALTER TABLE "PerDiemEntry" ALTER COLUMN "status"
  TYPE "PerDiemStatus" USING ("status"::text::"PerDiemStatus");
ALTER TABLE "PerDiemEntry" ALTER COLUMN "status" SET DEFAULT 'SUGGESTED';
DROP TYPE "PerDiemStatus_old";

ALTER TABLE "DriverSettlement" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "SettlementStatus" RENAME TO "SettlementStatus_old";
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');
ALTER TABLE "DriverSettlement" ALTER COLUMN "status"
  TYPE "SettlementStatus" USING ("status"::text::"SettlementStatus");
ALTER TABLE "DriverSettlement" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
DROP TYPE "SettlementStatus_old";

COMMIT;
