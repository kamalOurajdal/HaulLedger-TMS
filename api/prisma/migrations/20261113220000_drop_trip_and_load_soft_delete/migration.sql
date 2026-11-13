-- Trips and loads are deleted permanently. TripLoad never had these columns.

DROP INDEX "Trip_companyId_deletedAt_idx";

DROP INDEX "Load_companyId_deletedAt_idx";

ALTER TABLE "Trip" DROP COLUMN "deletedAt",
DROP COLUMN "deletedByUserId";

ALTER TABLE "Load" DROP COLUMN "deletedAt",
DROP COLUMN "deletedBy";
