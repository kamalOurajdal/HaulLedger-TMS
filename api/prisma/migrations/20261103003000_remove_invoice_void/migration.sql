-- VOID invoices must be resolved explicitly before removing the enum value.
-- This guard runs outside the transaction so Prisma reports the original error.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Invoice" WHERE status = 'VOID') THEN
    RAISE EXCEPTION 'Resolve existing VOID invoices before removing the invoice VOID status.';
  END IF;
END $$;

BEGIN;

ALTER TABLE "Invoice"
  DROP COLUMN "voidedAt",
  DROP COLUMN "voidedByUserId",
  DROP COLUMN "voidReason",
  DROP COLUMN "statusBeforeVoid";

ALTER TABLE "Invoice" ALTER COLUMN status DROP DEFAULT;
ALTER TYPE "InvoiceStatus" RENAME TO "InvoiceStatus_old";
CREATE TYPE "InvoiceStatus" AS ENUM (
  'DRAFT',
  'SENT',
  'DUE_SOON',
  'OVERDUE',
  'PARTIALLY_PAID',
  'PAID'
);
ALTER TABLE "Invoice"
  ALTER COLUMN status TYPE "InvoiceStatus"
  USING status::text::"InvoiceStatus";
ALTER TABLE "Invoice" ALTER COLUMN status SET DEFAULT 'DRAFT';
DROP TYPE "InvoiceStatus_old";

COMMIT;
