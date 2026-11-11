import { Column } from '../../shared/components/data-table';
export const settlementsTableColumns: Record<string, Column[]> = {
  driver: [
    {
      field: 'settlementNumber',
      idField: 'id',
      label: 'Settlement #',
      type: 'link',
      route: '/settlements',
    },
    { field: 'period', label: 'Period' },
    { field: 'grossPay', label: 'Gross pay', type: 'money' },
    { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
    { field: 'perDiem', label: 'Per diem', type: 'money' },
    { field: 'deductions', label: 'Deductions', type: 'money' },
    { field: 'netPay', label: 'Net pay', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'paidDate', label: 'Paid date', type: 'date' },
  ],
};
