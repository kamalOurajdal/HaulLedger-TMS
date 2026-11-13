-- Soft-deleted expenses still reference their trip, so a permanent trip delete fails.

DELETE FROM "FuelTransaction" AS fuel
USING "Expense" AS expense
WHERE fuel."expenseId" = expense.id
  AND (expense."deletedAt" IS NOT NULL OR fuel."deletedAt" IS NOT NULL);

DELETE FROM "DriverExpenseAdjustment" AS adjustment
WHERE adjustment."expenseId" IN (
    SELECT id FROM "Expense" WHERE "deletedAt" IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "SettlementLineItem" AS line
    WHERE line."expenseAdjustmentId" = adjustment.id
  );

UPDATE "Document"
SET "expenseId" = NULL
WHERE "expenseId" IN (
    SELECT id FROM "Expense" WHERE "deletedAt" IS NOT NULL
  );

DELETE FROM "Expense" AS expense
WHERE expense."deletedAt" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "FuelTransaction" AS fuel WHERE fuel."expenseId" = expense.id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "DriverExpenseAdjustment" AS adjustment
    WHERE adjustment."expenseId" = expense.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM "Document" AS document WHERE document."expenseId" = expense.id
  );

DROP INDEX "Expense_companyId_deletedAt_idx";

DROP INDEX "Expense_companyId_maintenanceRecordId_deletedAt_idx";

CREATE INDEX "Expense_companyId_maintenanceRecordId_idx"
  ON "Expense" ("companyId", "maintenanceRecordId");

ALTER TABLE "Expense" DROP COLUMN "deletedAt",
DROP COLUMN "deletedBy";
