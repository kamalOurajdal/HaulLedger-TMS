import { Component, inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, Subscription, take, finalize, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { compact, decimalString, numberOrNull } from '../../../shared/forms/input-values';
import { customersFormSections } from '../customers.form-fields';
import { CreateCustomerInput, CustomerStatus } from '../customers.models';
import { CustomersService } from '../customers.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-customer-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-editor.html',
})
export class CustomerForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<CustomerForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    name: ['', Validators.required],
    type: this.fb.control<NonNullable<CreateCustomerInput['type']> | ''>('', Validators.required),
    mcNumber: [''],
    dotNumber: [''],
    contactName: [''],
    phone: [''],
    email: ['', Validators.email],
    billingAddress: [''],
    paymentTermsDays: this.fb.control<number | null>(0, [
      Validators.required,
      Validators.min(0.01),
    ]),
    creditLimit: this.fb.control<number | null>(0, Validators.min(0)),
    status: this.fb.control<NonNullable<CreateCustomerInput['status']> | ''>(''),
    notes: [''],
  });
  readonly sections = customersFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly saveLabel = 'Save';
  readonly editing = this.dialogData.mode === FormMode.Edit;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  private readonly service = inject(CustomersService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      const customer: CreateCustomerInput = compact({
        name: value.name,
        type: value.type || undefined,
        mcNumber: value.mcNumber,
        dotNumber: value.dotNumber,
        contactName: value.contactName,
        phone: value.phone,
        email: value.email,
        billingAddress: value.billingAddress,
        paymentTermsDays: value.paymentTermsDays ?? 0,
        creditLimit: decimalString(value.creditLimit ?? 0),
        status: value.status || CustomerStatus.ACTIVE,
        notes: value.notes,
      });
      if (this.editing)
        await firstValueFrom(
          this.service.update(this.recordId, customer).pipe(takeUntilDestroyed(this.destroyRef)),
        );
      else
        await firstValueFrom(
          this.service.create(customer).pipe(takeUntilDestroyed(this.destroyRef)),
        );
    }, 'Record saved.');
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode !== FormMode.Create) this.load();
    else if (this.dialogData.values) this.form.patchValue(this.dialogData.values);
  }

  load(): void {
    if (!this.recordId) {
      this.initializationError.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.service
      .get(this.recordId)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The record was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (!record) {
            this.initializationError.set('The record was not found.');
            return;
          }
          if (this.form.dirty) {
            this.initializationError.set(
              'The record could not be applied because the form has unsaved changes. Reopen it to try again.',
            );
            return;
          }
          this.form.reset({
            name: record.name ?? '',
            type: record.type ?? '',
            mcNumber: record.mcNumber ?? '',
            dotNumber: record.dotNumber ?? '',
            contactName: record.contactName ?? '',
            phone: record.phone ?? '',
            email: record.email ?? '',
            billingAddress: record.billingAddress ?? '',
            paymentTermsDays: numberOrNull(record.paymentTermsDays),
            creditLimit: numberOrNull(record.creditLimit),
            status: record.status ?? '',
            notes: record.notes ?? '',
          });
        },
        error: (error: unknown) => {
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the record.',
          );
        },
      });
  }
}
