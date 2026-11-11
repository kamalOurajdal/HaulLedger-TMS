import { Column } from '../../shared/components/data-table';
const equipmentDocumentColumns: Column[] = [
  { field: 'fileName', label: 'Document' },
  { field: 'type', label: 'Type' },
  { field: 'loadId', label: 'Load', type: 'load' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const documentsTableColumns: Record<string, Column[]> = {
  driver: [
    { field: 'type', label: 'Document type' },
    { field: 'fileName', label: 'File' },
    { field: 'status', label: 'Status', type: 'status' },
  ],
  truck: equipmentDocumentColumns,
  trailer: equipmentDocumentColumns,
};
