ALTER TABLE "DriverPayPolicy" ADD COLUMN "salaryEffectiveAt" TIMESTAMP(3), ADD COLUMN "salaryAnchor" TIMESTAMP(3);
-- Initialize the salary timeline before reenabling append-only protection.
ALTER TABLE "DriverPayPolicy" DISABLE TRIGGER "DriverPayPolicy_immutable";
UPDATE "DriverPayPolicy" SET "salaryEffectiveAt" = "effectiveAt";
ALTER TABLE "DriverPayPolicy" ENABLE TRIGGER "DriverPayPolicy_immutable";
ALTER TABLE "DriverPayPolicy" ALTER COLUMN "salaryEffectiveAt" SET NOT NULL;
CREATE INDEX "DriverPayPolicy_companyId_driverId_salaryEffectiveAt_idx" ON "DriverPayPolicy"("companyId", "driverId", "salaryEffectiveAt");
