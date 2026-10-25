import { Driver, Load, LoadStop, Trip } from './domain';
import { Expense, FuelTransaction } from './models';
export type CreateLoadInput = Pick<Load, 'customerId' | 'rate' | 'loadNumber'> &
  Partial<Omit<Load, 'id' | 'companyId' | 'createdAt' | 'updatedAt'>>;
export type UpdateLoadInput = Partial<CreateLoadInput>;
export type CreateLoadStopInput = Omit<LoadStop, 'id' | 'loadId' | 'sequence'>;
export interface DispatchLoadInput {
  loadId: string;
  tripId: string;
}
export type CreateTripInput = Pick<Trip, 'truckId' | 'driverId'> &
  Partial<Omit<Trip, 'companyId' | 'createdAt' | 'updatedAt'>>;
export type CreateExpenseInput = Pick<Expense, 'amount' | 'date' | 'categoryId'> &
  Partial<Omit<Expense, 'id' | 'companyId'>>;
export type CreateFuelTransactionInput = Omit<
  FuelTransaction,
  'id' | 'companyId' | 'expenseId' | 'totalAmount'
> & { totalAmount?: number };
export type CreateDriverInput = Omit<
  Driver,
  'id' | 'companyId' | 'createdAt' | 'updatedAt' | 'initials'
>;
