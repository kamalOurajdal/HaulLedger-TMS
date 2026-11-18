import { ErrorCode } from '../common/domain/error-code.js';
import { found, invariant } from '../common/domain/domain-error.js';
import { CustomerStatus } from '../modules/customers/customers.enums.js';
import { VendorStatus } from '../modules/vendors/vendors.enums.js';
import { TripLoadStatus } from '../modules/trips/trips.enums.js';
import type { Transaction } from './prisma.service.js';
export interface References {
  customerId?: string | null;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  driverId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  categoryId?: string | null;
  documentId?: string | null;
  expenseId?: string | null;
  maintenanceRecordId?: string | null;
}
export async function validateReferences(
  tx: Transaction,
  companyId: string,
  refs: References,
  options: { existing?: References; allowInactive?: boolean } = {},
) {
  const checks: Promise<unknown>[] = [];
  if (refs.customerId)
    checks.push(
      tx.customer
        .findFirst({
          where: {
            id: refs.customerId,
            companyId,
            deletedAt: null,
            status:
              options.allowInactive ||
              refs.customerId === options.existing?.customerId
                ? undefined
                : CustomerStatus.ACTIVE,
          },
        })
        .then((v) => found(v, 'Customer')),
    );
  if (refs.vendorId)
    checks.push(
      tx.vendor
        .findFirst({
          where: {
            id: refs.vendorId,
            companyId,
            deletedAt: null,
            status:
              options.allowInactive ||
              refs.vendorId === options.existing?.vendorId
                ? undefined
                : VendorStatus.ACTIVE,
          },
        })
        .then((v) => found(v, 'Vendor')),
    );
  if (refs.truckId)
    checks.push(
      tx.truck
        .findFirst({ where: { id: refs.truckId, companyId, deletedAt: null } })
        .then((v) => found(v, 'Truck')),
    );
  if (refs.trailerId)
    checks.push(
      tx.trailer
        .findFirst({
          where: { id: refs.trailerId, companyId, deletedAt: null },
        })
        .then((v) => found(v, 'Trailer')),
    );
  if (refs.driverId)
    checks.push(
      tx.driver
        .findFirst({ where: { id: refs.driverId, companyId, deletedAt: null } })
        .then((v) => found(v, 'Driver')),
    );
  if (refs.loadId)
    checks.push(
      tx.load
        .findFirst({ where: { id: refs.loadId, companyId } })
        .then((v) => found(v, 'Load')),
    );
  if (refs.categoryId)
    checks.push(
      tx.expenseCategory
        .findFirst({
          where: {
            id: refs.categoryId,
            companyId,
            deletedAt: null,
            active:
              options.existing?.categoryId === refs.categoryId
                ? undefined
                : true,
          },
        })
        .then((v) => found(v, 'Category')),
    );
  if (refs.documentId)
    checks.push(
      tx.document
        .findFirst({
          where: { id: refs.documentId, companyId, deletedAt: null },
        })
        .then((v) => found(v, 'Document')),
    );
  if (refs.expenseId)
    checks.push(
      tx.expense
        .findFirst({
          where: {
            id: refs.expenseId,
            companyId,
            deletedAt: null,
          },
        })
        .then((v) => found(v, 'Expense')),
    );
  if (refs.maintenanceRecordId) {
    const maintenance = found(
      await tx.maintenanceRecord.findFirst({
        where: { companyId, id: refs.maintenanceRecordId, deletedAt: null },
      }),
      'Maintenance',
    );
    invariant(
      (refs.truckId ?? null) === maintenance.truckId &&
        (refs.trailerId ?? null) === maintenance.trailerId,
      ErrorCode.INVALID_ASSOCIATION,
      'Expense equipment must match its maintenance record.',
      422,
    );
  }
  if (refs.tripId) {
    const trip = found(
      await tx.trip.findFirst({
        where: { id: refs.tripId, companyId },
      }),
      'Trip',
    );
    for (const key of ['truckId', 'driverId', 'trailerId'] as const) {
      invariant(
        !refs[key] || refs[key] === trip[key],
        ErrorCode.INVALID_ASSOCIATION,
        `${key} must match the selected trip.`,
        422,
      );
    }
    if (refs.loadId)
      checks.push(
        tx.tripLoad
          .findFirst({
            where: {
              companyId,
              tripId: trip.id,
              loadId: refs.loadId,
              status: { not: TripLoadStatus.REMOVED },
            },
          })
          .then((v) => found(v, 'Trip load')),
      );
  }
  await Promise.all(checks);
}
