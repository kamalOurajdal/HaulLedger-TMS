import { Component, inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, Subscription, take, finalize, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { compact } from '../../../shared/forms/input-values';
import { vendorsFormSections } from '../vendors.form-fields';
import { CreateVendorInput } from '../vendors.models';
import { VendorsService } from '../vendors.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-vendor-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-editor.html',
})
export class VendorForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<VendorForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    name: ['', Validators.required],
    type: this.fb.control<NonNullable<CreateVendorInput['type']> | ''>('', Validators.required),
    phone: [''],
    email: ['', Validators.email],
    address: [''],
    notes: [''],
  });
  readonly sections = vendorsFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly saveLabel = 'Save';
  readonly editing = this.dialogData.mode === FormMode.Edit;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  private readonly service = inject(VendorsService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      const vendor: CreateVendorInput = compact({
        name: value.name,
        type: value.type || undefined,
        phone: value.phone,
        email: value.email,
        address: value.address,
        notes: value.notes,
        status: 'ACTIVE',
      });
      if (this.editing)
        await firstValueFrom(
          this.service.update(this.recordId, vendor).pipe(takeUntilDestroyed(this.destroyRef)),
        );
      else
        await firstValueFrom(this.service.create(vendor).pipe(takeUntilDestroyed(this.destroyRef)));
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
            phone: record.phone ?? '',
            email: record.email ?? '',
            address: record.address ?? '',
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
