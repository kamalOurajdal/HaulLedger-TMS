import { provideFormDialog } from '../../testing/form-dialog';
import { configureFormDialog } from '../../testing/form-dialog';
import { FormMode } from './form-dialog-data';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, Subject } from 'rxjs';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { TruckForm } from '../../features/trucks/truck-form/truck-form';

it('renders loading, failure, retry, hydrated fields, and cancel with the actual form template', async () => {
  window.matchMedia ??= () => ({
    matches: false,
    media: '',
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return true;
    },
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const pending = new Subject<object>();
  const get = vi.fn().mockReturnValue(pending);
  TestBed.configureTestingModule({
    providers: [
      ...provideFormDialog(true),
      providePrimeNG({ unstyled: true }),
      ConfirmationService,
      MessageService,
      { provide: ApiClient, useValue: { get } },
    ],
  });
  const actions = TestBed.inject(ActionsService);
  await configureFormDialog({ mode: FormMode.Edit, recordId: 'truck-1' });
  const fixture = TestBed.createComponent(TruckForm);
  const host: HTMLElement = fixture.nativeElement;
  fixture.detectChanges();
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Loading');
  expect(host.querySelector('app-form-shell')).not.toBeNull();
  pending.error(new Error('Truck unavailable'));
  fixture.detectChanges();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Truck unavailable');
  get.mockReturnValue(of({ data: { id: 'truck-1', unitNumber: 'T01', status: 'AVAILABLE' } }));
  const retry = Array.from(host.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === 'Retry',
  );
  expect(retry).toBeDefined();
  retry!.click();
  fixture.detectChanges();
  expect(get).toHaveBeenCalledTimes(2);
  expect(host.querySelector('app-form-shell')).not.toBeNull();
  expect(host.querySelector<HTMLInputElement>('#form-unitNumber')?.value).toBe('T01');
  const cancel = Array.from(host.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === 'Cancel',
  );
  cancel!.click();
  expect(actions.dialogOpen()).toBe(false);
  fixture.destroy();
  expect(actions.hasUnsavedChanges()).toBe(false);
});
