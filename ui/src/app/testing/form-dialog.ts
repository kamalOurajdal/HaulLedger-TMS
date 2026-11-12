import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { Subject } from 'rxjs';
import { FormDialogData } from '../shared/forms/form-dialog-data';

export function provideFormDialog(withRef = true): Provider[] {
  return [
    { provide: DynamicDialogConfig, useFactory: () => new DynamicDialogConfig() },
    { provide: DialogService, useValue: { open: vi.fn(() => null) } },
    ...(withRef
      ? [
          {
            provide: DynamicDialogRef,
            useFactory: () => {
              const onClose = new Subject<unknown>();
              return { onClose, close: vi.fn((result?: unknown) => onClose.next(result)) };
            },
          },
        ]
      : []),
  ];
}

export function configureFormDialog<T extends object>(
  data: FormDialogData<T> | { loadId: string } | { tripId: string },
) {
  TestBed.inject(DynamicDialogConfig).data = data;
}
