import { inject } from '@angular/core';
import { DynamicDialogConfig } from 'primeng/dynamicdialog';

export type DialogFormValues = Record<string, string | number | boolean>;

export function injectDialogFormContext() {
  const config = inject(DynamicDialogConfig, { optional: true });
  const data = config?.data as { context?: string; values?: DialogFormValues } | undefined;

  return {
    title: String(config?.header ?? ''),
    context: data?.context ?? '',
    values: data?.values ?? {},
  };
}
