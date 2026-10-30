/** Server list query state, also used by scoped related lists. */
export interface TableSort {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filters?: string;
}
