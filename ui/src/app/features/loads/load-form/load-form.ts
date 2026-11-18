import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { TagModule, TagSeverity } from 'primeng/tag';
import {
  finalize,
  firstValueFrom,
  map,
  skip,
  Subscription,
  take,
  takeUntil,
  throwIfEmpty,
} from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { EQUIPMENT_TYPES, LOAD_STOP_TYPES } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { dateTime, iso } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { CustomersService } from '../../customers/customers.service';
import { EquipmentType } from '../../trailers/trailers.models';
import { Load, LoadStatus, LoadStop, LoadStopType } from '../loads.models';
import { LoadsService } from '../loads.service';

export type LoadFormValues = Omit<Partial<Load>, 'rate' | 'weightLb' | 'estimatedRouteMiles'> & {
  rate?: number | string;
  weightLb?: number | string | null;
  estimatedRouteMiles?: number | string | null;
  sourceInboxId?: string;
};

@Component({
  selector: 'app-load-form',
  providers: [FormWorkflow],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    FormFields,
    FormShell,
    AccordionModule,
    TagModule,
  ],
  templateUrl: './load-form.html',
})
export class LoadForm {
  // --- INJECTIONS ---
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<LoadFormValues>();
  readonly recordId = this.dialogData.recordId ?? '';
  readonly loadService = inject(LoadsService);
  readonly authStore = inject(AuthStore);
  readonly wizard = inject(FormWorkflow);

  private readonly destroyRef = inject(DestroyRef);
  private readonly customersService = inject(CustomersService);
  private readonly fb = inject(FormBuilder).nonNullable;

  // --- INPUTS & COMPUTED STATE ---
  readonly isDuplicateMode = this.dialogData.mode === FormMode.Duplicate;
  readonly isEditMode = this.dialogData.mode === FormMode.Edit;

  // --- COMPONENT STATE ---
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;
  private original?: Load;

  // --- DATA SOURCES ---
  private readonly companyChanges = toObservable(this.authStore.company);

  readonly customersOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.customersService
      .list({ search, page, pageSize })
      .pipe(takeUntil(this.companyChanges.pipe(skip(1))));

  readonly stopTypeSeverities: Record<string, TagSeverity> = {
    [LoadStopType.PICKUP]: 'success',
    [LoadStopType.DELIVERY]: 'info',
    [LoadStopType.STOP]: 'secondary',
  };

  // --- FORM DEFINITION ---
  readonly form = this.fb.group({
    status: this.fb.control<LoadStatus>(LoadStatus.AVAILABLE, Validators.required),
    deliveredAt: this.fb.control<Date | null>(null),
    customerId: ['', Validators.required],
    customerLoadNumber: [''],
    poNumber: [''],
    rate: [0, [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    commodity: [''],
    weightLb: [0, Validators.min(0)],
    equipmentRequired: [EquipmentType.DRY_VAN],
    estimatedRouteMiles: [0, Validators.min(0)],
    notes: [''],
    stops: this.fb.array([
      this.stopForm({ type: LoadStopType.PICKUP }),
      this.stopForm({ type: LoadStopType.DELIVERY }),
    ]),
  });

  readonly sections: FormSection[] = [
    {
      label: 'Load Details',
      fields: [
        {
          key: 'status',
          label: 'Status',
          type: FieldType.Select,
          required: true,
          options: options(
            Object.values(LoadStatus).filter(
              (s) => ![LoadStatus.INVOICED, LoadStatus.PAID].includes(s),
            ),
          ),
          hint: 'Delivery does not require a Trip. Invoiced and Paid are controlled by financial records.',
        },
        {
          key: 'deliveredAt',
          label: 'Delivery date',
          type: FieldType.Datetime,
          hint: 'Recorded automatically when marked delivered if left blank.',
        },
        {
          key: 'customerId',
          label: 'Customer',
          type: FieldType.Select,
          required: true,
          loadOption: (value) => this.customersService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.customersOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
        },
        { key: 'customerLoadNumber', label: 'Customer load #' },
        { key: 'poNumber', label: 'PO #' },
        {
          key: 'rate',
          label: 'Rate ($)',
          type: FieldType.Number,
          required: true,
          min: 0.01,
        },
        {
          key: 'estimatedRouteMiles',
          label: 'Estimated route miles',
          type: FieldType.Number,
          min: 0,
        },
        { key: 'commodity', label: 'Commodity' },
        {
          key: 'weightLb',
          label: 'Weight (lb)',
          type: FieldType.Number,
          min: 0,
        },
        {
          key: 'equipmentRequired',
          label: 'Equipment',
          type: FieldType.Select,
          options: options(
            EQUIPMENT_TYPES.map((type) => ({ value: type.value, label: type.label })),
          ),
        },
        { key: 'notes', label: 'Notes', type: FieldType.Textarea },
      ],
    },
    {
      label: 'Stops',
      fields: [],
      extraControls: ['stops'],
    },
  ];

  readonly stopFields: FormField[] = [
    {
      key: 'type',
      label: 'Stop type',
      type: FieldType.Select,
      required: true,
      options: options([...LOAD_STOP_TYPES]),
    },
    { key: 'facilityName', label: 'Facility' },
    { key: 'address', label: 'Address' },
    { key: 'city', label: 'City', required: true },
    { key: 'state', label: 'State (two letters)', required: true },
    { key: 'zip', label: 'ZIP' },
    { key: 'appointmentStart', label: 'Appointment start', type: FieldType.Datetime },
    { key: 'appointmentEnd', label: 'Appointment end', type: FieldType.Datetime },
    { key: 'contactName', label: 'Contact name' },
    { key: 'contactPhone', label: 'Phone' },
    { key: 'referenceNumber', label: 'Reference #' },
    { key: 'notes', label: 'Stop notes', type: FieldType.Textarea },
  ];

  // --- LIFECYCLE ---
  constructor() {
    this.wizard.init(this.form, this.sections);

    if (this.dialogData.mode === FormMode.Create) {
      const initialData = this.dialogData.values;
      if (initialData) {
        this.applyData(initialData);
      }
      return;
    }

    if (!this.recordId) {
      this.initializationError.set(
        this.isDuplicateMode ? 'Choose a load to duplicate.' : 'Choose a load.',
      );
      return;
    }

    this.load();
  }

  // --- METHODS ---
  get stops() {
    return this.form.controls.stops;
  }

  stopForm(stop: Partial<LoadStop>) {
    return this.fb.group({
      type: [stop.type || LoadStopType.STOP, Validators.required],
      facilityName: [stop.facilityName || ''],
      address: [stop.address || ''],
      city: [stop.city || '', Validators.required],
      state: [stop.state || '', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
      zip: [stop.zip || ''],
      appointmentStart: this.fb.control<Date | null>(dateTime(stop.appointmentStart)),
      appointmentEnd: this.fb.control<Date | null>(dateTime(stop.appointmentEnd)),
      contactName: [stop.contactName || ''],
      contactPhone: [stop.contactPhone || ''],
      referenceNumber: [stop.referenceNumber || ''],
      notes: [stop.notes || ''],
    });
  }

  addStop(): void {
    this.stops.push(this.stopForm({ type: LoadStopType.STOP }));
    this.form.markAsDirty();
  }

  remove(index: number): void {
    if (this.stops.length <= 2 || index < 0 || index >= this.stops.length) return;
    this.stops.removeAt(index);
    this.form.markAsDirty();
  }

  move(index: number, delta: number): void {
    const target = index + delta;
    if (index < 0 || index >= this.stops.length || target < 0 || target >= this.stops.length)
      return;

    const control = this.stops.at(index);
    this.stops.removeAt(index, { emitEvent: false });
    this.stops.insert(target, control);
    this.form.markAsDirty();
  }

  private applyData(data: Partial<LoadFormValues>): void {
    this.form.patchValue({
      status: this.isDuplicateMode ? LoadStatus.AVAILABLE : (data.status ?? LoadStatus.AVAILABLE),
      deliveredAt: this.isDuplicateMode ? null : dateTime(data.deliveredAt),
      customerId: data.customerId ?? '',
      customerLoadNumber: data.customerLoadNumber ?? '',
      poNumber: data.poNumber ?? '',
      rate: Number(data.rate ?? 0),
      commodity: data.commodity ?? '',
      weightLb: Number(data.weightLb ?? 0),
      equipmentRequired: data.equipmentRequired ?? EquipmentType.DRY_VAN,
      estimatedRouteMiles: Number(data.estimatedRouteMiles ?? 0),
      notes: data.notes ?? '',
    });

    if (data.loadStop_load?.length) {
      this.stops.clear();
      const sortedStops = [...data.loadStop_load].sort((a, b) => a.sequence - b.sequence);
      for (const stop of sortedStops) {
        this.stops.push(this.stopForm(stop));
      }
    }

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  load(): void {
    if (this.form.dirty) return;

    const id = this.recordId;
    if (!id) return;

    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');

    this.loadSubscription = this.loadService
      .get(id)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The load was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (!record) {
            this.initializationError.set('The load was not found.');
            return;
          }
          if (this.form.dirty) {
            this.initializationError.set(
              'The record could not be applied because the form has unsaved changes. Reopen it to try again.',
            );
            return;
          }
          this.original = record;
          this.applyData(record);
        },
        error: (error: unknown) => {
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the load.',
          );
        },
      });
  }

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const raw = this.form.getRawValue();
      const data = {
        ...raw,
        stops: raw.stops.map((stop) => ({
          ...stop,
          appointmentStart: stop.appointmentStart ?? undefined,
          appointmentEnd: stop.appointmentEnd ?? undefined,
        })),
        deliveredAt: iso(raw.deliveredAt),
        ...(this.isEditMode ? { expectedUpdatedAt: this.original?.updatedAt } : {}),
      };

      if (this.isEditMode) {
        const id = this.recordId;
        if (!id) throw new Error('Choose a load to edit.');

        await firstValueFrom(
          this.loadService.save(data, id).pipe(takeUntilDestroyed(this.destroyRef)),
        );
        return;
      }

      await firstValueFrom(
        this.loadService
          .create({
            ...data,
            sourceInboxId: this.dialogData.values?.sourceInboxId
              ? String(this.dialogData.values?.sourceInboxId)
              : undefined,
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Load saved successfully.');
  }
}
