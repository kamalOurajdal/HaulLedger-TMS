import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact, decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { requestState } from '../../../shared/utils/request-state';
import { CreateCustomerInput } from '../customers.models';
import { CustomersService } from '../customers.service';
@Component({
  selector: 'app-customer-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class CustomerForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(CustomersService);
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
    const { s, n, date } = formValues(values);
    const customer: CreateCustomerInput = compact({
      name: s('name'),
      type: s('type') as CreateCustomerInput['type'],
      mcNumber: s('mcNumber'),
      dotNumber: s('dotNumber'),
      contactName: s('contactName'),
      phone: s('phone'),
      email: s('email'),
      billingAddress: s('billingAddress'),
      paymentTermsDays: n('paymentTermsDays'),
      creditLimit: decimalString(n('creditLimit')),
      status: (s('status') || 'ACTIVE') as CreateCustomerInput['status'],
      notes: s('notes'),
    });
    if (this.a.title() === 'Edit Customer')
      await firstValueFrom(
        this.service.update(this.a.context, customer).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
    else
      await firstValueFrom(
        this.service.create(customer).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
  }
}
