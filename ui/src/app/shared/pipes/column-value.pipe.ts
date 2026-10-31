import { Pipe, PipeTransform } from '@angular/core';
import { Column } from '../components/data-table';

@Pipe({
  name: 'columnValue',
  standalone: true,
})
export class ColumnValuePipe implements PipeTransform {
  transform(row: any, column: Column | string | null | undefined): any {
    if (row == null || !column) return null;

    if (typeof column !== 'string' && typeof column.valueGetter === 'function') {
      return column.valueGetter(row);
    }

    const field = typeof column === 'string' ? column : column.field;
    if (!field?.trim()) return null;

    return field.split('.').reduce((value, key) => value?.[key], row);
  }
}
