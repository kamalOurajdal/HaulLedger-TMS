import { Column } from '../../shared/components/data-table';
import { perDiemColumns } from '../../shared/components/domain-columns';
export const perDiemsTableColumns: Record<string, Column[]> = {
  driver: perDiemColumns.filter((column) => column.field !== 'driver'),
};
