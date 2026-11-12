import { inject } from '@angular/core';
import { DynamicDialogConfig } from 'primeng/dynamicdialog';

export enum FormMode {
  Create = 'create',
  Edit = 'edit',
  Duplicate = 'duplicate',
}

export interface FormDialogData<T extends object = Record<string, unknown>> {
  mode: FormMode;
  recordId?: string;
  values?: Partial<T>;
}

export function injectFormDialogData<T extends object>(): FormDialogData<T> {
  return (
    inject(DynamicDialogConfig<FormDialogData<T>>, { optional: true })?.data ?? {
      mode: FormMode.Create,
    }
  );
}
