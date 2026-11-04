import { ErrorCode } from '../../common/domain/error-code.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal } from '../../common/domain/money.js';
import type { AuditService } from '../../database/audit.service.js';
import type { Transaction } from '../../database/prisma.service.js';
import type {
  MaintenanceRecord,
  Prisma,
} from '../../generated/prisma/client.js';
import type { Actor } from '../auth/actor.js';
import {
  MaintenanceScheduleStatus,
  MaintenanceIntervalUnit,
} from './maintenance.enums.js';
import { nextServiceDate, validateInterval } from './maintenance-interval.js';

type ScheduleInput = {
  scheduleEnabled?: boolean;
  scheduleId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  serviceType: string;
  serviceDate: Date;
  odometer?: string | Prisma.Decimal | null;
  nextDueMiles?: string | Prisma.Decimal | null;
  nextDueDate?: Date | null;
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit?: MaintenanceIntervalUnit;
};

const mileage = (value: ScheduleInput['nextDueMiles']) =>
  value == null ? null : decimal(value).toString();
const day = (value: Date | null | undefined) =>
  value?.toISOString().slice(0, 10) ?? null;

// Called inside the same transaction as the service record and its expenses.
export async function syncMaintenanceSchedule(
  tx: Transaction,
  audit: AuditService,
  actor: Actor,
  input: ScheduleInput,
  previous?: MaintenanceRecord,
) {
  if (input.scheduleEnabled === false) {
    input = {
      ...input,
      nextDueMiles: null,
      nextDueDate: null,
      intervalMiles: null,
      intervalValue: null,
    };
    if (!input.scheduleId)
      return {
        nextDueMiles: null,
        nextDueDate: null,
        intervalMiles: null,
        intervalValue: null,
      };
  }
  const scheduleId = input.scheduleId;
  if (
    previous?.scheduleId &&
    previous.serviceType === input.serviceType &&
    previous.truckId === (input.truckId ?? null) &&
    previous.trailerId === (input.trailerId ?? null) &&
    mileage(previous.nextDueMiles) === mileage(input.nextDueMiles) &&
    day(previous.nextDueDate) === day(input.nextDueDate) &&
    previous.intervalMiles === (input.intervalMiles ?? null) &&
    previous.intervalValue === (input.intervalValue ?? null) &&
    (previous.intervalUnit ?? MaintenanceIntervalUnit.DAYS) ===
      (input.intervalUnit ?? MaintenanceIntervalUnit.DAYS)
  )
    return {};

  const schedule = scheduleId
    ? found(
        await tx.maintenanceSchedule.findFirst({
          where: { companyId: actor.companyId, id: scheduleId },
        }),
        'Maintenance schedule',
      )
    : null;
  if (schedule) {
    if (schedule.deletedAt && previous && input.scheduleEnabled === false)
      return {
        nextDueMiles: null,
        nextDueDate: null,
        intervalMiles: null,
        intervalValue: null,
      };
    invariant(
      !schedule.deletedAt,
      ErrorCode.NOT_FOUND,
      'Maintenance schedule was deleted.',
      404,
    );
    invariant(
      previous || schedule.status === MaintenanceScheduleStatus.ACTIVE,
      ErrorCode.INVALID_STATE,
      'This maintenance schedule is inactive.',
    );
    invariant(
      schedule.truckId === (input.truckId ?? null) &&
        schedule.trailerId === (input.trailerId ?? null),
      ErrorCode.INVALID_ASSOCIATION,
      'The equipment must match the selected maintenance schedule.',
      422,
    );
    const latest = await tx.maintenanceRecord.findFirst({
      where: { companyId: actor.companyId, scheduleId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    invariant(
      !previous || !latest || latest.id === previous.id,
      ErrorCode.INVALID_STATE,
      'A newer service has updated this schedule. Change the reminder on the latest service record.',
    );
    invariant(
      previous ||
        !latest ||
        day(input.serviceDate)! >= day(latest.serviceDate)!,
      ErrorCode.VALIDATION_ERROR,
      'The service date cannot precede the latest service for this schedule.',
      422,
    );
  }

  const intervalMiles =
    input.intervalMiles !== undefined
      ? input.intervalMiles
      : (schedule?.intervalMiles ?? null);
  const intervalValue =
    input.intervalValue !== undefined
      ? input.intervalValue
      : (schedule?.intervalValue ?? null);
  const intervalUnit =
    input.intervalUnit ??
    schedule?.intervalUnit ??
    MaintenanceIntervalUnit.DAYS;
  validateInterval(intervalValue, intervalUnit);
  let nextDueMiles =
    input.nextDueMiles == null ? null : decimal(input.nextDueMiles);
  let nextDueDate = input.nextDueDate ?? null;
  if (!previous || !schedule) {
    if (input.nextDueMiles == null && intervalMiles) {
      invariant(
        input.odometer != null,
        ErrorCode.VALIDATION_ERROR,
        'Enter the service odometer or an explicit next due mileage for a mileage interval.',
        422,
      );
      nextDueMiles = decimal(input.odometer).add(intervalMiles);
    }
    if (input.nextDueDate == null && intervalValue) {
      nextDueDate = nextServiceDate(
        input.serviceDate,
        intervalValue,
        intervalUnit,
      );
    }
  }
  const hasDue = nextDueMiles != null || nextDueDate != null;
  if (!schedule && !hasDue && !intervalMiles && !intervalValue) {
    invariant(
      !input.scheduleEnabled,
      ErrorCode.VALIDATION_ERROR,
      'Add a due target or repeat interval to schedule the next service.',
      422,
    );
    return {};
  }
  invariant(
    hasDue || !!schedule,
    ErrorCode.VALIDATION_ERROR,
    'Enter a next due mileage or date to create a maintenance schedule.',
    422,
  );

  const values = {
    serviceType: input.serviceType,
    truckId: input.truckId ?? null,
    trailerId: input.trailerId ?? null,
    intervalMiles,
    intervalValue,
    intervalUnit,
    nextDueMileage: nextDueMiles,
    nextDueDate,
    status: hasDue
      ? MaintenanceScheduleStatus.ACTIVE
      : MaintenanceScheduleStatus.INACTIVE,
  };
  const saved = schedule
    ? await tx.maintenanceSchedule.update({
        where: {
          companyId_id: { companyId: actor.companyId, id: schedule.id },
        },
        data: values,
      })
    : await tx.maintenanceSchedule.create({
        data: { ...values, companyId: actor.companyId },
      });
  await audit.write(
    tx,
    actor,
    'MaintenanceSchedule',
    saved.id,
    schedule ? 'UPDATE' : 'CREATE',
    {
      newValue: {
        nextDueMileage: nextDueMiles?.toString() ?? null,
        nextDueDate: nextDueDate?.toISOString() ?? null,
        intervalMiles,
        intervalValue,
        intervalUnit,
        status: values.status,
      },
    },
  );
  return {
    scheduleId: saved.id,
    intervalMiles,
    intervalValue,
    intervalUnit,
    nextDueMiles,
    nextDueDate,
  };
}
