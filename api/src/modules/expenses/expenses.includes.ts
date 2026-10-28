import { Prisma } from '../../generated/prisma/client.js';
import { loadInclude, loadNumber } from '../loads/loads.includes.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
export const expenseInclude = {
  category: true,
  vendor: true,
  truck: true,
  trailer: true,
  driver: true,
  load: { include: loadInclude },
  trip: {
    include: {
      tripLoad_trip: {
        where: { status: { not: TripLoadStatus.REMOVED } },
        include: { load: loadNumber },
      },
    },
  },
  expenseAllocation_expense: true,
  driverExpenseAdjustment_expense: true,
} satisfies Prisma.ExpenseInclude;
