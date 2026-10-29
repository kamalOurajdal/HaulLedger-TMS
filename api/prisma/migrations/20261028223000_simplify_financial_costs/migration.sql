-- Preserve ledger values. Existing trip links take precedence. Transfer former
-- load associations only when one retained assignment matches the expense assets.
-- Before deploying to another database, export the removed association/allocation
-- data as described in docs/financial-simplification.md.
BEGIN;

DROP TRIGGER IF EXISTS "Expense_budget" ON "Expense";
DROP TRIGGER IF EXISTS "ExpenseAllocation_budget" ON "ExpenseAllocation";
DROP FUNCTION IF EXISTS check_expense_allocation_budget();

WITH assignment AS (
  SELECT "companyId", "loadId", min("tripId"::text)::uuid AS "tripId"
  FROM "TripLoad" WHERE status <> 'REMOVED'
  GROUP BY "companyId", "loadId" HAVING count(DISTINCT "tripId") = 1
)
UPDATE "Expense" e SET "tripId" = a."tripId"
FROM assignment a JOIN "Trip" t ON t.id = a."tripId" AND t."companyId" = a."companyId"
WHERE e."companyId" = a."companyId" AND e."loadId" = a."loadId" AND e."tripId" IS NULL
  AND (e."truckId" IS NULL OR e."truckId" = t."truckId")
  AND (e."trailerId" IS NULL OR e."trailerId" = t."trailerId")
  AND (e."driverId" IS NULL OR e."driverId" = t."driverId");

-- Fuel and its ledger entry share the trip association. A fuel-only legacy link
-- is resolved by the same unambiguous-assignment rule.
WITH assignment AS (
  SELECT "companyId", "loadId", min("tripId"::text)::uuid AS "tripId"
  FROM "TripLoad" WHERE status <> 'REMOVED'
  GROUP BY "companyId", "loadId" HAVING count(DISTINCT "tripId") = 1
)
UPDATE "FuelTransaction" f SET "tripId" = a."tripId"
FROM assignment a JOIN "Trip" t ON t.id = a."tripId" AND t."companyId" = a."companyId"
WHERE f."companyId" = a."companyId" AND f."loadId" = a."loadId" AND f."tripId" IS NULL
  AND f."truckId" = t."truckId" AND (f."driverId" IS NULL OR f."driverId" = t."driverId");

UPDATE "Expense" e SET "tripId" = f."tripId" FROM "FuelTransaction" f
WHERE e.id = f."expenseId" AND e."companyId" = f."companyId" AND e."tripId" IS NULL AND f."tripId" IS NOT NULL;
UPDATE "FuelTransaction" f SET "tripId" = e."tripId" FROM "Expense" e
WHERE e.id = f."expenseId" AND e."companyId" = f."companyId" AND f."tripId" IS NULL AND e."tripId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_companyId_loadId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseAllocation" DROP CONSTRAINT "ExpenseAllocation_companyId_expenseId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseAllocation" DROP CONSTRAINT "ExpenseAllocation_companyId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseAllocation" DROP CONSTRAINT "ExpenseAllocation_companyId_loadId_fkey";

-- DropForeignKey
ALTER TABLE "FuelTransaction" DROP CONSTRAINT "FuelTransaction_companyId_loadId_fkey";

-- DropIndex
DROP INDEX "Expense_companyId_loadId_idx";

-- AlterTable
ALTER TABLE "Company" DROP COLUMN "defaultAllocationMethod",
DROP COLUMN "operatingCostPerMile",
DROP COLUMN "targetProfitPerMile";

-- AlterTable
ALTER TABLE "Expense" DROP COLUMN "allocationMethod",
DROP COLUMN "loadId";

-- AlterTable
ALTER TABLE "FuelTransaction" DROP COLUMN "loadId";

-- AlterTable
ALTER TABLE "TripSegmentLoad" DROP COLUMN "allocationPercent";

-- DropTable
DROP TABLE "ExpenseAllocation";

-- DropEnum
DROP TYPE "AllocationMethod";


COMMIT;
