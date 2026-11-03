-- Permanent deletion no longer stores deletion metadata on compensation records.
ALTER TABLE "DriverSettlement" DROP COLUMN "deletedByUserId";

ALTER TABLE "PerDiemEntry" DROP COLUMN "deletedByUserId";
