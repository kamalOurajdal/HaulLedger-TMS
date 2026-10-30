-- Retain category references on disposable deleted expenses and child categories.
ALTER TABLE "ExpenseCategory"
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "deletedByUserId" TEXT;

CREATE INDEX "ExpenseCategory_companyId_deletedAt_idx"
  ON "ExpenseCategory"("companyId", "deletedAt");
