import { Prisma } from '../../generated/prisma/client.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import { tripAssets } from '../trips/trips.includes.js';

export const loadInclude = {
  customer: true,
  invoiceLineItem_load: {
    where: { invoice: { deletedAt: null, status: { not: 'VOID' } } },
    select: { id: true },
  },
  loadStop_load: { orderBy: { sequence: 'asc' } },
  tripLoad_load: {
    orderBy: [{ dispatchedAt: 'desc' }, { id: 'desc' }],
    where: { status: { not: TripLoadStatus.REMOVED } },
    include: { trip: { include: tripAssets } },
  },
} satisfies Prisma.LoadInclude;

export const loadNumber = {
  select: { id: true, loadNumber: true },
} satisfies Prisma.LoadDefaultArgs;
