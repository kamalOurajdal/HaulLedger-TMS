-- Resolve excluded historical payments explicitly so removing these fields never
-- makes an old reversed or soft-deleted receipt count towards an invoice again.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Payment" WHERE "reversedAt" IS NOT NULL OR "deletedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'Resolve reversed or soft-deleted payments before removing payment lifecycle columns.';
  END IF;
END $$;

BEGIN;
CREATE OR REPLACE FUNCTION check_invoice_payment_budget() RETURNS trigger AS $$
DECLARE invoice_ids UUID[];
BEGIN
  IF TG_TABLE_NAME = 'Invoice' THEN
    invoice_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'INSERT' THEN
    invoice_ids := ARRAY[NEW."invoiceId"];
  ELSIF TG_OP = 'DELETE' THEN
    invoice_ids := ARRAY[OLD."invoiceId"];
  ELSE
    invoice_ids := ARRAY[OLD."invoiceId", NEW."invoiceId"];
  END IF;

  PERFORM 1 FROM "Invoice" WHERE id = ANY(invoice_ids) ORDER BY id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM "Payment" p
    JOIN "Invoice" i ON i.id = p."invoiceId" AND i."companyId" = p."companyId"
    WHERE i.id = ANY(invoice_ids) AND p."customerId" <> i."customerId"
  ) THEN
    RAISE EXCEPTION 'Payment and invoice must belong to the same customer' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Invoice" i WHERE i.id = ANY(invoice_ids) AND
      (SELECT COALESCE(SUM(p.amount), 0) FROM "Payment" p
       WHERE p."invoiceId" = i.id AND p."companyId" = i."companyId") > i.total
  ) THEN
    RAISE EXCEPTION 'Payment exceeds invoice balance' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP INDEX "Payment_companyId_deletedAt_idx";
ALTER TABLE "Payment"
  DROP COLUMN "reversedAt",
  DROP COLUMN "reversedByUserId",
  DROP COLUMN "reversalReason",
  DROP COLUMN "deletedAt",
  DROP COLUMN "deletedBy";
COMMIT;
