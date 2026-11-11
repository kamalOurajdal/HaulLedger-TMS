import { CommonModule } from '@angular/common';
import { Component, inject, signal, DestroyRef } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import {
  map,
  skip,
  takeUntil,
  firstValueFrom,
  Subscription,
  take,
  finalize,
  throwIfEmpty,
} from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { EQUIPMENT_TYPES, LOAD_STOP_TYPES } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { compact, decimalString, dateTime } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { CustomersService } from '../../customers/customers.service';
import { EquipmentType } from '../../trailers/trailers.models';
import { LoadStop, LoadStopType } from '../loads.models';
import { LoadsService } from '../loads.service';
import { AccordionModule } from 'primeng/accordion';
import { TagModule, TagSeverity } from 'primeng/tag';

@Component({
  providers: [FormWorkflow],
  selector: 'app-load-form',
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
  readonly actions = inject(ActionsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly loadService = inject(LoadsService);
  readonly authStore = inject(AuthStore);

  private readonly customersService = inject(CustomersService);
  private readonly fb = inject(FormBuilder).nonNullable;

  // Mode

  readonly isDuplicateMode = this.actions.title() === 'Duplicate Load';

  readonly isEditMode = !!this.actions.context && !this.isDuplicateMode;

  private readonly recordId = this.actions.context || null;

  // Load record

  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  // Customer options

  private readonly companyChanges = toObservable(this.authStore.company);

  readonly customersOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.customersService
      .list({
        search,
        page,
        pageSize,
      })
      .pipe(takeUntil(this.companyChanges.pipe(skip(1))));

  // Form

  readonly form = this.fb.group({
    customerId: [String(this.actions.values['customerId'] ?? ''), Validators.required],
    customerLoadNumber: [String(this.actions.values['customerLoadNumber'] ?? '')],
    poNumber: [String(this.actions.values['poNumber'] ?? '')],

    rate: [Number(this.actions.values['rate'] ?? 0), [Validators.required, Validators.min(0.01)]],

    commodity: [String(this.actions.values['commodity'] ?? '')],
    weightLb: [Number(this.actions.values['weightLb'] ?? 0), Validators.min(0)],

    equipmentRequired: [EquipmentType.DRY_VAN],

    estimatedRouteMiles: [
      Number(this.actions.values['estimatedRouteMiles'] ?? 0),
      Validators.min(0),
    ],
    notes: [String(this.actions.values['notes'] ?? '')],

    stops: this.fb.array([
      this.stopForm({ type: LoadStopType.PICKUP }),
      this.stopForm({ type: LoadStopType.DELIVERY }),
    ]),
  });

  // Sections

  readonly sections: FormSection[] = [
    {
      label: 'Load Details',
      fields: [
        {
          key: 'customerId',
          label: 'Customer',
          type: FieldType.Select,
          required: true,

          loadOption: (value) => this.customersService.get(value).pipe(map(recordOption)),

          loadOptions: (search, page, pageSize) =>
            this.customersOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
        },
        {
          key: 'customerLoadNumber',
          label: 'Customer load #',
        },
        {
          key: 'poNumber',
          label: 'PO #',
        },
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
        {
          key: 'commodity',
          label: 'Commodity',
        },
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
            EQUIPMENT_TYPES.map((type) => ({
              value: type.value,
              label: type.label,
            })),
          ),
        },
        {
          key: 'notes',
          label: 'Notes',
          type: FieldType.Textarea,
        },
      ],
    },
    {
      label: 'Stops',
      fields: [],
      extraControls: ['stops'],
    },
  ];
  readonly wizard = inject(FormWorkflow);

  // Stop fields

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
    {
      key: 'state',
      label: 'State (two letters)',
      required: true,
    },
    { key: 'zip', label: 'ZIP' },
    {
      key: 'appointmentStart',
      label: 'Appointment start',
      type: FieldType.Datetime,
    },
    {
      key: 'appointmentEnd',
      label: 'Appointment end',
      type: FieldType.Datetime,
    },
    { key: 'contactName', label: 'Contact name' },
    { key: 'contactPhone', label: 'Phone' },
    { key: 'referenceNumber', label: 'Reference #' },
    {
      key: 'notes',
      label: 'Stop notes',
      type: FieldType.Textarea,
    },
  ];

  // Stop form factory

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

  // Stop operations

  get stops() {
    return this.form.controls.stops;
  }

  addStop(): void {
    // push() automatically adds it to the very end of the FormArray
    this.stops.push(this.stopForm({ type: LoadStopType.STOP }));
    this.form.markAsDirty();
  }

  readonly stopTypeSeverities: Record<string, TagSeverity> = {
    [LoadStopType.PICKUP]: 'success', // Renders as Green
    [LoadStopType.DELIVERY]: 'info', // Renders as Blue
    [LoadStopType.STOP]: 'secondary', // Renders as Gray/Muted
  };

  // 2. Updated method
  getStopTypeSeverity(type: string) {
    return this.stopTypeSeverities[type] ?? 'secondary';
  }

  readonly stopTypeColors: Record<string, string> = {
    [LoadStopType.PICKUP]:
      'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20',

    [LoadStopType.DELIVERY]:
      'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20',

    [LoadStopType.STOP]:
      'bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-500/10 dark:text-slate-400 dark:border-slate-500/20',
  };

  remove(index: number): void {
    if (this.stops.length <= 2 || index < 0 || index >= this.stops.length) {
      return;
    }

    this.stops.removeAt(index);
    this.form.markAsDirty();
  }

  move(index: number, delta: number): void {
    const target = index + delta;

    if (index < 0 || index >= this.stops.length || target < 0 || target >= this.stops.length) {
      return;
    }

    const control = this.stops.at(index);

    this.stops.removeAt(index, { emitEvent: false });
    this.stops.insert(target, control);

    this.form.markAsDirty();
  }

  // Effects

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.recordId) this.load();
    else if (this.isDuplicateMode) this.initializationError.set('Choose a load to duplicate.');
  }

  load(): void {
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.loadService
      .get(this.recordId!)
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
          this.form.patchValue(
            {
              customerId: record.customerId,
              customerLoadNumber: record.customerLoadNumber ?? '',
              poNumber: record.poNumber ?? '',

              rate: Number(record.rate),
              commodity: record.commodity ?? '',
              weightLb: Number(record.weightLb ?? 0),

              equipmentRequired: record.equipmentRequired || EquipmentType.DRY_VAN,

              estimatedRouteMiles: Number(record.estimatedRouteMiles ?? 0),

              notes: record.notes ?? '',
            },
            { emitEvent: false },
          );

          this.stops.clear({ emitEvent: false });

          for (const stop of [...(record.loadStop_load ?? [])].sort(
            (a, b) => a.sequence - b.sequence,
          )) {
            this.stops.push(this.stopForm(stop), { emitEvent: false });
          }

          this.form.updateValueAndValidity({
            emitEvent: false,
          });

          this.form.markAsPristine();
          this.form.markAsUntouched();
        },
        error: (error: unknown) => {
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the load.',
          );
        },
      });
  }
  // Save workflow

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const { stops, ...value } = this.form.getRawValue();

      const draft = compact({
        ...value,

        rate: decimalString(value.rate)!,
        weightLb: decimalString(value.weightLb),

        estimatedRouteMiles: decimalString(value.estimatedRouteMiles),

        equipmentRequired: value.equipmentRequired,

        stops: stops.map((stop) => compact(stop)),
      });

      if (this.isEditMode) {
        if (!this.recordId) {
          throw new Error('Choose a load to edit.');
        }

        await firstValueFrom(
          this.loadService.save(draft, this.recordId).pipe(takeUntilDestroyed(this.destroyRef)),
        );

        return;
      }

      await firstValueFrom(
        this.loadService
          .create({
            ...draft,

            sourceInboxId: this.actions.values['sourceInboxId']
              ? String(this.actions.values['sourceInboxId'])
              : undefined,
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Load saved.');
  }
}
