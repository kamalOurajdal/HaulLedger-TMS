import type { RecordState } from '../../domain/models/record-state';
import type { Driver } from '../drivers/drivers.models';
import type { DriverExpenseAdjustment } from '../expenses/expenses.models';
import type { Load } from '../loads/loads.models';
import type { PerDiemEntry } from '../per-diems/per-diems.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface DriverSettlement extends RecordState {
  id: string;
  companyId: string;
  settlementNumber: string;
  periodStart: string;
  periodEnd: string;
  grossPay: string;
  reimbursements: string;
  perDiem: string;
  bonuses: string;
  deductions: string;
  netPay: string;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  paidDate?: string | null;
  driverId: string;
  driver?: Driver;
  createdAt: string;
  updatedAt: string;
  perDiemEntry_settlement?: PerDiemEntry[];
  settlementLineItem_settlement?: SettlementLineItem[];
}

export type SettlementLineType =
  'LOAD_PAY' | 'REIMBURSEMENT' | 'DEDUCTION' | 'PER_DIEM' | 'BONUS' | 'ADVANCE' | 'OTHER';

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface SettlementLineItem {
  id: string;
  companyId: string;
  type: 'LOAD_PAY' | 'REIMBURSEMENT' | 'DEDUCTION' | 'PER_DIEM' | 'BONUS' | 'ADVANCE' | 'OTHER';
  description: string;
  amount: string;
  settlementId: string;
  settlement?: DriverSettlement;
  earningId?: string | null;
  loadId?: string | null;
  load?: Load | null;
  expenseAdjustmentId?: string | null;
  expenseAdjustment?: DriverExpenseAdjustment | null;
  perDiemId?: string | null;
  perDiem?: PerDiemEntry | null;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementPreview {
  lines: {
    requiresAmountConfirmation?: boolean;
    type: SettlementLineType;
    earningId?: string;
    loadId?: string;
    description: string;
    amount: string;
    expenseAdjustmentId?: string;
    perDiemId?: string;
  }[];
  totals: Record<string, string>;
  needsConfirmedPay: boolean;
}
export interface SettlementPreviewQuery {
  driverId: string;
  dateFrom: string;
  dateTo: string;
  bonus?: string;
  advance?: string;
  otherEarnings?: string;
}

/** Request body accepted by the settlements API. */
export interface SettlementLineInput {
  type: 'LOAD_PAY' | 'REIMBURSEMENT' | 'DEDUCTION' | 'PER_DIEM' | 'BONUS' | 'ADVANCE' | 'OTHER';
  earningId?: string | null;
  loadId?: string | null;
  expenseAdjustmentId?: string | null;
  perDiemId?: string | null;
  description: string;
  amount?: string | null;
}

/** Request body accepted by the settlements API. */
export interface CreateSettlementInput {
  driverId: string;
  periodStart: string;
  periodEnd: string;
  lines: SettlementLineInput[];
}

/** Request body accepted by the settlements API. */
export interface UpdateSettlementInput {
  periodStart?: string | null;
  periodEnd?: string | null;
  lines?: SettlementLineInput[] | null;
}
