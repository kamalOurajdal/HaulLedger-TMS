-- Fail explicitly before changing data when a legacy payment cannot be represented
-- by one required invoiceId. Reversed/deleted payments are checked too.
DO $$
BEGIN
  IF EXISTS (
    SELECT p.id FROM "Payment" p
    LEFT JOIN "PaymentAllocation" a ON a."paymentId" = p.id AND a."companyId" = p."companyId"
    GROUP BY p.id
    HAVING count(a.id) <> 1 OR sum(a.amount) <> p.amount
  ) THEN
    RAISE EXCEPTION 'Resolve payments with zero/multiple allocations or an allocation amount different from the payment amount before migrating.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Payment" p
    JOIN "PaymentAllocation" a ON a."paymentId" = p.id AND a."companyId" = p."companyId"
    JOIN "Invoice" i ON i.id = a."invoiceId" AND i."companyId" = a."companyId"
    WHERE p."customerId" <> i."customerId"
  ) THEN
    RAISE EXCEPTION 'Resolve payments whose customer differs from their invoice customer before migrating.';
  END IF;
  IF EXISTS (SELECT 1 FROM "Invoice" WHERE "deletedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'Resolve previously soft-deleted invoices before removing invoice soft-deletion columns.';
  END IF;
END $$;

BEGIN;
-- Replace the allocation-based deferred trigger before updating payment rows.
DROP TRIGGER "Payment_budget" ON "Payment";
ALTER TABLE "Payment" ADD COLUMN "invoiceId" UUID;
UPDATE "Payment" p SET "invoiceId" = a."invoiceId"
FROM "PaymentAllocation" a
WHERE a."paymentId" = p.id AND a."companyId" = p."companyId";
ALTER TABLE "Payment" ALTER COLUMN "invoiceId" SET NOT NULL;
CREATE INDEX "Payment_companyId_invoiceId_idx" ON "Payment"("companyId", "invoiceId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_companyId_invoiceId_fkey"
  FOREIGN KEY ("companyId", "invoiceId") REFERENCES "Invoice"("companyId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
DROP TABLE "PaymentAllocation";
DROP FUNCTION check_payment_allocation_budget();
DROP INDEX "Invoice_companyId_deletedAt_idx";
ALTER TABLE "Invoice" DROP COLUMN "deletedAt", DROP COLUMN "deletedBy";
-- Preserve database-level payment checks after removing the allocation table.
CREATE FUNCTION check_invoice_payment_budget() RETURNS trigger AS $$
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
       WHERE p."invoiceId" = i.id AND p."companyId" = i."companyId"
         AND p."deletedAt" IS NULL AND p."reversedAt" IS NULL) > i.total
  ) THEN
    RAISE EXCEPTION 'Payment exceeds invoice balance' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "Payment_budget"
  AFTER INSERT OR UPDATE OR DELETE ON "Payment" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_invoice_payment_budget();
CREATE CONSTRAINT TRIGGER "Invoice_payment_budget"
  AFTER UPDATE ON "Invoice" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_invoice_payment_budget();
COMMIT;
