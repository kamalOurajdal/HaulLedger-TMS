-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EquipmentType" ADD VALUE 'CONESTOGA';
ALTER TYPE "EquipmentType" ADD VALUE 'LOWBOY_RGN';
ALTER TYPE "EquipmentType" ADD VALUE 'HOTSHOT';
ALTER TYPE "EquipmentType" ADD VALUE 'BOX_TRUCK';
ALTER TYPE "EquipmentType" ADD VALUE 'CONTAINER_CHASSIS';
ALTER TYPE "EquipmentType" ADD VALUE 'TANKER';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "VendorType" ADD VALUE 'MAINTENANCE_REPAIR';
ALTER TYPE "VendorType" ADD VALUE 'PARTS_SUPPLIES';
ALTER TYPE "VendorType" ADD VALUE 'EQUIPMENT_LEASING';
ALTER TYPE "VendorType" ADD VALUE 'FACTORING';
ALTER TYPE "VendorType" ADD VALUE 'TOLLS_SCALES';
ALTER TYPE "VendorType" ADD VALUE 'TELEMATICS_ELD';
ALTER TYPE "VendorType" ADD VALUE 'SAFETY_COMPLIANCE';
ALTER TYPE "VendorType" ADD VALUE 'LUMPER_FACILITY';
ALTER TYPE "VendorType" ADD VALUE 'PROFESSIONAL_SERVICES';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "billingEmail" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "zip" TEXT;

-- AlterTable
ALTER TABLE "Driver" ADD COLUMN     "customPayDescription" TEXT,
ADD COLUMN     "emergencyContactName" TEXT,
ADD COLUMN     "emergencyContactPhone" TEXT,
ADD COLUMN     "emergencyContactRelationship" TEXT,
ADD COLUMN     "endorsements" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "payNotes" TEXT,
ADD COLUMN     "perDiemEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "perDiemNotes" TEXT,
ADD COLUMN     "salaryPeriod" TEXT;

-- AlterTable
ALTER TABLE "Truck" ADD COLUMN     "inspectionExpiration" DATE,
ADD COLUMN     "insuranceExpiration" DATE,
ADD COLUMN     "registrationExpiration" DATE,
ADD COLUMN     "state" TEXT;

