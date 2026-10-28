import { found, invariant } from '../common/domain/domain-error.js';
import { EntityStatus } from '../common/domain/entity-status.js';
import { TripLoadStatus } from '../modules/trips/trips.enums.js';
import type { Transaction } from './prisma.service.js';
export interface References {
  customerId?: string;
  vendorId?: string;
  truckId?: string;
  trailerId?: string;
  driverId?: string;
  tripId?: string;
  loadId?: string;
  categoryId?: string;
  documentId?: string;
  expenseId?: string;
}
export async function validateReferences(
  tx: Transaction,
  companyId: string,
  refs: References,
) {
  const checks: Promise<unknown>[] = [];
  if (refs.customerId)
    checks.push(
      tx.customer
        .findFirst({
          where: {
            id: refs.customerId,
            companyId,
            status: EntityStatus.ACTIVE,
          },
        })
        .then((v) => found(v, 'Customer')),
    );
  if (refs.vendorId)
    checks.push(
      tx.vendor
        .findFirst({
          where: { id: refs.vendorId, companyId, status: EntityStatus.ACTIVE },
        })
        .then((v) => found(v, 'Vendor')),
    );
  if (refs.truckId)
    checks.push(
      tx.truck
        .findFirst({ where: { id: refs.truckId, companyId } })
        .then((v) => found(v, 'Truck')),
    );
  if (refs.trailerId)
    checks.push(
      tx.trailer
        .findFirst({ where: { id: refs.trailerId, companyId } })
        .then((v) => found(v, 'Trailer')),
    );
  if (refs.driverId)
    checks.push(
      tx.driver
        .findFirst({ where: { id: refs.driverId, companyId } })
        .then((v) => found(v, 'Driver')),
    );
  if (refs.loadId)
    checks.push(
      tx.load
        .findFirst({ where: { id: refs.loadId, companyId, deletedAt: null } })
        .then((v) => found(v, 'Load')),
    );
  if (refs.categoryId)
    checks.push(
      tx.expenseCategory
        .findFirst({ where: { id: refs.categoryId, companyId, active: true } })
        .then((v) => found(v, 'Category')),
    );
  if (refs.documentId)
    checks.push(
      tx.document
        .findFirst({ where: { id: refs.documentId, companyId } })
        .then((v) => found(v, 'Document')),
    );
  if (refs.expenseId)
    checks.push(
      tx.expense
        .findFirst({
          where: { id: refs.expenseId, companyId, deletedAt: null },
        })
        .then((v) => found(v, 'Expense')),
    );
  if (refs.tripId) {
    const trip = found(
      await tx.trip.findFirst({ where: { id: refs.tripId, companyId } }),
      'Trip',
    );
    for (const key of ['truckId', 'driverId', 'trailerId'] as const) {
      invariant(
        !refs[key] || refs[key] === trip[key],
        'INVALID_ASSOCIATION',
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
