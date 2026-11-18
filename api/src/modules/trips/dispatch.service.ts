import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { DispatchDto } from './trips.dto.js';
import { TripsService } from './trips.service.js';
import {
  assignLoadInTransaction,
  removeLoadInTransaction,
} from './dispatch-assignment.js';

@Injectable()
export class DispatchService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(TripsService) private readonly trips: TripsService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * Assign freight to an existing eligible trip or create its trip in one serializable transaction. Reject ambiguous requests, conflicting assignments, and protected financial dependencies.
   */
  dispatch(a: Actor, loadId: string, input: DispatchDto, reassign = false) {
    return this.db.transaction(async (tx) => {
      // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
      invariant(
        Boolean(input.tripId) !== Boolean(input.newTrip),
        ErrorCode.VALIDATION_ERROR,
        'Choose an existing trip or provide a new trip, but not both.',
        422,
      );
      if (input.newTrip) {
        if (reassign) {
          const previous = await tx.tripLoad.findMany({
            where: {
              companyId: a.companyId,
              loadId,
              status: { not: 'REMOVED' },
            },
          });
          // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
          invariant(
            previous.length === 1 &&
              ['ASSIGNED', 'DISPATCHED', 'IN_PROGRESS'].includes(
                previous[0].status,
              ),
            ErrorCode.INVALID_STATE,
            'Only a single open assignment can be reassigned.',
            422,
          );
          await removeLoadInTransaction(
            tx,
            a,
            this.audit,
            loadId,
            previous[0].tripId,
          );
        }
        const trip = await this.trips.createInTransaction(tx, a, {
          ...input.newTrip,
          loadIds: [...new Set([loadId, ...(input.newTrip.loadIds ?? [])])],
        });
        return found(
          await tx.tripLoad.findFirst({
            where: { companyId: a.companyId, tripId: trip.id, loadId },
          }),
          'Trip load',
        );
      }
      return assignLoadInTransaction(
        tx,
        a,
        this.audit,
        loadId,
        input.tripId!,
        reassign,
      );
    });
  }

  /**
   * Remove a specific load assignment atomically, checking the expected parent when supplied. Keep the Trip status and protected accounting history intact.
   */
  remove(a: Actor, loadId: string, expectedTripId?: string) {
    return this.db.transaction((tx) =>
      removeLoadInTransaction(tx, a, this.audit, loadId, expectedTripId),
    );
  }
}
