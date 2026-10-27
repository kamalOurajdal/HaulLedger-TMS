import { AllocationMethod } from '../../features/expenses/expenses.models';
export const ALLOCATION_OPTIONS: { value: AllocationMethod; label: string }[] = [
  { value: 'ATTRIBUTABLE_MILES', label: 'Attributable Miles' },
  { value: 'LOADED_MILES', label: 'Loaded Miles' },
  { value: 'REVENUE', label: 'Revenue' },
  { value: 'EQUAL', label: 'Equal' },
  { value: 'MANUAL', label: 'Manual' },
  { value: 'NONE', label: 'No Allocation' },
];
export type StatusTone = 'danger' | 'warning' | 'success' | 'info' | 'neutral';
export interface StatusMetadata {
  label: string;
  tone: StatusTone;
}
const tones: Record<StatusTone, string[]> = {
  danger: ['OVERDUE', 'MISSING', 'EXPIRED', 'LOSS', 'OUT_OF_SERVICE', 'NEEDS_ATTENTION'],
  warning: [
    'DRAFT',
    'PENDING',
    'PARTIALLY_PAID',
    'PARTIALLY_SETTLED',
    'NEEDS_REVIEW',
    'DUE_SOON',
    'MAINTENANCE',
    'EXPIRING_SOON',
    'ON_LEAVE',
    'ON_HOLD',
    'IN_PREPARATION',
    'REVERSED',
  ],
  success: [
    'PAID',
    'DELIVERED',
    'APPROVED',
    'PROCESSED',
    'AVAILABLE',
    'COMPLETED',
    'CONNECTED',
    'VALID',
    'CONFIRMED',
    'SETTLED',
    'REVIEWED',
    'RECORDED',
    'VERIFIED',
    'INVOICED',
  ],
  info: [
    'SUGGESTED',
    'DISPATCHED',
    'PICKED_UP',
    'IN_TRANSIT',
    'IN_PROGRESS',
    'SENT',
    'LOADED',
    'ACTIVE',
    'ASSIGNED',
    'UPLOADED',
    'NEW',
    'PROCESSING',
  ],
  neutral: [
    'REJECTED',
    'INACTIVE',
    'CANCELLED',
    'VOID',
    'REMOVED',
    'PLANNED',
    'EMPTY',
    'SCHEDULED',
    'ARCHIVED',
    'IGNORED',
  ],
};
export const STATUS_CONFIG: Record<string, StatusMetadata> = Object.fromEntries(
  Object.entries(tones).flatMap(([tone, values]) =>
    values.map((value) => [
      value,
      {
        label: value
          .toLowerCase()
          .replaceAll('_', ' ')
          .replace(/(^|\s)\S/g, (c) => c.toUpperCase()),
        tone: tone as StatusTone,
      },
    ]),
  ),
);
export function statusMetadata(value: string): StatusMetadata {
  return (
    STATUS_CONFIG[value?.toUpperCase().replaceAll(' ', '_')] || { label: value, tone: 'neutral' }
  );
}
