import { effect, untracked } from '@angular/core';
import { injectRecordContext } from '../../shared/utils/record-context';
export function bindRemoteFilters(read: () => Record<string, unknown>) {
  const context = injectRecordContext();
  let previous = '';
  return effect((cleanup) => {
    const query = Object.fromEntries(
      Object.entries(read()).filter(([, v]) => v !== '' && v !== null && v !== undefined),
    );
    const serialized = JSON.stringify(query);
    if (serialized === previous) return;
    const initial = previous === '';
    previous = serialized;
    if (initial && serialized === '{}') return;
    const timer = setTimeout(
      () => untracked(() => void context().repository.loadPage({ ...query, page: 1 })),
      350,
    );
    cleanup(() => clearTimeout(timer));
  });
}
