import { Column } from '../../shared/components/data-table';
import { expenseColumns } from '../../shared/components/domain-columns';
export const expensesTableColumns: Record<string, Column[]> = {
  driver: [
    ...expenseColumns.filter((column) =>
      ['date', 'category', 'vendor', 'trip', 'amount', 'paidBy'].includes(column.field),
    ),
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    {
      field: 'adjustment',
      label: 'Driver adjustment',
      valueGetter: (expense) => {
        const adjustment = expense.driverExpenseAdjustment_expense?.find(
          (a: { type: string }) => a.type !== 'NONE',
        );
        return adjustment?.type === 'REIMBURSE'
          ? `Reimburse ${adjustment.percentage}%`
          : adjustment?.type === 'DEDUCT'
            ? `Deduct ${adjustment.percentage}%`
            : 'No adjustment';
      },
    },
    expenseColumns.find((column) => column.field === 'status')!,
  ],
};
