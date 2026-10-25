-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT', 'DRIVER', 'VIEWER');

-- CreateEnum
CREATE TYPE "EntityStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('BROKER', 'SHIPPER', 'DIRECT_CUSTOMER', 'FREIGHT_FORWARDER', 'OTHER');

-- CreateEnum
CREATE TYPE "VendorType" AS ENUM ('FUEL', 'MAINTENANCE', 'INSURANCE', 'TOLL', 'OTHER');

-- CreateEnum
CREATE TYPE "LoadStatus" AS ENUM ('DRAFT', 'AVAILABLE', 'DISPATCHED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'INVOICED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LoadStopType" AS ENUM ('PICKUP', 'DELIVERY', 'STOP');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('PLANNED', 'DISPATCHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TripLoadStatus" AS ENUM ('ASSIGNED', 'DISPATCHED', 'IN_PROGRESS', 'COMPLETED', 'REMOVED');

-- CreateEnum
CREATE TYPE "TripStopType" AS ENUM ('TRIP_START', 'LOAD_STOP', 'TRIP_END', 'FUEL', 'BREAK', 'OTHER');

-- CreateEnum
CREATE TYPE "MileageSource" AS ENUM ('ROUTE_ESTIMATE', 'MANUAL', 'ECU_ODOMETER', 'ELD_GPS', 'DRIVER_ODOMETER');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('EMPTY', 'LOADED', 'BOBTAIL', 'PERSONAL', 'OTHER');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "EquipmentType" AS ENUM ('DRY_VAN', 'REEFER', 'FLATBED', 'STEP_DECK', 'POWER_ONLY', 'OTHER');

-- CreateEnum
CREATE TYPE "EngagementType" AS ENUM ('EMPLOYEE', 'CONTRACTOR', 'OWNER_OPERATOR');

-- CreateEnum
CREATE TYPE "DriverStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ON_LEAVE');

-- CreateEnum
CREATE TYPE "PayMethod" AS ENUM ('PER_MILE', 'PERCENTAGE', 'FLAT_RATE', 'HOURLY', 'SALARY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "PaidBy" AS ENUM ('COMPANY', 'DRIVER', 'OTHER');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('NONE', 'REIMBURSE', 'DEDUCT');

-- CreateEnum
CREATE TYPE "AdjustmentStatus" AS ENUM ('PENDING', 'PARTIALLY_SETTLED', 'SETTLED');

-- CreateEnum
CREATE TYPE "AllocationMethod" AS ENUM ('ATTRIBUTABLE_MILES', 'LOADED_MILES', 'REVENUE', 'EQUAL', 'MANUAL', 'NONE');

-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('DIESEL', 'DEF', 'REEFER_FUEL', 'OTHER');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'DUE_SOON', 'OVERDUE', 'PARTIALLY_PAID', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('ACH', 'CHECK', 'WIRE', 'CASH', 'CARD', 'FACTORING', 'OTHER');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "SettlementLineType" AS ENUM ('LOAD_PAY', 'REIMBURSEMENT', 'DEDUCTION', 'PER_DIEM', 'BONUS', 'ADVANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "PerDiemStatus" AS ENUM ('PENDING', 'APPROVED', 'SETTLED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('LOAD_OFFER', 'RATE_CONFIRMATION', 'BOL', 'POD', 'FUEL_RECEIPT', 'SCALE_TICKET', 'LUMPER_RECEIPT', 'MAINTENANCE_INVOICE', 'INVOICE', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADED', 'VERIFIED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "InboxSource" AS ENUM ('TELEGRAM', 'EMAIL', 'UPLOAD', 'MANUAL');

-- CreateEnum
CREATE TYPE "InboxStatus" AS ENUM ('NEW', 'PROCESSING', 'NEEDS_REVIEW', 'PROCESSED', 'IGNORED');

-- CreateTable
CREATE TABLE "Invoice" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "adjustments" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "customerId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceLineItem" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "rate" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "loadId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "paymentDate" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'ACH',
    "referenceNumber" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "customerId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paymentId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "CustomerType" NOT NULL DEFAULT 'BROKER',
    "mcNumber" TEXT,
    "dotNumber" TEXT,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "billingAddress" TEXT,
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
    "creditLimit" DECIMAL(14,2),
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vendor" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "VendorType" NOT NULL DEFAULT 'OTHER',
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Load" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "loadNumber" TEXT NOT NULL,
    "customerLoadNumber" TEXT,
    "poNumber" TEXT,
    "rate" DECIMAL(14,2) NOT NULL,
    "commodity" TEXT,
    "weightLb" DECIMAL(12,2),
    "equipmentRequired" "EquipmentType",
    "estimatedRouteMiles" DECIMAL(12,2),
    "status" "LoadStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "customerId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Load_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoadStop" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "type" "LoadStopType" NOT NULL,
    "facilityName" TEXT,
    "address" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "zip" TEXT,
    "appointmentStart" TIMESTAMP(3),
    "appointmentEnd" TIMESTAMP(3),
    "contactName" TEXT,
    "contactPhone" TEXT,
    "referenceNumber" TEXT,
    "notes" TEXT,
    "loadId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoadStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trip" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "tripNumber" TEXT NOT NULL,
    "startLocation" TEXT,
    "endLocation" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "startOdometer" DECIMAL(14,2),
    "endOdometer" DECIMAL(14,2),
    "status" "TripStatus" NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,
    "truckId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "trailerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripLoad" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "TripLoadStatus" NOT NULL DEFAULT 'DISPATCHED',
    "dispatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tripId" UUID NOT NULL,
    "loadId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripLoad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripStop" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "type" "TripStopType" NOT NULL,
    "plannedSequence" INTEGER NOT NULL,
    "actualSequence" INTEGER,
    "location" TEXT NOT NULL,
    "plannedArrival" TIMESTAMP(3),
    "plannedDeparture" TIMESTAMP(3),
    "actualArrival" TIMESTAMP(3),
    "actualDeparture" TIMESTAMP(3),
    "status" TEXT,
    "tripId" UUID NOT NULL,
    "loadStopId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSegment" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "plannedMiles" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "actualMiles" DECIMAL(12,2),
    "plannedMilesSource" "MileageSource" NOT NULL DEFAULT 'ROUTE_ESTIMATE',
    "actualMilesSource" "MileageSource",
    "movementType" "MovementType" NOT NULL DEFAULT 'EMPTY',
    "tripId" UUID NOT NULL,
    "fromTripStopId" UUID NOT NULL,
    "toTripStopId" UUID NOT NULL,
    "positioningForLoadId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSegmentLoad" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "allocationPercent" DECIMAL(5,2),
    "tripSegmentId" UUID NOT NULL,
    "loadId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripSegmentLoad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "type" "DocumentType" NOT NULL DEFAULT 'OTHER',
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT,
    "size" INTEGER,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADED',
    "loadId" UUID,
    "tripId" UUID,
    "expenseId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InboxItem" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "source" "InboxSource" NOT NULL,
    "rawText" TEXT,
    "status" "InboxStatus" NOT NULL DEFAULT 'NEW',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "documentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InboxItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractionResult" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "extractedValue" TEXT NOT NULL,
    "confidence" DECIMAL(5,4) NOT NULL,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "inboxItemId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExtractionResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "systemKey" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "parentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "description" TEXT,
    "paidBy" "PaidBy" NOT NULL DEFAULT 'COMPANY',
    "allocationMethod" "AllocationMethod" NOT NULL DEFAULT 'ATTRIBUTABLE_MILES',
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "categoryId" UUID NOT NULL,
    "vendorId" UUID,
    "truckId" UUID,
    "trailerId" UUID,
    "tripId" UUID,
    "loadId" UUID,
    "driverId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverExpenseAdjustment" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "percentage" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" "AdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "expenseId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverExpenseAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseAllocation" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "method" "AllocationMethod" NOT NULL,
    "percentage" DECIMAL(7,4) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "expenseId" UUID NOT NULL,
    "loadId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FuelTransaction" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "city" TEXT,
    "state" TEXT,
    "fuelType" "FuelType" NOT NULL DEFAULT 'DIESEL',
    "gallons" DECIMAL(12,3) NOT NULL,
    "pricePerGallon" DECIMAL(12,4) NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "odometer" DECIMAL(14,2),
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "expenseId" UUID NOT NULL,
    "truckId" UUID NOT NULL,
    "driverId" UUID,
    "tripId" UUID,
    "loadId" UUID,
    "vendorId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FuelTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "serviceType" TEXT NOT NULL,
    "serviceDate" DATE NOT NULL,
    "odometer" DECIMAL(14,2),
    "cost" DECIMAL(14,2) NOT NULL,
    "description" TEXT,
    "nextDueMiles" DECIMAL(14,2),
    "nextDueDate" DATE,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "truckId" UUID,
    "trailerId" UUID,
    "vendorId" UUID,
    "expenseId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceSchedule" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "serviceType" TEXT NOT NULL,
    "intervalMiles" INTEGER,
    "intervalDays" INTEGER,
    "nextDueMileage" DECIMAL(14,2),
    "nextDueDate" DATE,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "truckId" UUID,
    "trailerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Truck" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "unitNumber" TEXT NOT NULL,
    "vin" TEXT,
    "plate" TEXT,
    "year" INTEGER,
    "make" TEXT,
    "model" TEXT,
    "status" "AssetStatus" NOT NULL DEFAULT 'AVAILABLE',
    "odometer" DECIMAL(14,2),
    "averageMpg" DECIMAL(8,3),
    "currentLocation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Truck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trailer" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "unitNumber" TEXT NOT NULL,
    "type" "EquipmentType" NOT NULL DEFAULT 'DRY_VAN',
    "vin" TEXT,
    "plate" TEXT,
    "year" INTEGER,
    "make" TEXT,
    "model" TEXT,
    "status" "AssetStatus" NOT NULL DEFAULT 'AVAILABLE',
    "registrationExpiration" DATE,
    "inspectionExpiration" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trailer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Driver" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "employeeNumber" TEXT,
    "engagementType" "EngagementType" NOT NULL DEFAULT 'EMPLOYEE',
    "status" "DriverStatus" NOT NULL DEFAULT 'ACTIVE',
    "hireDate" DATE,
    "homeLocation" TEXT,
    "notes" TEXT,
    "cdlNumber" TEXT,
    "cdlState" TEXT,
    "cdlClass" TEXT,
    "cdlExpiration" DATE,
    "medicalCardExpiration" DATE,
    "defaultPayMethod" "PayMethod" NOT NULL DEFAULT 'PER_MILE',
    "defaultPayRate" DECIMAL(12,4) NOT NULL DEFAULT 0.65,
    "defaultPerDiemRate" DECIMAL(12,2) NOT NULL DEFAULT 69,
    "defaultReimbursementPercent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "defaultDeductionPercent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "dotNumber" TEXT,
    "mcNumber" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/Chicago',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "operatingCostPerMile" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "defaultAllocationMethod" "AllocationMethod" NOT NULL DEFAULT 'ATTRIBUTABLE_MILES',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "authSubject" TEXT,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanySequence" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 1000,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IftaQuarter" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "preparedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IftaQuarter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripJurisdictionMileage" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "totalMiles" DECIMAL(12,2) NOT NULL,
    "taxableMiles" DECIMAL(12,2) NOT NULL,
    "source" "MileageSource" NOT NULL DEFAULT 'MANUAL',
    "tripId" UUID NOT NULL,
    "truckId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripJurisdictionMileage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IftaJurisdictionSummary" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "totalMiles" DECIMAL(14,2) NOT NULL,
    "taxableMiles" DECIMAL(14,2) NOT NULL,
    "taxPaidGallons" DECIMAL(14,3) NOT NULL,
    "fleetMpg" DECIMAL(10,4),
    "quarterId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IftaJurisdictionSummary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverSettlement" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "settlementNumber" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "grossPay" DECIMAL(14,2) NOT NULL,
    "reimbursements" DECIMAL(14,2) NOT NULL,
    "perDiem" DECIMAL(14,2) NOT NULL,
    "bonuses" DECIMAL(14,2) NOT NULL,
    "deductions" DECIMAL(14,2) NOT NULL,
    "netPay" DECIMAL(14,2) NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'DRAFT',
    "paidDate" DATE,
    "driverId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerDiemEntry" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "dailyRate" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "PerDiemStatus" NOT NULL DEFAULT 'PENDING',
    "driverId" UUID NOT NULL,
    "tripId" UUID,
    "settlementId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PerDiemEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SettlementLineItem" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "type" "SettlementLineType" NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "settlementId" UUID NOT NULL,
    "loadId" UUID,
    "expenseAdjustmentId" UUID,
    "perDiemId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SettlementLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Invoice_companyId_createdAt_idx" ON "Invoice"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Invoice_companyId_status_idx" ON "Invoice"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_companyId_id_key" ON "Invoice"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_companyId_invoiceNumber_key" ON "Invoice"("companyId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "InvoiceLineItem_companyId_createdAt_idx" ON "InvoiceLineItem"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "InvoiceLineItem_companyId_invoiceId_idx" ON "InvoiceLineItem"("companyId", "invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLineItem_companyId_id_key" ON "InvoiceLineItem"("companyId", "id");

-- CreateIndex
CREATE INDEX "Payment_companyId_createdAt_idx" ON "Payment"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_companyId_paymentDate_idx" ON "Payment"("companyId", "paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_companyId_id_key" ON "Payment"("companyId", "id");

-- CreateIndex
CREATE INDEX "PaymentAllocation_companyId_createdAt_idx" ON "PaymentAllocation"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_companyId_id_key" ON "PaymentAllocation"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_companyId_paymentId_invoiceId_key" ON "PaymentAllocation"("companyId", "paymentId", "invoiceId");

-- CreateIndex
CREATE INDEX "Customer_companyId_createdAt_idx" ON "Customer"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_companyId_name_idx" ON "Customer"("companyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_companyId_id_key" ON "Customer"("companyId", "id");

-- CreateIndex
CREATE INDEX "Vendor_companyId_createdAt_idx" ON "Vendor"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Vendor_companyId_id_key" ON "Vendor"("companyId", "id");

-- CreateIndex
CREATE INDEX "Load_companyId_createdAt_idx" ON "Load"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Load_companyId_status_idx" ON "Load"("companyId", "status");

-- CreateIndex
CREATE INDEX "Load_companyId_customerId_idx" ON "Load"("companyId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Load_companyId_id_key" ON "Load"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Load_companyId_loadNumber_key" ON "Load"("companyId", "loadNumber");

-- CreateIndex
CREATE INDEX "LoadStop_companyId_createdAt_idx" ON "LoadStop"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoadStop_companyId_id_key" ON "LoadStop"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "LoadStop_companyId_loadId_sequence_key" ON "LoadStop"("companyId", "loadId", "sequence");

-- CreateIndex
CREATE INDEX "Trip_companyId_createdAt_idx" ON "Trip"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Trip_companyId_status_idx" ON "Trip"("companyId", "status");

-- CreateIndex
CREATE INDEX "Trip_companyId_driverId_idx" ON "Trip"("companyId", "driverId");

-- CreateIndex
CREATE INDEX "Trip_companyId_truckId_idx" ON "Trip"("companyId", "truckId");

-- CreateIndex
CREATE UNIQUE INDEX "Trip_companyId_id_key" ON "Trip"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Trip_companyId_tripNumber_key" ON "Trip"("companyId", "tripNumber");

-- CreateIndex
CREATE INDEX "TripLoad_companyId_createdAt_idx" ON "TripLoad"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "TripLoad_companyId_tripId_idx" ON "TripLoad"("companyId", "tripId");

-- CreateIndex
CREATE INDEX "TripLoad_companyId_loadId_idx" ON "TripLoad"("companyId", "loadId");

-- CreateIndex
CREATE UNIQUE INDEX "TripLoad_companyId_id_key" ON "TripLoad"("companyId", "id");

-- CreateIndex
CREATE INDEX "TripStop_companyId_createdAt_idx" ON "TripStop"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "TripStop_companyId_tripId_plannedSequence_idx" ON "TripStop"("companyId", "tripId", "plannedSequence");

-- CreateIndex
CREATE UNIQUE INDEX "TripStop_companyId_id_key" ON "TripStop"("companyId", "id");

-- CreateIndex
CREATE INDEX "TripSegment_companyId_createdAt_idx" ON "TripSegment"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TripSegment_companyId_id_key" ON "TripSegment"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TripSegment_companyId_tripId_fromTripStopId_toTripStopId_key" ON "TripSegment"("companyId", "tripId", "fromTripStopId", "toTripStopId");

-- CreateIndex
CREATE INDEX "TripSegmentLoad_companyId_createdAt_idx" ON "TripSegmentLoad"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TripSegmentLoad_companyId_id_key" ON "TripSegmentLoad"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TripSegmentLoad_companyId_tripSegmentId_loadId_key" ON "TripSegmentLoad"("companyId", "tripSegmentId", "loadId");

-- CreateIndex
CREATE INDEX "Document_companyId_createdAt_idx" ON "Document"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Document_companyId_id_key" ON "Document"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Document_companyId_storageKey_key" ON "Document"("companyId", "storageKey");

-- CreateIndex
CREATE INDEX "InboxItem_companyId_createdAt_idx" ON "InboxItem"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "InboxItem_companyId_status_idx" ON "InboxItem"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "InboxItem_companyId_id_key" ON "InboxItem"("companyId", "id");

-- CreateIndex
CREATE INDEX "ExtractionResult_companyId_createdAt_idx" ON "ExtractionResult"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExtractionResult_companyId_id_key" ON "ExtractionResult"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ExtractionResult_companyId_inboxItemId_field_key" ON "ExtractionResult"("companyId", "inboxItemId", "field");

-- CreateIndex
CREATE INDEX "ExpenseCategory_companyId_createdAt_idx" ON "ExpenseCategory"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_companyId_id_key" ON "ExpenseCategory"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_companyId_systemKey_key" ON "ExpenseCategory"("companyId", "systemKey");

-- CreateIndex
CREATE INDEX "Expense_companyId_createdAt_idx" ON "Expense"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Expense_companyId_date_idx" ON "Expense"("companyId", "date");

-- CreateIndex
CREATE INDEX "Expense_companyId_tripId_idx" ON "Expense"("companyId", "tripId");

-- CreateIndex
CREATE INDEX "Expense_companyId_loadId_idx" ON "Expense"("companyId", "loadId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_companyId_id_key" ON "Expense"("companyId", "id");

-- CreateIndex
CREATE INDEX "DriverExpenseAdjustment_companyId_createdAt_idx" ON "DriverExpenseAdjustment"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DriverExpenseAdjustment_companyId_id_key" ON "DriverExpenseAdjustment"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DriverExpenseAdjustment_companyId_expenseId_key" ON "DriverExpenseAdjustment"("companyId", "expenseId");

-- CreateIndex
CREATE INDEX "ExpenseAllocation_companyId_createdAt_idx" ON "ExpenseAllocation"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseAllocation_companyId_id_key" ON "ExpenseAllocation"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseAllocation_companyId_expenseId_loadId_key" ON "ExpenseAllocation"("companyId", "expenseId", "loadId");

-- CreateIndex
CREATE INDEX "FuelTransaction_companyId_createdAt_idx" ON "FuelTransaction"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "FuelTransaction_companyId_date_state_idx" ON "FuelTransaction"("companyId", "date", "state");

-- CreateIndex
CREATE UNIQUE INDEX "FuelTransaction_companyId_id_key" ON "FuelTransaction"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FuelTransaction_companyId_expenseId_key" ON "FuelTransaction"("companyId", "expenseId");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_companyId_createdAt_idx" ON "MaintenanceRecord"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceRecord_companyId_id_key" ON "MaintenanceRecord"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceRecord_companyId_expenseId_key" ON "MaintenanceRecord"("companyId", "expenseId");

-- CreateIndex
CREATE INDEX "MaintenanceSchedule_companyId_createdAt_idx" ON "MaintenanceSchedule"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceSchedule_companyId_id_key" ON "MaintenanceSchedule"("companyId", "id");

-- CreateIndex
CREATE INDEX "Truck_companyId_createdAt_idx" ON "Truck"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Truck_companyId_id_key" ON "Truck"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Truck_companyId_unitNumber_key" ON "Truck"("companyId", "unitNumber");

-- CreateIndex
CREATE INDEX "Trailer_companyId_createdAt_idx" ON "Trailer"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Trailer_companyId_id_key" ON "Trailer"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Trailer_companyId_unitNumber_key" ON "Trailer"("companyId", "unitNumber");

-- CreateIndex
CREATE INDEX "Driver_companyId_createdAt_idx" ON "Driver"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_companyId_id_key" ON "Driver"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_companyId_employeeNumber_key" ON "Driver"("companyId", "employeeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_companyId_userId_key" ON "Driver"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "User_authSubject_key" ON "User"("authSubject");

-- CreateIndex
CREATE INDEX "User_companyId_createdAt_idx" ON "User"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_companyId_id_key" ON "User"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "User_companyId_email_key" ON "User"("companyId", "email");

-- CreateIndex
CREATE INDEX "CompanySequence_companyId_createdAt_idx" ON "CompanySequence"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompanySequence_companyId_id_key" ON "CompanySequence"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CompanySequence_companyId_key_key" ON "CompanySequence"("companyId", "key");

-- CreateIndex
CREATE INDEX "AuditLog_companyId_createdAt_idx" ON "AuditLog"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_companyId_entityType_entityId_idx" ON "AuditLog"("companyId", "entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_companyId_id_key" ON "AuditLog"("companyId", "id");

-- CreateIndex
CREATE INDEX "IftaQuarter_companyId_createdAt_idx" ON "IftaQuarter"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IftaQuarter_companyId_id_key" ON "IftaQuarter"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "IftaQuarter_companyId_year_quarter_key" ON "IftaQuarter"("companyId", "year", "quarter");

-- CreateIndex
CREATE INDEX "TripJurisdictionMileage_companyId_createdAt_idx" ON "TripJurisdictionMileage"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "TripJurisdictionMileage_companyId_date_idx" ON "TripJurisdictionMileage"("companyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "TripJurisdictionMileage_companyId_id_key" ON "TripJurisdictionMileage"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TripJurisdictionMileage_companyId_tripId_date_jurisdiction__key" ON "TripJurisdictionMileage"("companyId", "tripId", "date", "jurisdiction", "source");

-- CreateIndex
CREATE INDEX "IftaJurisdictionSummary_companyId_createdAt_idx" ON "IftaJurisdictionSummary"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IftaJurisdictionSummary_companyId_id_key" ON "IftaJurisdictionSummary"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "IftaJurisdictionSummary_companyId_quarterId_jurisdiction_key" ON "IftaJurisdictionSummary"("companyId", "quarterId", "jurisdiction");

-- CreateIndex
CREATE INDEX "DriverSettlement_companyId_createdAt_idx" ON "DriverSettlement"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "DriverSettlement_companyId_driverId_periodStart_idx" ON "DriverSettlement"("companyId", "driverId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "DriverSettlement_companyId_id_key" ON "DriverSettlement"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DriverSettlement_companyId_settlementNumber_key" ON "DriverSettlement"("companyId", "settlementNumber");

-- CreateIndex
CREATE INDEX "PerDiemEntry_companyId_createdAt_idx" ON "PerDiemEntry"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PerDiemEntry_companyId_id_key" ON "PerDiemEntry"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PerDiemEntry_companyId_driverId_date_key" ON "PerDiemEntry"("companyId", "driverId", "date");

-- CreateIndex
CREATE INDEX "SettlementLineItem_companyId_createdAt_idx" ON "SettlementLineItem"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "SettlementLineItem_companyId_settlementId_idx" ON "SettlementLineItem"("companyId", "settlementId");

-- CreateIndex
CREATE UNIQUE INDEX "SettlementLineItem_companyId_id_key" ON "SettlementLineItem"("companyId", "id");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_companyId_customerId_fkey" FOREIGN KEY ("companyId", "customerId") REFERENCES "Customer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_companyId_invoiceId_fkey" FOREIGN KEY ("companyId", "invoiceId") REFERENCES "Invoice"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_companyId_customerId_fkey" FOREIGN KEY ("companyId", "customerId") REFERENCES "Customer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_companyId_paymentId_fkey" FOREIGN KEY ("companyId", "paymentId") REFERENCES "Payment"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_companyId_invoiceId_fkey" FOREIGN KEY ("companyId", "invoiceId") REFERENCES "Invoice"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Load" ADD CONSTRAINT "Load_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Load" ADD CONSTRAINT "Load_companyId_customerId_fkey" FOREIGN KEY ("companyId", "customerId") REFERENCES "Customer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LoadStop" ADD CONSTRAINT "LoadStop_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadStop" ADD CONSTRAINT "LoadStop_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_trailerId_fkey" FOREIGN KEY ("companyId", "trailerId") REFERENCES "Trailer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripLoad" ADD CONSTRAINT "TripLoad_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripLoad" ADD CONSTRAINT "TripLoad_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripLoad" ADD CONSTRAINT "TripLoad_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripStop" ADD CONSTRAINT "TripStop_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripStop" ADD CONSTRAINT "TripStop_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripStop" ADD CONSTRAINT "TripStop_companyId_loadStopId_fkey" FOREIGN KEY ("companyId", "loadStopId") REFERENCES "LoadStop"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegment" ADD CONSTRAINT "TripSegment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSegment" ADD CONSTRAINT "TripSegment_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegment" ADD CONSTRAINT "TripSegment_companyId_fromTripStopId_fkey" FOREIGN KEY ("companyId", "fromTripStopId") REFERENCES "TripStop"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegment" ADD CONSTRAINT "TripSegment_companyId_toTripStopId_fkey" FOREIGN KEY ("companyId", "toTripStopId") REFERENCES "TripStop"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegment" ADD CONSTRAINT "TripSegment_companyId_positioningForLoadId_fkey" FOREIGN KEY ("companyId", "positioningForLoadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegmentLoad" ADD CONSTRAINT "TripSegmentLoad_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSegmentLoad" ADD CONSTRAINT "TripSegmentLoad_companyId_tripSegmentId_fkey" FOREIGN KEY ("companyId", "tripSegmentId") REFERENCES "TripSegment"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripSegmentLoad" ADD CONSTRAINT "TripSegmentLoad_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_expenseId_fkey" FOREIGN KEY ("companyId", "expenseId") REFERENCES "Expense"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InboxItem" ADD CONSTRAINT "InboxItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InboxItem" ADD CONSTRAINT "InboxItem_companyId_documentId_fkey" FOREIGN KEY ("companyId", "documentId") REFERENCES "Document"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ExtractionResult" ADD CONSTRAINT "ExtractionResult_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionResult" ADD CONSTRAINT "ExtractionResult_companyId_inboxItemId_fkey" FOREIGN KEY ("companyId", "inboxItemId") REFERENCES "InboxItem"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_companyId_parentId_fkey" FOREIGN KEY ("companyId", "parentId") REFERENCES "ExpenseCategory"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_categoryId_fkey" FOREIGN KEY ("companyId", "categoryId") REFERENCES "ExpenseCategory"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_vendorId_fkey" FOREIGN KEY ("companyId", "vendorId") REFERENCES "Vendor"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_trailerId_fkey" FOREIGN KEY ("companyId", "trailerId") REFERENCES "Trailer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverExpenseAdjustment" ADD CONSTRAINT "DriverExpenseAdjustment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverExpenseAdjustment" ADD CONSTRAINT "DriverExpenseAdjustment_companyId_expenseId_fkey" FOREIGN KEY ("companyId", "expenseId") REFERENCES "Expense"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverExpenseAdjustment" ADD CONSTRAINT "DriverExpenseAdjustment_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ExpenseAllocation" ADD CONSTRAINT "ExpenseAllocation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAllocation" ADD CONSTRAINT "ExpenseAllocation_companyId_expenseId_fkey" FOREIGN KEY ("companyId", "expenseId") REFERENCES "Expense"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ExpenseAllocation" ADD CONSTRAINT "ExpenseAllocation_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_expenseId_fkey" FOREIGN KEY ("companyId", "expenseId") REFERENCES "Expense"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "FuelTransaction_companyId_vendorId_fkey" FOREIGN KEY ("companyId", "vendorId") REFERENCES "Vendor"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_companyId_trailerId_fkey" FOREIGN KEY ("companyId", "trailerId") REFERENCES "Trailer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_companyId_vendorId_fkey" FOREIGN KEY ("companyId", "vendorId") REFERENCES "Vendor"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_companyId_expenseId_fkey" FOREIGN KEY ("companyId", "expenseId") REFERENCES "Expense"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceSchedule" ADD CONSTRAINT "MaintenanceSchedule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceSchedule" ADD CONSTRAINT "MaintenanceSchedule_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MaintenanceSchedule" ADD CONSTRAINT "MaintenanceSchedule_companyId_trailerId_fkey" FOREIGN KEY ("companyId", "trailerId") REFERENCES "Trailer"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Truck" ADD CONSTRAINT "Truck_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trailer" ADD CONSTRAINT "Trailer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_companyId_userId_fkey" FOREIGN KEY ("companyId", "userId") REFERENCES "User"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySequence" ADD CONSTRAINT "CompanySequence_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_companyId_userId_fkey" FOREIGN KEY ("companyId", "userId") REFERENCES "User"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "IftaQuarter" ADD CONSTRAINT "IftaQuarter_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripJurisdictionMileage" ADD CONSTRAINT "TripJurisdictionMileage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripJurisdictionMileage" ADD CONSTRAINT "TripJurisdictionMileage_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TripJurisdictionMileage" ADD CONSTRAINT "TripJurisdictionMileage_companyId_truckId_fkey" FOREIGN KEY ("companyId", "truckId") REFERENCES "Truck"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "IftaJurisdictionSummary" ADD CONSTRAINT "IftaJurisdictionSummary_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IftaJurisdictionSummary" ADD CONSTRAINT "IftaJurisdictionSummary_companyId_quarterId_fkey" FOREIGN KEY ("companyId", "quarterId") REFERENCES "IftaQuarter"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DriverSettlement" ADD CONSTRAINT "DriverSettlement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverSettlement" ADD CONSTRAINT "DriverSettlement_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_driverId_fkey" FOREIGN KEY ("companyId", "driverId") REFERENCES "Driver"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_tripId_fkey" FOREIGN KEY ("companyId", "tripId") REFERENCES "Trip"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PerDiemEntry" ADD CONSTRAINT "PerDiemEntry_companyId_settlementId_fkey" FOREIGN KEY ("companyId", "settlementId") REFERENCES "DriverSettlement"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_settlementId_fkey" FOREIGN KEY ("companyId", "settlementId") REFERENCES "DriverSettlement"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_loadId_fkey" FOREIGN KEY ("companyId", "loadId") REFERENCES "Load"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_expenseAdjustmentId_fkey" FOREIGN KEY ("companyId", "expenseAdjustmentId") REFERENCES "DriverExpenseAdjustment"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLineItem_companyId_perDiemId_fkey" FOREIGN KEY ("companyId", "perDiemId") REFERENCES "PerDiemEntry"("companyId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Preserve reassignment history while allowing exactly one active execution.
CREATE UNIQUE INDEX "TripLoad_one_active_load" ON "TripLoad" ("companyId", "loadId") WHERE "status" IN ('ASSIGNED','DISPATCHED','IN_PROGRESS');
CREATE UNIQUE INDEX "Trip_one_active_truck" ON "Trip" ("companyId", "truckId") WHERE "status" IN ('PLANNED','DISPATCHED','IN_PROGRESS');
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip" ("companyId", "driverId") WHERE "status" IN ('PLANNED','DISPATCHED','IN_PROGRESS');
CREATE UNIQUE INDEX "Trip_one_active_trailer" ON "Trip" ("companyId", "trailerId") WHERE "trailerId" IS NOT NULL AND "status" IN ('PLANNED','DISPATCHED','IN_PROGRESS');
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_positive_amount" CHECK ("amount" > 0);
ALTER TABLE "Load" ADD CONSTRAINT "Load_positive_rate" CHECK ("rate" > 0);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_positive_amount" CHECK ("amount" > 0);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_valid_totals" CHECK ("total" > 0 AND "total" = "subtotal" + "adjustments" AND "dueDate" >= "invoiceDate");
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLine_valid_values" CHECK ("quantity" > 0 AND "rate" >= 0 AND "amount" >= 0);
ALTER TABLE "ExpenseAllocation" ADD CONSTRAINT "ExpenseAllocation_valid_values" CHECK ("amount" >= 0 AND "percentage" BETWEEN 0 AND 100);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_positive_amount" CHECK ("amount" > 0);
ALTER TABLE "DriverExpenseAdjustment" ADD CONSTRAINT "DriverAdjustment_valid_values" CHECK ("percentage" BETWEEN 0 AND 100 AND "amount" >= 0);
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_valid_defaults" CHECK ("defaultPayRate" >= 0 AND "defaultPerDiemRate" >= 0 AND "defaultReimbursementPercent" BETWEEN 0 AND 100 AND "defaultDeductionPercent" BETWEEN 0 AND 100 AND ("defaultPayMethod" <> 'PERCENTAGE' OR "defaultPayRate" <= 100));
ALTER TABLE "FuelTransaction" ADD CONSTRAINT "Fuel_positive_values" CHECK ("gallons" > 0 AND "pricePerGallon" > 0 AND "totalAmount" > 0);
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "Maintenance_one_asset" CHECK (("truckId" IS NOT NULL)::int + ("trailerId" IS NOT NULL)::int = 1);
ALTER TABLE "MaintenanceSchedule" ADD CONSTRAINT "Schedule_one_asset" CHECK (("truckId" IS NOT NULL)::int + ("trailerId" IS NOT NULL)::int = 1);
ALTER TABLE "TripSegment" ADD CONSTRAINT "Segment_nonnegative_miles" CHECK ("plannedMiles" >= 0 AND ("actualMiles" IS NULL OR "actualMiles" >= 0));
ALTER TABLE "TripJurisdictionMileage" ADD CONSTRAINT "Jurisdiction_valid_miles" CHECK ("totalMiles" >= 0 AND "taxableMiles" BETWEEN 0 AND "totalMiles");
ALTER TABLE "IftaQuarter" ADD CONSTRAINT "IftaQuarter_valid_quarter" CHECK ("quarter" BETWEEN 1 AND 4);
ALTER TABLE "ExtractionResult" ADD CONSTRAINT "Extraction_valid_confidence" CHECK ("confidence" BETWEEN 0 AND 1);
ALTER TABLE "SettlementLineItem" ADD CONSTRAINT "SettlementLine_nonnegative" CHECK ("amount" >= 0);
ALTER TABLE "DriverSettlement" ADD CONSTRAINT "Settlement_valid_total" CHECK ("periodEnd" >= "periodStart" AND "netPay" = "grossPay" + "reimbursements" + "perDiem" + "bonuses" - "deductions");

-- Deferred checks permit replacing allocation rows inside one transaction.
CREATE FUNCTION check_expense_allocation_budget() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expense_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'Expense' THEN expense_id := NEW.id;
  ELSE expense_id := COALESCE(NEW."expenseId", OLD."expenseId"); END IF;
  IF EXISTS (SELECT 1 FROM "Expense" e WHERE e.id = expense_id AND
      (SELECT COALESCE(SUM(a.amount),0) FROM "ExpenseAllocation" a WHERE a."expenseId" = e.id) > e.amount)
  THEN RAISE EXCEPTION 'Expense allocation exceeds amount' USING ERRCODE = '23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "ExpenseAllocation_budget" AFTER INSERT OR UPDATE OR DELETE ON "ExpenseAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_allocation_budget();
CREATE CONSTRAINT TRIGGER "Expense_budget" AFTER UPDATE ON "Expense" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_allocation_budget();

CREATE FUNCTION check_payment_allocation_budget() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment_id uuid;
DECLARE invoice_id uuid;
BEGIN
 IF TG_TABLE_NAME = 'Payment' THEN payment_id := NEW.id;
 ELSE payment_id := COALESCE(NEW."paymentId",OLD."paymentId"); invoice_id := COALESCE(NEW."invoiceId",OLD."invoiceId"); END IF;
 IF EXISTS (SELECT 1 FROM "Payment" p WHERE p.id = payment_id AND
   (SELECT COALESCE(SUM(a.amount),0) FROM "PaymentAllocation" a WHERE a."paymentId"=p.id) > p.amount)
 THEN RAISE EXCEPTION 'Payment allocations exceed payment amount' USING ERRCODE='23514'; END IF;
 IF invoice_id IS NOT NULL AND EXISTS (SELECT 1 FROM "Invoice" i WHERE i.id=invoice_id AND
   (SELECT COALESCE(SUM(a.amount),0) FROM "PaymentAllocation" a JOIN "Payment" p ON p.id=a."paymentId" WHERE a."invoiceId"=i.id AND p."deletedAt" IS NULL) > i.total)
 THEN RAISE EXCEPTION 'Payment exceeds invoice balance' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "PaymentAllocation_budget" AFTER INSERT OR UPDATE OR DELETE ON "PaymentAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_payment_allocation_budget();
CREATE CONSTRAINT TRIGGER "Payment_budget" AFTER UPDATE ON "Payment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_payment_allocation_budget();
