import { ApiRecord } from '../../data-access/http/api-types';

export function recordLabel(row: ApiRecord | string | null | undefined): string {
  if (typeof row === 'string') return row;
  return (
    row?.['name'] ??
    row?.['unitNumber'] ??
    row?.['loadNumber'] ??
    row?.['tripNumber'] ??
    row?.['invoiceNumber'] ??
    (row?.['firstName'] ? [row['firstName'], row['lastName']].join(' ') : '—')
  );
}
