import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { requestState } from '../../../shared/utils/request-state';
import { CreateVendorInput } from '../vendors.models';
import { VendorsService } from '../vendors.service';
@Component({
  selector: 'app-vendor-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class VendorForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(VendorsService);
  private readonly recordState = this.a.title().startsWith('Edit ')
    ? toSignal(requestState(this.service.get(this.a.context)))
    : undefined;
  private readonly populate = effect(() => {
    const state = this.recordState?.();
    this.initializing.set(state?.loading ?? false);
    this.initializationError.set(state?.error ?? '');
    if (state?.value) this.populateRecord(state.value as unknown as Record<string, unknown>);
  });

  protected override async persist(values: ActionValues) {
    const { s, date } = formValues(values);
    const vendor: CreateVendorInput = compact({
      name: s('name'),
      type: s('type') as CreateVendorInput['type'],
      phone: s('phone'),
      email: s('email'),
      address: s('address'),
      notes: s('notes'),
      status: 'ACTIVE',
    });
    if (this.a.title() === 'Edit Vendor')
      await firstValueFrom(
        this.service.update(this.a.context, vendor).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
    else
      await firstValueFrom(
        this.service.create(vendor).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
  }
}
