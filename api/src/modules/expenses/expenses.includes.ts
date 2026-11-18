import { expenseLifecycleInclude } from './expenses.lifecycle.js';
import { Prisma } from '../../generated/prisma/client.js';
export const expenseInclude = {
  category: true,
  vendor: true,
  truck: true,
  trailer: true,
  driver: true,
  trip: true,
  load: true,
  ...expenseLifecycleInclude,
} satisfies Prisma.ExpenseInclude;
