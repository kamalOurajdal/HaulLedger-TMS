-- Only empty filing tables and the known local development mileage may be removed.
-- Export and plan an explicit archival migration for any other data (see README).
BEGIN;
LOCK TABLE "IftaQuarter", "IftaJurisdictionSummary", "TripJurisdictionMileage" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "IftaQuarter")
     OR EXISTS (SELECT 1 FROM "IftaJurisdictionSummary")
     OR EXISTS (
       SELECT 1 FROM "TripJurisdictionMileage"
       WHERE "companyId" <> '185c4621-54f4-4228-ab25-10f90d7243e1'::uuid
     ) THEN
    RAISE EXCEPTION 'Retired reporting data exists. Export and verify it, then plan an explicit archival migration before removing these tables.';
  END IF;
END $$;

-- DropForeignKey
ALTER TABLE "IftaJurisdictionSummary" DROP CONSTRAINT "IftaJurisdictionSummary_companyId_fkey";

-- DropForeignKey
ALTER TABLE "IftaJurisdictionSummary" DROP CONSTRAINT "IftaJurisdictionSummary_companyId_quarterId_fkey";

-- DropForeignKey
ALTER TABLE "IftaQuarter" DROP CONSTRAINT "IftaQuarter_companyId_fkey";

-- DropForeignKey
ALTER TABLE "TripJurisdictionMileage" DROP CONSTRAINT "TripJurisdictionMileage_companyId_fkey";

-- DropForeignKey
ALTER TABLE "TripJurisdictionMileage" DROP CONSTRAINT "TripJurisdictionMileage_companyId_tripId_fkey";

-- DropForeignKey
ALTER TABLE "TripJurisdictionMileage" DROP CONSTRAINT "TripJurisdictionMileage_companyId_truckId_fkey";

-- DropTable
DROP TABLE "IftaJurisdictionSummary";

-- DropTable
DROP TABLE "IftaQuarter";

-- DropTable
DROP TABLE "TripJurisdictionMileage";

COMMIT;
