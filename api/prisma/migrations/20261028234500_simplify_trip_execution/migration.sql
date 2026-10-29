BEGIN;

-- Preserve actual execution timestamps before removing the duplicate date fields.
-- Never manufacture mileage for historical trips without odometer readings.
UPDATE "Trip" SET
  "startDate" = COALESCE("actualStartDate", "startDate"),
  "endDate" = COALESCE("actualEndDate", "endDate")
WHERE "status" IN ('IN_PROGRESS', 'COMPLETED');
UPDATE "Trip" SET "endDate" = NULL, "endOdometer" = NULL WHERE "status" <> 'COMPLETED';
UPDATE "Trip" SET "startOdometer" = NULL WHERE "status" IN ('PLANNED', 'DISPATCHED');

-- Existing valid readings may advance, but never lower, a truck's current odometer.
UPDATE "Truck" truck SET "odometer" = measured.reading
FROM (
  SELECT "companyId", "truckId", MAX("endOdometer") AS reading FROM "Trip"
  WHERE "status" = 'COMPLETED' AND "startOdometer" >= 0 AND "endOdometer" >= "startOdometer"
    AND "startDate" IS NOT NULL AND "endDate" >= "startDate"
  GROUP BY "companyId", "truckId"
) measured
WHERE truck."companyId" = measured."companyId" AND truck.id = measured."truckId"
  AND (truck."odometer" IS NULL OR truck."odometer" < measured.reading);

-- DropForeignKey
ALTER TABLE "TripStop" DROP CONSTRAINT "TripStop_companyId_fkey";

-- DropForeignKey
ALTER TABLE "TripStop" DROP CONSTRAINT "TripStop_companyId_tripId_fkey";

-- DropForeignKey
ALTER TABLE "TripStop" DROP CONSTRAINT "TripStop_companyId_loadStopId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegment" DROP CONSTRAINT "TripSegment_companyId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegment" DROP CONSTRAINT "TripSegment_companyId_tripId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegment" DROP CONSTRAINT "TripSegment_companyId_fromTripStopId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegment" DROP CONSTRAINT "TripSegment_companyId_toTripStopId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegment" DROP CONSTRAINT "TripSegment_companyId_positioningForLoadId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegmentLoad" DROP CONSTRAINT "TripSegmentLoad_companyId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegmentLoad" DROP CONSTRAINT "TripSegmentLoad_companyId_tripSegmentId_fkey";

-- DropForeignKey
ALTER TABLE "TripSegmentLoad" DROP CONSTRAINT "TripSegmentLoad_companyId_loadId_fkey";

-- AlterTable
ALTER TABLE "Trip" DROP COLUMN "actualEndDate",
DROP COLUMN "actualStartDate",
DROP COLUMN "endLocation",
DROP COLUMN "startLocation";

-- DropTable
DROP TABLE "TripStop";

-- DropTable
DROP TABLE "TripSegment";

-- DropTable
DROP TABLE "TripSegmentLoad";

-- DropEnum
DROP TYPE "TripStopType";

-- DropEnum
DROP TYPE "MileageSource";

-- DropEnum
DROP TYPE "MovementType";

-- Existing incomplete historical rows remain readable/correctable. New completions must be measured.
CREATE FUNCTION "require_trip_completion_readings"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" = 'COMPLETED' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW."startDate" IS NULL OR NEW."endDate" IS NULL OR NEW."startOdometer" IS NULL OR NEW."endOdometer" IS NULL THEN
        RAISE EXCEPTION 'Completed trips require start/end dates and odometers';
      END IF;
    ELSIF OLD."status" <> 'COMPLETED' THEN
      IF NEW."startDate" IS NULL OR NEW."endDate" IS NULL OR NEW."startOdometer" IS NULL OR NEW."endOdometer" IS NULL THEN
        RAISE EXCEPTION 'Completed trips require start/end dates and odometers';
      END IF;
    ELSIF (OLD."startOdometer" IS NOT NULL AND NEW."startOdometer" IS NULL)
       OR (OLD."endOdometer" IS NOT NULL AND NEW."endOdometer" IS NULL)
       OR (OLD."startDate" IS NOT NULL AND NEW."startDate" IS NULL)
       OR (OLD."endDate" IS NOT NULL AND NEW."endDate" IS NULL) THEN
      RAISE EXCEPTION 'Completed trip readings cannot be cleared';
    END IF;
  END IF;
  IF NEW."startOdometer" < 0 OR NEW."endOdometer" < NEW."startOdometer" OR NEW."endDate" < NEW."startDate" THEN
    RAISE EXCEPTION 'Trip odometers and dates must be nonnegative and chronological';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Trip_completion_readings" BEFORE INSERT OR UPDATE ON "Trip"
FOR EACH ROW EXECUTE FUNCTION "require_trip_completion_readings"();

COMMIT;
