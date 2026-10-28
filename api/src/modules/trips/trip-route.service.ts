import { Injectable } from '@nestjs/common';
import { invariant } from '../../common/domain/domain-error.js';
import {
  buildSegments,
  validateStopSequence,
} from '../../common/domain/route.js';
import type { Transaction } from '../../database/prisma.service.js';
import { MileageSource, TripLoadStatus, TripStopType } from './trips.enums.js';
@Injectable()
export class TripRouteService {
  async requirements(tx: Transaction, companyId: string, tripId: string) {
    const links = await tx.tripLoad.findMany({
      where: { companyId, tripId, status: { not: TripLoadStatus.REMOVED } },
      orderBy: { sequence: 'asc' },
      include: {
        load: { include: { loadStop_load: { orderBy: { sequence: 'asc' } } } },
      },
    });
    return links.flatMap((link) => link.load.loadStop_load);
  }
  async sync(tx: Transaction, companyId: string, tripId: string) {
    const requirements = await this.requirements(tx, companyId, tripId);
    const existing = await tx.tripStop.findMany({
      where: { companyId, tripId },
      orderBy: { plannedSequence: 'asc' },
    });
    const retained = existing.filter(
      (s) => !s.loadStopId || requirements.some((r) => r.id === s.loadStopId),
    );
    const end = retained.find((s) => s.type === TripStopType.TRIP_END);
    const order = retained.filter((s) => s.type !== TripStopType.TRIP_END);
    for (const stop of requirements) {
      if (!retained.some((s) => s.loadStopId === stop.id))
        order.push(
          await tx.tripStop.create({
            data: {
              companyId,
              tripId,
              loadStopId: stop.id,
              type: TripStopType.LOAD_STOP,
              plannedSequence: 0,
              location: `${stop.city}, ${stop.state}`,
              plannedArrival: stop.appointmentStart,
            },
          }),
        );
    }
    if (end) order.push(end);
    const removed = existing.filter(
      (s) => !retained.some((r) => r.id === s.id),
    );
    // Segments are rebuilt first so removed route stops cannot leave dangling endpoints.
    await this.rebuild(tx, companyId, tripId, order, requirements);
    if (removed.length)
      await tx.tripStop.deleteMany({
        where: { companyId, tripId, id: { in: removed.map((s) => s.id) } },
      });
    for (const [i, stop] of order.entries())
      await tx.tripStop.update({
        where: { companyId_id: { companyId, id: stop.id } },
        data: { plannedSequence: i + 1 },
      });
  }
  async reorder(
    tx: Transaction,
    companyId: string,
    tripId: string,
    ids: string[],
  ) {
    const stops = await tx.tripStop.findMany({
      where: { companyId, tripId },
      orderBy: { plannedSequence: 'asc' },
    });
    invariant(
      ids.length === stops.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => stops.some((s) => s.id === id)),
      'INVALID_STOP_SEQUENCE',
      'Provide each trip stop exactly once.',
      422,
    );
    const ordered = ids.map((id) => stops.find((s) => s.id === id)!);
    invariant(
      ordered[0]?.type === TripStopType.TRIP_START &&
        (!stops.some((s) => s.type === TripStopType.TRIP_END) ||
          ordered.at(-1)?.type === TripStopType.TRIP_END),
      'INVALID_STOP_SEQUENCE',
      'Trip start and end must stay at the route boundaries.',
      422,
    );
    const requirements = await this.requirements(tx, companyId, tripId);
    validateStopSequence(ordered, requirements);
    for (const [i, stop] of ordered.entries())
      await tx.tripStop.update({
        where: { companyId_id: { companyId, id: stop.id } },
        data: { plannedSequence: i + 1 },
      });
    await this.rebuild(tx, companyId, tripId, ordered, requirements);
  }
  private async rebuild(
    tx: Transaction,
    companyId: string,
    tripId: string,
    stops: Awaited<ReturnType<Transaction['tripStop']['findMany']>>,
    requirements: Awaited<ReturnType<Transaction['loadStop']['findMany']>>,
  ) {
    const previous = await tx.tripSegment.findMany({
      where: { companyId, tripId },
    });
    const built = buildSegments(stops, requirements);
    await tx.tripSegmentLoad.deleteMany({
      where: { companyId, tripSegment: { tripId, companyId } },
    });
    await tx.tripSegment.deleteMany({ where: { companyId, tripId } });
    for (const segment of built) {
      const old = previous.find(
        (p) =>
          p.fromTripStopId === segment.fromTripStopId &&
          p.toTripStopId === segment.toTripStopId,
      );
      const { loadIds, ...values } = segment;
      const row = await tx.tripSegment.create({
        data: {
          ...values,
          companyId,
          tripId,
          plannedMiles: old?.plannedMiles ?? 0,
          actualMiles: old?.actualMiles,
          plannedMilesSource:
            old?.plannedMilesSource ?? MileageSource.ROUTE_ESTIMATE,
          actualMilesSource: old?.actualMilesSource,
        },
      });
      if (loadIds.length)
        await tx.tripSegmentLoad.createMany({
          data: loadIds.map((loadId) => ({
            companyId,
            loadId,
            tripSegmentId: row.id,
          })),
        });
    }
  }
}
