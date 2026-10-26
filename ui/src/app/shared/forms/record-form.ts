import { Directive, inject } from '@angular/core';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { ActionsService } from '../../core/services/actions.service';
import { RECORD_CONTEXT } from '../utils/record-context';
import { actionSections } from './action-sections';
import { FormReviewSection } from './form-shell';
import { ActionValues } from './form-values';
import { FormWorkflow } from './form-workflow';
@Directive()
export abstract class RecordForm {
  a = inject(ActionsService);
  data = inject(RECORD_CONTEXT);
  protected abstract persist(values: ActionValues): Promise<unknown>;
  truckForm = ['Add Truck', 'Edit Truck'].includes(this.a.title());
  trailerForm = ['Add Trailer', 'Edit Trailer'].includes(this.a.title());
  assetForm = this.truckForm || this.trailerForm;
  sections = actionSections(this.a.title(), this.data);
  file = '';
  form = new FormRecord<FormControl<ActionValues[string]>>(
    Object.fromEntries(
      this.sections
        .flatMap((s) => s.fields)
        .map((f) => [
          f.key,
          new FormControl<ActionValues[string]>(
            f.type === 'number' ? (this.assetForm ? null : 0) : '',
            [
              ...(f.required ? [Validators.required] : []),
              ...(f.type === 'number' ? [Validators.min(f.min ?? (f.required ? 0.01 : 0))] : []),
              ...(f.max !== undefined ? [Validators.max(f.max)] : []),
              ...(this.assetForm && f.key === 'year' ? [Validators.pattern(/^\d{4}$/)] : []),
              ...(f.type === 'email' ? [Validators.email] : []),
            ],
          ),
        ]),
    ),
  );
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  constructor() {
    const today = new Date().toISOString().slice(0, 10);
    this.form.patchValue({
      paymentTermsDays: 30,
      creditLimit: 25000,
      status: this.assetForm ? 'AVAILABLE' : 'ACTIVE',
      year: this.assetForm ? null : new Date().getFullYear(),
      rate: null,
      percentage: 100,
      date: new Date(),
      start: today,
      end: today,
      invoiceId: this.data.invoices().some((i) => i.id === this.a.context) ? this.a.context : '',
      driverId: this.data.getDriver(this.a.context)?.id || '',
      tripId: this.data.trips().some((t) => t.id === this.a.context) ? this.a.context : '',
      loadId: this.data.loads().some((l) => l.id === this.a.context) ? this.a.context : '',
    });
    const entity =
      this.a.title() === 'Edit Customer'
        ? this.data.repository
            .all<import('../../features/customers/customers.models').Customer>('customers')
            .find((row) => row.id === this.a.context)
        : this.a.title() === 'Edit Vendor'
          ? this.data.repository
              .all<import('../../features/vendors/vendors.models').Vendor>('vendors')
              .find((row) => row.id === this.a.context)
          : undefined;
    if (entity) this.form.patchValue(entity as unknown as ActionValues);
    const truck = this.data.repository
      .all<import('../../features/trucks/trucks.models').Truck>('trucks')
      .find((row) => row.id === this.a.context);
    if (this.a.title() === 'Edit Truck' && truck) {
      this.form.patchValue({
        unitNumber: truck.unitNumber,
        vin: truck.vin ?? '',
        year: truck.year || null,
        make: truck.make ?? '',
        model: truck.model ?? '',
        plate: truck.plate ?? '',
        state: truck.state ?? '',
        odometer: truck.odometer ?? null,
        status: truck.status || 'AVAILABLE',
        registrationExpiration: this.dateValue(truck.registrationExpiration),
        inspectionExpiration: this.dateValue(truck.inspectionExpiration),
        insuranceExpiration: this.dateValue(truck.insuranceExpiration),
      });
    }
    const trailer = this.data.repository
      .all<import('../../features/trailers/trailers.models').Trailer>('trailers')
      .find((row) => row.id === this.a.context);
    if (this.a.title() === 'Edit Trailer' && trailer) {
      this.form.patchValue({
        unitNumber: trailer.unitNumber,
        type: trailer.type,
        vin: trailer.vin ?? '',
        year: trailer.year || null,
        make: trailer.make ?? '',
        model: trailer.model ?? '',
        plate: trailer.plate ?? '',
        status: trailer.status || 'AVAILABLE',
        registrationExpiration: this.dateValue(trailer.registrationExpiration),
        inspectionExpiration: this.dateValue(trailer.inspectionExpiration),
      });
    }
  }
  private dateValue(value?: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  truckReview(): FormReviewSection[] {
    const value = (key: string): string => {
      const current = this.form.controls[key].value;
      if (current === null || current === '') return '—';
      if (current instanceof Date) {
        return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(current);
      }
      if (key === 'odometer')
        return (
          new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(current)) +
          ' mi'
        );
      return this.wizard.display(key);
    };
    return [
      {
        label: 'Vehicle Information',
        step: 0,
        rows: [
          { label: 'Unit Number', value: value('unitNumber') },
          { label: 'VIN', value: value('vin') },
          { label: 'Year / Make / Model', value: ['year', 'make', 'model'].map(value).join(' / ') },
          {
            label: 'License Plate / State',
            value: ['plate', 'state'].map(value).join(' / '),
          },
          { label: 'Status', value: value('status') },
          { label: 'Current Odometer', value: value('odometer') },
        ],
      },
      {
        label: 'Compliance',
        step: 1,
        rows: this.sections[1].fields.map((field) => ({
          label: field.label,
          value: value(field.key),
        })),
      },
    ];
  }

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }
  save() {
    return this.wizard.submit(
      async () => await this.persist(this.form.getRawValue() as ActionValues),
      this.a.title() === 'Record Payment' ? 'Payment recorded.' : this.a.title() + ' saved.',
    );
  }
}
