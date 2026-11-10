
import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { map, skip, takeUntil, tap } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import {
  EQUIPMENT_TYPES,
  LOAD_STOP_TYPES,
} from '../../../core/config/domain-options';

import { ActionForm } from '../../../shared/forms/action-form';
import {
  FormField,
  FormFields,
  FormSection,
  options,
} from '../../../shared/forms/form-fields';
import {
  optionRecords,
  recordOption,
  recordOptionsPage,
} from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import {
  compact,
  decimalString,
  iso,
} from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { requestState } from '../../../shared/utils/request-state';

import { Customer } from '../../customers/customers.models';
import { CustomersService } from '../../customers/customers.service';
import { EquipmentType } from '../../trailers/trailers.models';
import { LoadStop, LoadStopType } from '../loads.models';
import { LoadsService } from '../loads.service';

@Component({
  selector: 'app-load-form',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    FormFields,
    FormShell,
  ],
  templateUrl: './load-form.html',
})
export class LoadForm extends ActionForm {
  readonly loadService = inject(LoadsService);
  readonly authStore = inject(AuthStore);

  private readonly customersService = inject(CustomersService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly fb = this.formBuilder.nonNullable;

  // --------------------------------------------------
  // Mode
  // --------------------------------------------------

  readonly isEditMode = !!this.actions.context

  private readonly recordId = this.actions.context || null

  // --------------------------------------------------
  // Load record
  // --------------------------------------------------

  readonly editRecord =
    this.isEditMode && this.recordId
      ? toSignal(requestState(this.loadService.get(this.recordId!)))
      : undefined;

  private hydratedRecordId: string | null = null;

  // --------------------------------------------------
  // Customer options
  // --------------------------------------------------

  readonly customers = signal<Customer[]>([]);


  private readonly companyChanges = toObservable(
    this.authStore.company,
  );

  readonly customersOptionsRequest = (
    search: string,
    page: number,
    pageSize: number,
  ) =>
    this.customersService
      .list({
        search,
        page,
        pageSize,
      })
      .pipe(
        takeUntil(this.companyChanges.pipe(skip(1))),
        tap((result) =>
          this.customers.update((rows) =>
            optionRecords(rows, result),
          ),
        ),
      );

  // --------------------------------------------------
  // Form
  // --------------------------------------------------

  readonly form = this.fb.group({
    customerId: ['', Validators.required],
    customerLoadNumber: [''],
    poNumber: [''],

    rate: [
      0,
      [Validators.required, Validators.min(0.01)],
    ],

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

  // --------------------------------------------------
  // Sections
  // --------------------------------------------------

  readonly sections: FormSection[] = [
    {
      label: 'Load Details',
      fields: [
        {
          key: 'customerId',
          label: 'Customer',
          type: FieldType.Select,
          required: true,

          loadOption: (value) =>
            this.customersService
              .get(value)
              .pipe(map(recordOption)),

          loadOptions: (search, page, pageSize) =>
            this.customersOptionsRequest(
              search,
              page,
              pageSize,
            ).pipe(map(recordOptionsPage)),

          options: this.customers().map((customer) => ({
            value: customer.id,
            label: customer.name,
            detail: customer.type,
          })),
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
          hint:
            'Planning estimate only. Physical mileage is recorded on the trip.',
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

  // --------------------------------------------------
  // Stop fields
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Stop form factory
  // --------------------------------------------------

  private localDateTime(value?: string | null): Date | null {
    if (!value) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  stopForm(stop: Partial<LoadStop>) {
    return this.fb.group({
      type: [
        stop.type || LoadStopType.STOP,
        Validators.required,
      ],

      facilityName: [stop.facilityName || ''],
      address: [stop.address || ''],
      city: [stop.city || '', Validators.required],

      state: [
        stop.state || '',
        [
          Validators.required,
          Validators.pattern(/^[A-Za-z]{2}$/),
        ],
      ],

      zip: [stop.zip || ''],

      appointmentStart: this.fb.control<Date | null>(
        this.localDateTime(stop.appointmentStart),
      ),

      appointmentEnd: this.fb.control<Date | null>(
        this.localDateTime(stop.appointmentEnd),
      ),

      contactName: [stop.contactName || ''],
      contactPhone: [stop.contactPhone || ''],
      referenceNumber: [stop.referenceNumber || ''],
      notes: [stop.notes || ''],
    });
  }

  // --------------------------------------------------
  // Prefill
  // --------------------------------------------------

  constructor() {
    super();

    // Prefill hints only for new loads.
    // Edit and duplicate modes get values from the API.
    if (this.isEditMode) return;

    const hints = this.actions.values;

    if (hints['rate'] == null || hints['rate'] === '') {
      return;
    }

    this.form.patchValue({
      rate: Number(hints['rate']),

      estimatedRouteMiles: Number(hints['miles'] || 0,),

      customerId: String(
        hints['customerId'] ??
          this.customers().find(
            (customer) =>
              customer.name === hints['customer'],
          )?.id ??
          '',
      ),
    });

    for (const [index, key] of [
      'origin',
      'destination',
    ].entries()) {
      const [city = '', state = ''] = String(
        hints[key] || '',
      )
        .split(',')
        .map((value) => value.trim());

      this.stops.at(index).patchValue({
        city,
        state,
      });
    }

    this.form.markAsDirty();
  }

  // --------------------------------------------------
  // Stop operations
  // --------------------------------------------------

  get stops() {
    return this.form.controls.stops;
  }

  addStop(): void {
    this.stops.insert(
      Math.max(1, this.stops.length - 1),
      this.stopForm({ type: LoadStopType.STOP }),
    );

    this.form.markAsDirty();
  }

  remove(index: number): void {
    if (
      this.stops.length <= 2 ||
      index < 0 ||
      index >= this.stops.length
    ) {
      return;
    }

    this.stops.removeAt(index);
    this.form.markAsDirty();
  }

  move(index: number, delta: number): void {
    const target = index + delta;

    if (
      index < 0 ||
      index >= this.stops.length ||
      target < 0 ||
      target >= this.stops.length
    ) {
      return;
    }

    const control = this.stops.at(index);

    this.stops.removeAt(index, { emitEvent: false });
    this.stops.insert(target, control);

    this.form.markAsDirty();
  }

  // --------------------------------------------------
  // Effects
  // --------------------------------------------------

  private readonly resetChoices = effect(() => {
    this.authStore.company();
    this.customers.set([]);
  });

  private readonly hydrate = effect(() => {
    const record = this.editRecord?.()?.value;

    if (!record || record.id !== this.recordId) return;

    // Do not repeatedly apply the same record.
    if (this.hydratedRecordId === record.id) return;

    // Protect any edits made before hydration completes.
    if (this.form.dirty) return;

    const customerField = this.sections
      .flatMap((section) => section.fields)
      .find((field) => field.key === 'customerId');

    if (customerField && record.customer) {
      customerField.options = [
        {
          value: record.customerId,
          label: record.customer.name,
        },
      ];
    }

    this.form.patchValue(
      {
        customerId: record.customerId,
        customerLoadNumber:
          record.customerLoadNumber ?? '',
        poNumber: record.poNumber ?? '',

        rate: Number(record.rate),
        commodity: record.commodity ?? '',
        weightLb: Number(record.weightLb ?? 0),

        equipmentRequired:
          record.equipmentRequired || EquipmentType.DRY_VAN,

        estimatedRouteMiles: Number(
          record.estimatedRouteMiles ?? 0,
        ),

        notes: record.notes ?? '',
      },
      { emitEvent: false },
    );

    this.stops.clear({ emitEvent: false });

    for (const stop of record.loadStop_load ?? []) {
      this.stops.push(
        this.stopForm(stop),
        { emitEvent: false },
      );
    }

    this.form.updateValueAndValidity({
      emitEvent: false,
    });

    this.form.markAsPristine();
    this.form.markAsUntouched();

    this.hydratedRecordId = record.id;
  });

  // --------------------------------------------------
  // Save workflow
  // --------------------------------------------------

  protected override get successMessage(): string {
    return 'Load saved.';
  }

  protected override canSave(): boolean {
    if (!this.isEditMode) return true;

    return (
      !!this.recordId &&
      this.hydratedRecordId === this.recordId
    );
  }

  protected override async saveRecord(): Promise<void> {
    const { stops, ...value } = this.form.getRawValue();

    const draft = compact({
      ...value,

      rate: decimalString(value.rate)!,
      weightLb: decimalString(value.weightLb),

      estimatedRouteMiles: decimalString(
        value.estimatedRouteMiles,
      ),

      equipmentRequired: value.equipmentRequired,

      stops: stops.map((stop) =>
        compact({
          ...stop,

          // type: stop.type as LoadStopType,

          // state: stop.state.trim().toUpperCase(),

          // appointmentStart: iso(stop.appointmentStart),
          // appointmentEnd: iso(stop.appointmentEnd),
        }),
      ),
    });

    if (this.isEditMode) {
      if (!this.recordId) {
        throw new Error('Choose a load to edit.');
      }

      await this.execute(
        this.loadService.save(draft, this.recordId),
      );

      return;
    }

    await this.execute(
      this.loadService.create({
        ...draft,

        sourceInboxId: this.actions.values['sourceInboxId']
          ? String(this.actions.values['sourceInboxId'])
          : undefined,
      }),
    );
  }
}
