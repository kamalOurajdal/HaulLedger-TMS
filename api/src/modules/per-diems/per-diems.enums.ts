// Reuse the database enums so API validation and persisted values stay aligned.
export {
  PerDiemDayType,
  PerDiemPolicyMode,
  PerDiemPolicySource,
  PerDiemStatus,
} from '../../generated/prisma/enums.js';

export enum SuggestionReason {
  DISABLED = 'DISABLED',
  MISSING_ACTUAL_DATES = 'MISSING_ACTUAL_DATES',
  NO_OVERNIGHT_TRAVEL = 'NO_OVERNIGHT_TRAVEL',
  ZERO_POLICY_AMOUNT = 'ZERO_POLICY_AMOUNT',
  AUTO_SUGGEST_DISABLED = 'AUTO_SUGGEST_DISABLED',
  TRIP_NOT_COMPLETED = 'TRIP_NOT_COMPLETED',
}
export enum PerDiemAction {
  APPROVE = 'approve',
  REJECT = 'reject',
  REVISE = 'revise',
}
