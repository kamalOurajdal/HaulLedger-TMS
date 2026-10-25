import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ActionsService } from '../../../core/services/actions.service';
import { WorkspaceService } from '../../../core/services/workspace.service';
import { LoadStop, LoadStopType, EquipmentType } from '../../../domain/models/models';
import { FormFields, FormField, FormSection, options } from '../../../shared/forms/form-fields';
import { EQUIPMENT_TYPES, LOAD_STOP_TYPES } from '../../../core/config/domain-options';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormShell } from '../../../shared/forms/form-shell';
@Component({
  selector: 'app-load-form',
  imports: [CommonModule, ReactiveFormsModule, ButtonModule, FormFields, FormShell],
  templateUrl: './load-form.html',
})
export class LoadForm {
  data = inject(WorkspaceService);
  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  existing =
    this.actions.title() === 'Edit Load'
      ? this.data.loads().find((l) => l.id === this.actions.context)
      : undefined;
  form = this.fb.group({
    loadNumber: [this.existing?.loadNumber || ''],
    customerId: [this.existing?.customerId || '', Validators.required],
    customerLoadNumber: [this.existing?.customerLoadNumber || ''],
    poNumber: [this.existing?.poNumber || ''],
    rate: [this.existing?.rate || 0, [Validators.required, Validators.min(0.01)]],
    commodity: [this.existing?.commodity || ''],
    weight: [this.existing?.weight || 0, Validators.min(0)],
    equipmentRequired: [this.existing?.equipmentRequired || 'DRY_VAN'],
    estimatedRouteMiles: [this.existing?.estimatedRouteMiles || 0, Validators.min(0)],
    notes: [this.existing?.notes || ''],
    stops: this.fb.array(
      (this.existing
        ? this.data.getLoadStops(this.existing.id)
        : [{ type: 'PICKUP' as const }, { type: 'DELIVERY' as const }]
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
          options: this.data
            .customers()
            .map((c) => ({ value: c.id, label: c.name, detail: c.type })),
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
        { key: 'weight', label: 'Weight (lb)', type: 'number', min: 0 },
        {
          key: 'equipmentRequired',
          label: 'Equipment',
          type: 'select',
          options: options([...EQUIPMENT_TYPES]),
        },
      ],
    },
    { label: 'Stops', fields: [], controls: ['stops', 'estimatedRouteMiles'] },
  ];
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

  private localDateTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  stopForm(s: Partial<LoadStop>) {
    return this.fb.group({
      type: [s.type || 'STOP'],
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
        customerId: this.data.customers().find((c) => c.name === hints['customer'])?.id || '',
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
    this.stops.insert(Math.max(1, this.stops.length - 1), this.stopForm({ type: 'STOP' }));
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
      const draft = { ...value, equipmentRequired: value.equipmentRequired as EquipmentType };
      const normalized = stops.map((s) => ({
        ...s,
        type: s.type as LoadStopType,
        state: s.state.toUpperCase(),
      }));
      if (this.existing) await this.data.saveLoad(draft, this.existing.id, normalized);
      else await this.data.createLoad(draft, normalized);
    }, 'Load saved.');
  }
}
