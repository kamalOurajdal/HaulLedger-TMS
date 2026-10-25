-- CreateEnum
CREATE TYPE "PerDiemDayType" AS ENUM ('DEPARTURE', 'FULL', 'RETURN', 'MANUAL');

-- CreateEnum
CREATE TYPE "PerDiemPolicyMode" AS ENUM ('COMPANY_DEFAULT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "PerDiemPolicySource" AS ENUM ('COMPANY_DEFAULT', 'DRIVER_OVERRIDE', 'MANUAL');

-- Preserve the meaning of all historical pending records.
ALTER TYPE "PerDiemStatus" RENAME VALUE 'PENDING' TO 'SUGGESTED';
ALTER TYPE "PerDiemStatus" ADD VALUE 'REJECTED';

-- DropIndex
DROP INDEX "PerDiemEntry_companyId_driverId_date_key";

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "actualEndDate" TIMESTAMP(3),
ADD COLUMN     "actualStartDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PerDiemEntry" RENAME COLUMN "dailyRate" TO "baseRate";
ALTER TABLE "PerDiemEntry"
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedByUserId" UUID,
ADD COLUMN     "dayType" "PerDiemDayType" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "percentage" DECIMAL(5,2) NOT NULL DEFAULT 100,
ADD COLUMN     "policySource" "PerDiemPolicySource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedByUserId" UUID,
ADD COLUMN     "rejectionReason" TEXT,
ALTER COLUMN "status" SET DEFAULT 'SUGGESTED';

-- CreateTable
CREATE TABLE "CompanyPerDiemPolicy" (
    "companyId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultDailyRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "departureDayPercent" DECIMAL(5,2) NOT NULL DEFAULT 75,
    "fullDayPercent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "returnDayPercent" DECIMAL(5,2) NOT NULL DEFAULT 75,
    "requireOvernightTravel" BOOLEAN NOT NULL DEFAULT true,
    "autoSuggestOnTripCompletion" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyPerDiemPolicy_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "DriverPerDiemConfig" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "policyMode" "PerDiemPolicyMode" NOT NULL DEFAULT 'COMPANY_DEFAULT',
    "customDailyRate" DECIMAL(12,2),
    "customDepartureDayPercent" DECIMAL(5,2),
    "customFullDayPercent" DECIMAL(5,2),
    "customReturnDayPercent" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverPerDiemConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DriverPerDiemConfig_driverId_key" ON "DriverPerDiemConfig"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "DriverPerDiemConfig_companyId_driverId_key" ON "DriverPerDiemConfig"("companyId", "driverId");

-- CreateIndex
CREATE INDEX "PerDiemEntry_companyId_status_date_idx" ON "PerDiemEntry"("companyId", "status", "date");

-- CreateIndex
CREATE INDEX "PerDiemEntry_companyId_driverId_date_idx" ON "PerDiemEntry"("companyId", "driverId", "date");

-- CreateIndex
CREATE INDEX "PerDiemEntry_companyId_tripId_idx" ON "PerDiemEntry"("companyId", "tripId");

-- CreateIndex
CREATE INDEX "PerDiemEntry_companyId_settlementId_idx" ON "PerDiemEntry"("companyId", "settlementId");

-- CreateIndex
CREATE UNIQUE INDEX "PerDiemEntry_companyId_driverId_tripId_date_key" ON "PerDiemEntry"("companyId", "driverId", "tripId", "date");

-- AddForeignKey
ALTER TABLE "CompanyPerDiemPolicy" ADD CONSTRAINT "CompanyPerDiemPolicy_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverPerDiemConfig" ADD CONSTRAINT "DriverPerDiemConfig_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverPerDiemConfig" ADD CONSTRAINT "DriverPerDiemConfig_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_approvedByUserId_fkey" FOREIGN KEY ("companyId", "approvedByUserId") REFERENCES "User"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_rejectedByUserId_fkey" FOREIGN KEY ("companyId", "rejectedByUserId") REFERENCES "User"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- New policies start disabled until the company explicitly enables the workflow.
-- Retain the configured rate without treating an old default as automatic consent.
INSERT INTO "CompanyPerDiemPolicy" ("companyId", "defaultDailyRate", "updatedAt")
SELECT "id", "defaultPerDiemRate", CURRENT_TIMESTAMP FROM "Company";
INSERT INTO "DriverPerDiemConfig" ("id", "companyId", "driverId", "enabled", "policyMode", "customDailyRate", "customDepartureDayPercent", "customFullDayPercent", "customReturnDayPercent", "updatedAt")
SELECT gen_random_uuid(), d."companyId", d."id", d."perDiemEnabled",
 CASE WHEN d."defaultPerDiemRate" <> c."defaultPerDiemRate" AND d."defaultPerDiemRate" > 0 THEN 'CUSTOM'::"PerDiemPolicyMode" ELSE 'COMPANY_DEFAULT'::"PerDiemPolicyMode" END,
 CASE WHEN d."defaultPerDiemRate" <> c."defaultPerDiemRate" AND d."defaultPerDiemRate" > 0 THEN d."defaultPerDiemRate" END,
 CASE WHEN d."defaultPerDiemRate" <> c."defaultPerDiemRate" AND d."defaultPerDiemRate" > 0 THEN 75 END,
 CASE WHEN d."defaultPerDiemRate" <> c."defaultPerDiemRate" AND d."defaultPerDiemRate" > 0 THEN 100 END,
 CASE WHEN d."defaultPerDiemRate" <> c."defaultPerDiemRate" AND d."defaultPerDiemRate" > 0 THEN 75 END,
 CURRENT_TIMESTAMP FROM "Driver" d JOIN "Company" c ON c."id" = d."companyId";
UPDATE "Driver" SET "notes" = concat_ws(E'\n', "notes", 'Previous per diem notes: ' || "perDiemNotes") WHERE nullif("perDiemNotes", '') IS NOT NULL;
-- Previous API accepted amount independently of dailyRate. Preserve the paid amount,
-- record the original rate, and normalize the snapshot to a manual 100% allowance.
UPDATE "PerDiemEntry" SET "notes" = 'Migrated manual allowance; original daily rate: ' || "baseRate"::text, "baseRate" = "amount" WHERE "baseRate" <> "amount";
CREATE UNIQUE INDEX "PerDiemEntry_manual_identity_key" ON "PerDiemEntry" ("companyId", "driverId", "date") WHERE "tripId" IS NULL;
ALTER TABLE "CompanyPerDiemPolicy" ADD CONSTRAINT "CompanyPerDiemPolicy_valid" CHECK ((NOT "enabled" OR "defaultDailyRate" > 0) AND "defaultDailyRate" >= 0 AND "departureDayPercent" BETWEEN 0 AND 100 AND "fullDayPercent" BETWEEN 0 AND 100 AND "returnDayPercent" BETWEEN 0 AND 100);
ALTER TABLE "DriverPerDiemConfig" ADD CONSTRAINT "DriverPerDiemConfig_valid" CHECK (
 ("policyMode" = 'COMPANY_DEFAULT' AND "customDailyRate" IS NULL AND "customDepartureDayPercent" IS NULL AND "customFullDayPercent" IS NULL AND "customReturnDayPercent" IS NULL)
 OR ("policyMode" = 'CUSTOM' AND "customDailyRate" IS NOT NULL AND "customDailyRate" > 0 AND "customDepartureDayPercent" IS NOT NULL AND "customDepartureDayPercent" BETWEEN 0 AND 100 AND "customFullDayPercent" IS NOT NULL AND "customFullDayPercent" BETWEEN 0 AND 100 AND "customReturnDayPercent" IS NOT NULL AND "customReturnDayPercent" BETWEEN 0 AND 100));
-- AlterTable
ALTER TABLE "Driver" DROP COLUMN "defaultPerDiemRate",
DROP COLUMN "perDiemEnabled",
DROP COLUMN "perDiemNotes";

-- AlterTable
ALTER TABLE "Company" DROP COLUMN "defaultPerDiemRate";

