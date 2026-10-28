// Reuse the database enums so API validation and persisted values stay aligned.
export {
  AdjustmentStatus,
  AdjustmentType,
  AllocationMethod,
  PaidBy,
} from '../../generated/prisma/enums.js';

export enum ExpenseStatus {
  RECORDED = 'RECORDED',
  ARCHIVED = 'ARCHIVED',
}

export enum ExpenseCategoryKey {
  FUEL = 'FUEL',
  DEF = 'DEF',
  MAINTENANCE = 'MAINTENANCE',
  TOLLS = 'TOLLS',
  PARKING = 'PARKING',
  INSURANCE = 'INSURANCE',
  FACTORING = 'FACTORING',
  OTHER = 'OTHER',
}
