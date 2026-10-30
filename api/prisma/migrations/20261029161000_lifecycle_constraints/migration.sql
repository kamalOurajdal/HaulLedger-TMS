-- Keep the original database safeguards aligned with soft deletion and reversal.
-- These partial indexes and deferred triggers are not represented in Prisma's schema.
BEGIN;

DROP INDEX "Trip_one_active_truck";
DROP INDEX "Trip_one_active_driver";
DROP INDEX "Trip_one_active_trailer";
CREATE UNIQUE INDEX "Trip_one_active_truck" ON "Trip" ("companyId", "truckId")
  WHERE "deletedAt" IS NULL AND "status" IN ('PLANNED', 'DISPATCHED', 'IN_PROGRESS');
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip" ("companyId", "driverId")
  WHERE "deletedAt" IS NULL AND "status" IN ('PLANNED', 'DISPATCHED', 'IN_PROGRESS');
CREATE UNIQUE INDEX "Trip_one_active_trailer" ON "Trip" ("companyId", "trailerId")
  WHERE "deletedAt" IS NULL AND "trailerId" IS NOT NULL
    AND "status" IN ('PLANNED', 'DISPATCHED', 'IN_PROGRESS');

CREATE OR REPLACE FUNCTION check_payment_allocation_budget()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  payment_ids uuid[];
  invoice_ids uuid[];
BEGIN
  IF TG_TABLE_NAME = 'Payment' THEN
    payment_ids := ARRAY[NEW.id];
    SELECT ARRAY_AGG(DISTINCT a."invoiceId") INTO invoice_ids
      FROM "PaymentAllocation" a WHERE a."paymentId" = ANY(payment_ids);
  ELSIF TG_OP = 'INSERT' THEN
    payment_ids := ARRAY[NEW."paymentId"];
    invoice_ids := ARRAY[NEW."invoiceId"];
  ELSIF TG_OP = 'DELETE' THEN
    payment_ids := ARRAY[OLD."paymentId"];
    invoice_ids := ARRAY[OLD."invoiceId"];
  ELSE
    payment_ids := ARRAY[OLD."paymentId", NEW."paymentId"];
    invoice_ids := ARRAY[OLD."invoiceId", NEW."invoiceId"];
  END IF;

  -- Original allocations remain an immutable payment snapshot after reversal.
  IF EXISTS (
    SELECT 1 FROM "Payment" p WHERE p.id = ANY(payment_ids) AND
      (SELECT COALESCE(SUM(a.amount), 0) FROM "PaymentAllocation" a
       WHERE a."companyId" = p."companyId" AND a."paymentId" = p.id) > p.amount
  ) THEN
    RAISE EXCEPTION 'Payment allocations exceed payment amount' USING ERRCODE = '23514';
  END IF;

  -- Only effective receipts consume the invoice's remaining balance.
  IF EXISTS (
    SELECT 1 FROM "Invoice" i WHERE i.id = ANY(invoice_ids) AND
      (SELECT COALESCE(SUM(a.amount), 0) FROM "PaymentAllocation" a
       JOIN "Payment" p ON p.id = a."paymentId" AND p."companyId" = a."companyId"
       WHERE a."invoiceId" = i.id AND a."companyId" = i."companyId"
         AND p."deletedAt" IS NULL AND p."reversedAt" IS NULL) > i.total
  ) THEN
    RAISE EXCEPTION 'Payment exceeds invoice balance' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;

COMMIT;
