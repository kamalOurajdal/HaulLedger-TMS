import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom, map, skip, takeUntil, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { EQUIPMENT_TYPES, LOAD_STOP_TYPES } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { compact, decimalString, iso } from '../../../shared/forms/input-values';
import { requestState } from '../../../shared/utils/request-state';
import { recordLabel } from '../../../shared/utils/record-label';
import { Customer } from '../../customers/customers.models';
import { CustomersService } from '../../customers/customers.service';
import { EquipmentType } from '../../trailers/trailers.models';
import { Load, LoadStop, LoadStopType } from '../loads.models';
import { LoadsService } from '../loads.service';

@Component({
  selector: 'app-load-form',
  imports: [
    LoadingSkeleton,
    ErrorState,
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    FormFields,
    FormShell,
  ],
  templateUrl: './load-form.html',
})
export class LoadForm {
  private readonly commandDestroy = inject(DestroyRef);
  private readonly dialogActions = inject(ActionsService);
  data = inject(LoadsService);
  readonly duplicating = this.dialogActions.title() === 'Duplicate Load';
  readonly editRecord =
    this.dialogActions.title().startsWith('Edit ') || this.duplicating
      ? toSignal(requestState(this.data.get(this.dialogActions.context)))
      : undefined;
  readonly initializing = computed(() => this.editRecord?.()?.loading ?? false);
  readonly initializationError = computed(() => this.editRecord?.()?.error ?? '');
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.customersOptionRows.set([]);
  });
  private readonly customersService = inject(CustomersService);
  readonly customersOptionRows = signal<Customer[]>([]);
  readonly readCustomers = computed<Customer[]>(() => this.customersOptionRows());
  readonly readLoads = computed<Load[]>(() =>
    this.editRecord?.()?.value ? [this.editRecord?.()?.value as Load] : [],
  );
  readGetLoadStops(id: string) {
    return this.readLoads().find((l) => l.id === id)?.loadStop_load ?? [];
  }
  readonly customersOptionsRequest = (search: string) =>
    this.customersService.list({ search, purpose: 'available', pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.customersOptionRows.set(page.data)),
    );

  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  existing =
    this.actions.title() === 'Edit Load' ? (this.editRecord?.()?.value ?? undefined) : undefined;
  form = this.fb.group({
    customerId: [this.existing?.customerId || '', Validators.required],
    customerLoadNumber: [this.existing?.customerLoadNumber || ''],
    poNumber: [this.existing?.poNumber || ''],
    rate: [Number(this.existing?.rate ?? 0), [Validators.required, Validators.min(0.01)]],
    commodity: [this.existing?.commodity || ''],
    weightLb: [Number(this.existing?.weightLb ?? 0), Validators.min(0)],
    equipmentRequired: [this.existing?.equipmentRequired || EquipmentType.DRY_VAN],
    estimatedRouteMiles: [Number(this.existing?.estimatedRouteMiles ?? 0), Validators.min(0)],
    notes: [this.existing?.notes || ''],
    stops: this.fb.array(
      (this.existing
        ? this.readGetLoadStops(this.existing.id)
        : [{ type: LoadStopType.PICKUP }, { type: LoadStopType.DELIVERY }]
      ).map((s) => this.stopForm(s)),
    ),
  });
  sections: FormSection[] = [
    {
      label: 'Load Details',
      fields: [
        {
          key: 'customerId',
          label: 'Customer',
          type: 'select',
          required: true,
          options: this.readCustomers().map((c) => ({
            value: c.id,
            label: c.name,
            detail: c.type,
          })),
        },
        { key: 'customerLoadNumber', label: 'Customer load #' },
        { key: 'poNumber', label: 'PO #' },
        { key: 'rate', label: 'Rate ($)', type: 'number', required: true, min: 0.01 },
        {
          key: 'estimatedRouteMiles',
          label: 'Estimated route miles',
          type: 'number',
          min: 0,
          hint: 'Planning estimate only. Physical mileage is recorded on the trip.',
        },
        { key: 'commodity', label: 'Commodity' },
        { key: 'weightLb', label: 'Weight (lb)', type: 'number', min: 0 },
        {
          key: 'equipmentRequired',
          label: 'Equipment',
          type: 'select',
          options: options(
            EQUIPMENT_TYPES.map((type) => ({ value: type.value, label: type.label })),
          ),
        },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    { label: 'Stops', fields: [], controls: ['stops', 'estimatedRouteMiles'] },
  ];
  private readonly configureOptions = this.sections.forEach((section) =>
    section.fields.forEach((field) => {
      switch (field.key) {
        case 'customerId':
          field.loadOptions = (search) =>
            this.customersOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
      }
    }),
  );
  wizard = new FormWorkflow(this.form, this.sections, this.actions);
  stopFields: FormField[] = [
    {
      key: 'type',
      label: 'Stop type',
      type: 'select',
      required: true,
      options: options([...LOAD_STOP_TYPES]),
    },
    { key: 'facilityName', label: 'Facility' },
    { key: 'address', label: 'Address' },
    { key: 'city', label: 'City', required: true },
    { key: 'state', label: 'State (two letters)', required: true },
    { key: 'zip', label: 'ZIP' },
    { key: 'appointmentStart', label: 'Appointment start', type: 'datetime' },
    { key: 'appointmentEnd', label: 'Appointment end', type: 'datetime' },
    { key: 'contactName', label: 'Contact name' },
    { key: 'contactPhone', label: 'Phone' },
    { key: 'referenceNumber', label: 'Reference #' },
    { key: 'notes', label: 'Stop notes', type: 'textarea' },
  ];

  private localDateTime(value?: string | null) {
    return value ? new Date(value) : null;
  }
  stopForm(s: Partial<LoadStop>) {
    return this.fb.group({
      type: [s.type || LoadStopType.STOP],
      facilityName: [s.facilityName || ''],
      address: [s.address || ''],
      city: [s.city || '', Validators.required],
      state: [s.state || '', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
      zip: [s.zip || ''],
      appointmentStart: [this.localDateTime(s.appointmentStart)],
      appointmentEnd: [this.localDateTime(s.appointmentEnd)],
      contactName: [s.contactName || ''],
      contactPhone: [s.contactPhone || ''],
      referenceNumber: [s.referenceNumber || ''],
      notes: [s.notes || ''],
    });
  }
  constructor() {
    const hints = this.actions.values;
    if (!this.existing && hints['rate']) {
      this.form.patchValue({
        rate: Number(hints['rate']),
        estimatedRouteMiles: Number(hints['miles'] || 0),
        customerId: String(
          hints['customerId'] ??
            this.readCustomers().find((c) => c.name === hints['customer'])?.id ??
            '',
        ),
      });
      for (const [i, key] of ['origin', 'destination'].entries()) {
        const [city = '', state = ''] = String(hints[key] || '')
          .split(',')
          .map((v) => v.trim());
        this.stops.at(i).patchValue({ city, state });
      }
      this.form.markAsDirty();
    }
  }
  get stops() {
    return this.form.controls.stops;
  }
  addStop() {
    this.stops.insert(
      Math.max(1, this.stops.length - 1),
      this.stopForm({ type: LoadStopType.STOP }),
    );
    this.form.markAsDirty();
  }
  remove(i: number) {
    if (this.stops.length > 2) {
      this.stops.removeAt(i);
      this.form.markAsDirty();
    }
  }
  move(i: number, delta: number) {
    const target = i + delta;
    if (target < 0 || target >= this.stops.length) return;
    const row = this.stops.at(i);
    this.stops.removeAt(i);
    this.stops.insert(target, row);
    this.form.markAsDirty();
  }

  save() {
    return this.wizard.submit(async () => {
      const { stops, ...value } = this.form.getRawValue();
      const draft = compact({
        ...value,
        rate: decimalString(value.rate)!,
        weightLb: decimalString(value.weightLb),
        estimatedRouteMiles: decimalString(value.estimatedRouteMiles),
        equipmentRequired: value.equipmentRequired,
        stops: stops.map((s) =>
          compact({
            ...s,
            type: s.type as LoadStopType,
            state: s.state.toUpperCase(),
            appointmentStart: iso(s.appointmentStart),
            appointmentEnd: iso(s.appointmentEnd),
          }),
        ),
      });
      if (this.existing)
        await firstValueFrom(
          this.data.save(draft, this.existing.id).pipe(takeUntilDestroyed(this.commandDestroy)),
        );
      else
        await firstValueFrom(
          this.data
            .create({
              ...draft,
              sourceInboxId: this.actions.values['sourceInboxId']
                ? String(this.actions.values['sourceInboxId'])
                : undefined,
            })
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
    }, 'Load saved.');
  }
  private readonly hydrate = effect(() => {
    const record = this.editRecord?.()?.value;
    if (record) {
      this.existing = this.duplicating ? undefined : record;
      const customerField = this.sections
        .flatMap((section) => section.fields)
        .find((field) => field.key === 'customerId');
      if (customerField && record.customer)
        customerField.options = [{ value: record.customerId, label: record.customer.name }];
      this.form.patchValue({
        customerId: record.customerId,
        customerLoadNumber: record.customerLoadNumber ?? '',
        poNumber: record.poNumber ?? '',
        rate: Number(record.rate),
        commodity: record.commodity ?? '',
        weightLb: Number(record.weightLb ?? 0),
        equipmentRequired: record.equipmentRequired || EquipmentType.DRY_VAN,
        estimatedRouteMiles: Number(record.estimatedRouteMiles ?? 0),
        notes: record.notes ?? '',
      });
      this.stops.clear();
      for (const stop of record.loadStop_load ?? []) this.stops.push(this.stopForm(stop));
      this.form.markAsPristine();
    }
  });
}
