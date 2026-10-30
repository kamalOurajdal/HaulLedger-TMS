import { TripLoadStatus } from './trips.enums.js';
import { executedTripWhere } from './trips.execution.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { retainedDocumentWhere } from '../documents/documents.retention.js';
import {
  retainedExpenseWhere,
  retainedFuelWhere,
} from '../expenses/expenses.retention.js';
import { retainedPerDiemWhere } from '../settlements/settlements.retention.js';

export const retainedTripWhere: Prisma.TripWhereInput = {
  OR: [
    { deletedAt: null },
    executedTripWhere,
    { tripLoad_trip: { some: { status: { not: TripLoadStatus.REMOVED } } } },
    { expense_trip: { some: retainedExpenseWhere } },
    { fuelTransaction_trip: { some: retainedFuelWhere } },
    { perDiemEntry_trip: { some: retainedPerDiemWhere } },
    { document_trip: { some: retainedDocumentWhere } },
  ],
};
