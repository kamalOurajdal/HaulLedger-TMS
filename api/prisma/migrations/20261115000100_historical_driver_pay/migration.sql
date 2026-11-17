-- CreateEnum
CREATE TYPE "FlatRateUnit" AS ENUM ('PER_LOAD', 'PER_TRIP');

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "payPolicyId" UUID;

-- AlterTable
ALTER TABLE "TripLoad" ADD COLUMN     "payPolicyId" UUID;

-- AlterTable
ALTER TABLE "Driver" ADD COLUMN     "flatRateUnit" "FlatRateUnit";

-- AlterTable
ALTER TABLE "SettlementLineItem" ADD COLUMN     "earningId" UUID;

-- CreateTable
CREATE TABLE "DriverPayPolicy" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "method" "PayMethod" NOT NULL,
    "rate" DECIMAL(12,4) NOT NULL,
    "flatRateUnit" "FlatRateUnit",
    "salaryPeriod" TEXT,
    "legacy" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverPayPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverEarning" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "tripId" UUID,
    "loadId" UUID,
    "earnedAt" TIMESTAMP(3) NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "inputs" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverEarning_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DriverPayPolicy_companyId_id_key" ON "DriverPayPolicy"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DriverPayPolicy_companyId_driverId_effectiveAt_key" ON "DriverPayPolicy"("companyId", "driverId", "effectiveAt");

-- CreateIndex
CREATE INDEX "DriverEarning_companyId_driverId_earnedAt_idx" ON "DriverEarning"("companyId", "driverId", "earnedAt");

-- CreateIndex
CREATE INDEX "DriverEarning_companyId_tripId_idx" ON "DriverEarning"("companyId", "tripId");

-- CreateIndex
CREATE INDEX "DriverEarning_companyId_loadId_idx" ON "DriverEarning"("companyId", "loadId");

-- CreateIndex
CREATE UNIQUE INDEX "DriverEarning_companyId_id_key" ON "DriverEarning"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DriverEarning_companyId_sourceKey_key" ON "DriverEarning"("companyId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "SettlementLineItem_earningId_key" ON "SettlementLineItem"("earningId");

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_payPolicyId_fkey" FOREIGN KEY ("companyId", "payPolicyId") REFERENCES "DriverPayPolicy"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripLoad" ADD CONSTRAINT "TripLoad_companyId_payPolicyId_fkey" FOREIGN KEY ("companyId", "payPolicyId") REFERENCES "DriverPayPolicy"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverPayPolicy" ADD CONSTRAINT "DriverPayPolicy_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverEarning" ADD CONSTRAINT "DriverEarning_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverEarning" ADD CONSTRAINT "DriverEarning_companyId_policyId_fkey" FOREIGN KEY ("companyId", "policyId") REFERENCES "DriverPayPolicy"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverEarning" ADD CONSTRAINT "DriverEarning_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverEarning" ADD CONSTRAINT "DriverEarning_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_earningId_fkey" FOREIGN KEY ("companyId", "earningId") REFERENCES "DriverEarning"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Existing FLAT_RATE values mean per load. Keep all existing amounts intact.
UPDATE "Driver" SET "flatRateUnit" = 'PER_LOAD' WHERE "defaultPayMethod" = 'FLAT_RATE';
UPDATE "Driver" SET "salaryPeriod" = 'MONTHLY' WHERE "defaultPayMethod" = 'SALARY' AND "salaryPeriod" IS NULL;
INSERT INTO "DriverPayPolicy" ("id", "companyId", "driverId", "effectiveAt", "method", "rate", "flatRateUnit", "salaryPeriod", "legacy")
SELECT gen_random_uuid(), "companyId", "id", '-infinity'::timestamp, "defaultPayMethod", "defaultPayRate", "flatRateUnit",
       CASE WHEN "defaultPayMethod" = 'SALARY' THEN "salaryPeriod" END, true
FROM "Driver";
-- Use a finite baseline accepted by the Prisma DateTime decoder, before recorded work.
UPDATE "DriverPayPolicy" SET "effectiveAt" = '1900-01-01' WHERE "legacy";

UPDATE "Trip" t SET "payPolicyId" = p."id" FROM "DriverPayPolicy" p
WHERE p."companyId" = t."companyId" AND p."driverId" = t."driverId"
AND (t."startedAt" IS NOT NULL OR t."startOdometer" IS NOT NULL OR t."status" IN ('IN_PROGRESS', 'COMPLETED'));
UPDATE "TripLoad" l SET "payPolicyId" = t."payPolicyId"
FROM "Trip" t WHERE t."companyId" = l."companyId" AND t."id" = l."tripId"
AND (l."executionStartedAt" IS NOT NULL OR l."status" IN ('IN_PROGRESS', 'COMPLETED'));

-- Import every existing earnings line verbatim, including draft lines. Never recompute paid pay.
INSERT INTO "DriverEarning" ("id", "companyId", "driverId", "policyId", "sourceKey", "tripId", "loadId", "earnedAt", "periodStart", "periodEnd", "description", "amount", "inputs")
SELECT gen_random_uuid(), s."companyId", s."driverId", p."id", 'legacy-line:' || l."id",
       CASE WHEN l."type" = 'LOAD_PAY' THEN link."tripId" END, l."loadId",
       s."periodEnd", CASE WHEN l."type" = 'OTHER' THEN s."periodStart" END,
       CASE WHEN l."type" = 'OTHER' THEN s."periodEnd" + INTERVAL '1 day' END,
       l."description", l."amount",
       jsonb_build_object('legacy', true, 'amountSource', 'existing_settlement_line', 'settlementLineId', l."id", 'settlementId', s."id", 'termsSource', 'migration_baseline')
FROM "SettlementLineItem" l
JOIN "DriverSettlement" s ON s."companyId" = l."companyId" AND s."id" = l."settlementId"
JOIN "DriverPayPolicy" p ON p."companyId" = s."companyId" AND p."driverId" = s."driverId"
LEFT JOIN LATERAL (
  SELECT tl."tripId" FROM "TripLoad" tl JOIN "Trip" t ON t."companyId" = tl."companyId" AND t."id" = tl."tripId"
  WHERE tl."companyId" = l."companyId" AND tl."loadId" = l."loadId" AND t."driverId" = s."driverId" AND tl."status" <> 'REMOVED'
  ORDER BY tl."createdAt" DESC LIMIT 1
) link ON true
WHERE l."type" IN ('LOAD_PAY', 'OTHER');
UPDATE "SettlementLineItem" l SET "earningId" = e."id" FROM "DriverEarning" e
WHERE e."companyId" = l."companyId" AND e."sourceKey" = 'legacy-line:' || l."id";

-- Freeze unreserved delivered load earnings using the best available pre-migration terms.
INSERT INTO "DriverEarning" ("id", "companyId", "driverId", "policyId", "sourceKey", "tripId", "loadId", "earnedAt", "description", "amount", "inputs")
SELECT DISTINCT ON (l."companyId", l."id") gen_random_uuid(), t."companyId", t."driverId", p."id", 'load:' || l."id", t."id", l."id",
       COALESCE(t."endDate", tl."updatedAt"), 'Load pay · ' || l."loadNumber",
       ROUND(CASE WHEN p."method" = 'PERCENTAGE' THEN l."rate" * p."rate" / 100 ELSE p."rate" END, 2),
       jsonb_build_object('legacy', true, 'termsSource', 'migration_baseline', 'revenue', l."rate", 'startedAt', tl."executionStartedAt")
FROM "TripLoad" tl JOIN "Trip" t ON t."companyId" = tl."companyId" AND t."id" = tl."tripId"
JOIN "Load" l ON l."companyId" = tl."companyId" AND l."id" = tl."loadId"
JOIN "DriverPayPolicy" p ON p."companyId" = tl."companyId" AND p."id" = tl."payPolicyId"
WHERE tl."status" = 'COMPLETED' AND l."status" IN ('DELIVERED', 'INVOICED', 'PAID')
AND (p."method" = 'PERCENTAGE' OR (p."method" = 'FLAT_RATE' AND p."flatRateUnit" = 'PER_LOAD'))
AND NOT EXISTS (SELECT 1 FROM "DriverEarning" e WHERE e."companyId" = l."companyId" AND e."loadId" = l."id")
ORDER BY l."companyId", l."id", tl."createdAt" DESC;

-- A trip mileage earning is never allocated repeatedly across its loads.
-- If legacy settlements already contain trip pay, retain their exact amounts; do not guess a remainder.
INSERT INTO "DriverEarning" ("id", "companyId", "driverId", "policyId", "sourceKey", "tripId", "earnedAt", "description", "amount", "inputs")
SELECT gen_random_uuid(), t."companyId", t."driverId", p."id", 'trip:' || t."id", t."id", t."endDate", 'Trip pay · ' || t."tripNumber",
       ROUND((t."endOdometer" - t."startOdometer") * p."rate", 2),
       jsonb_build_object('legacy', true, 'termsSource', 'migration_baseline', 'miles', t."endOdometer" - t."startOdometer", 'startedAt', t."startedAt", 'completedAt', t."endDate")
FROM "Trip" t JOIN "DriverPayPolicy" p ON p."companyId" = t."companyId" AND p."id" = t."payPolicyId"
WHERE t."status" = 'COMPLETED' AND t."endDate" IS NOT NULL AND p."method" = 'PER_MILE'
AND t."endOdometer" >= t."startOdometer"
AND NOT EXISTS (SELECT 1 FROM "DriverEarning" e WHERE e."companyId" = t."companyId" AND e."tripId" = t."id");

ALTER TABLE "DriverEarning" ADD CONSTRAINT "DriverEarning_nonnegative_amount" CHECK ("amount" >= 0);
ALTER TABLE "DriverPayPolicy" ADD CONSTRAINT "DriverPayPolicy_valid_terms" CHECK (
  "legacy" OR ("rate" >= 0 AND ("method" <> 'PERCENTAGE' OR "rate" <= 100)
    AND ("method" <> 'FLAT_RATE' OR "flatRateUnit" IS NOT NULL)
    AND ("method" <> 'SALARY' OR ("salaryPeriod" IS NOT NULL AND "salaryPeriod" IN ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'))))
);

CREATE FUNCTION protect_driver_pay_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Driver pay policies are immutable; append a new effective policy';
END $$;
CREATE TRIGGER "DriverPayPolicy_immutable" BEFORE UPDATE OR DELETE ON "DriverPayPolicy"
FOR EACH ROW EXECUTE FUNCTION protect_driver_pay_policy();

CREATE FUNCTION protect_driver_earning() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Earned compensation must be retained';
  END IF;
  IF (to_jsonb(NEW) - 'amount') IS DISTINCT FROM (to_jsonb(OLD) - 'amount') THEN
    RAISE EXCEPTION 'Original earning terms and inputs must be retained';
  END IF;
  IF NEW."amount" IS DISTINCT FROM OLD."amount" AND EXISTS (
    SELECT 1 FROM "SettlementLineItem" WHERE "companyId" = OLD."companyId" AND "earningId" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'Reserved or finalized earnings cannot change';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "DriverEarning_protect" BEFORE UPDATE OR DELETE ON "DriverEarning"
FOR EACH ROW EXECUTE FUNCTION protect_driver_earning();
