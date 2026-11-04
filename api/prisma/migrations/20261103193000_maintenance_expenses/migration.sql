BEGIN;
LOCK TABLE "MaintenanceRecord", "Expense" IN SHARE ROW EXCLUSIVE MODE;

-- Never discard an amount that cannot be represented as an expense.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "MaintenanceRecord" WHERE "expenseId" IS NULL AND cost < 0) THEN
    RAISE EXCEPTION 'Resolve negative maintenance costs without expenses before migrating.';
  END IF;
  IF EXISTS (SELECT 1 FROM "MaintenanceRecord" m JOIN "FuelTransaction" f
    ON f."companyId" = m."companyId" AND f."expenseId" = m."expenseId") THEN
    RAISE EXCEPTION 'Resolve expenses shared by fuel and maintenance before migrating.';
  END IF;
END $$;

ALTER TABLE "Expense" ADD COLUMN "maintenanceRecordId" UUID;
UPDATE "Expense" e SET "maintenanceRecordId" = m.id
FROM "MaintenanceRecord" m
WHERE m."expenseId" = e.id AND m."companyId" = e."companyId";

-- Preserve the old financial snapshot, including differences from ledger amounts.
INSERT INTO "AuditLog" (id, "companyId", "entityType", "entityId", action, "oldValue", "newValue", "createdAt", "updatedAt")
SELECT gen_random_uuid(), m."companyId", 'MaintenanceRecord', m.id::text,
  'MAINTENANCE_EXPENSES_MIGRATED',
  jsonb_build_object('cost', m.cost::text, 'expenseId', m."expenseId"),
  jsonb_build_object('financialSource', 'Expense'), NOW(), NOW()
FROM "MaintenanceRecord" m;

-- Companies with unlinked historical costs need a category, even if they lack seeded data.
INSERT INTO "ExpenseCategory" (id, "companyId", name, "systemKey", "isSystem", active, "sortOrder", "createdAt", "updatedAt")
SELECT gen_random_uuid(), m."companyId", 'Maintenance', 'MAINTENANCE', true, true, 0, NOW(), NOW()
FROM "MaintenanceRecord" m WHERE m."expenseId" IS NULL AND m.cost > 0
GROUP BY m."companyId"
ON CONFLICT ("companyId", "systemKey") DO NOTHING;

-- Preserve positive unlinked costs, dates, asset/vendor links, and deletion history.
INSERT INTO "Expense" (id, "companyId", date, amount, description, "paidBy", "categoryId",
  "truckId", "trailerId", "vendorId", "maintenanceRecordId", "deletedAt", "deletedBy", "createdAt", "updatedAt")
SELECT gen_random_uuid(), m."companyId", m."serviceDate", m.cost,
  COALESCE(m.description, m."serviceType"), 'COMPANY', c.id,
  m."truckId", m."trailerId", m."vendorId", m.id, m."deletedAt", m."deletedBy", m."createdAt", m."updatedAt"
FROM "MaintenanceRecord" m JOIN "ExpenseCategory" c
  ON c."companyId" = m."companyId" AND c."systemKey" = 'MAINTENANCE'
WHERE m."expenseId" IS NULL AND m.cost > 0;

-- Zero-cost records deliberately have no expenses.
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_maintenanceRecordId_fkey"
  FOREIGN KEY ("companyId", "maintenanceRecordId") REFERENCES "MaintenanceRecord" ("companyId", id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "Expense_companyId_maintenanceRecordId_deletedAt_idx"
  ON "Expense" ("companyId", "maintenanceRecordId", "deletedAt");
ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT "MaintenanceRecord_companyId_expenseId_fkey";
DROP INDEX "MaintenanceRecord_companyId_expenseId_key";
ALTER TABLE "MaintenanceRecord" DROP COLUMN "expenseId", DROP COLUMN cost;
COMMIT;
