/*
  Warnings:

  - You are about to drop the column `deletedAt` on the `DriverSettlement` table. All the data in the column will be lost.
  - You are about to drop the column `deletedAt` on the `PerDiemEntry` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "DriverSettlement_companyId_deletedAt_idx";

-- DropIndex
DROP INDEX "PerDiemEntry_companyId_deletedAt_idx";

-- AlterTable
ALTER TABLE "DriverSettlement" DROP COLUMN "deletedAt";

-- AlterTable
ALTER TABLE "PerDiemEntry" DROP COLUMN "deletedAt";
