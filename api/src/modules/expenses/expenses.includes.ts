import { Prisma } from '../../generated/prisma/client.js';
export const expenseInclude = {
  category: true,
  vendor: true,
  truck: true,
  trailer: true,
  driver: true,
  trip: true,
  fuelTransaction_expense: true,
  maintenanceRecord_expense: true,
  document_expense: true,
  driverExpenseAdjustment_expense: true,
} satisfies Prisma.ExpenseInclude;
