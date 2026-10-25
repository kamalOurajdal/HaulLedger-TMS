import { Component, inject } from '@angular/core';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { ActionsService } from '../services/actions.service';
import { WorkspaceService } from '../services/workspace.service';
import { ActionCommandService, ActionValues } from '../services/action-command.service';
import { actionSections } from '../../shared/forms/action-sections';
import { FormFields } from '../../shared/forms/form-fields';
import { FormReviewSection, FormShell } from '../../shared/forms/form-shell';
import { FormWorkflow } from '../../shared/forms/form-workflow';
@Component({
  selector: 'app-action-form',
  imports: [FormFields, FormShell],
  template: `<app-form-shell
    [wizard]="wizard"
    [saveLabel]="truckForm ? (a.title() === 'Add Truck' ? 'Create Truck' : 'Save Changes') : 'Save'"
    [reviewSections]="truckForm ? truckReview() : null"
    (cancel)="a.close()"
    (save)="save()"
  >
    @if (wizard.step() < sections.length) {
      <app-form-fields [form]="form" [fields]="sections[wizard.step()].fields" />
    }
    @if (a.title() === 'Upload Document' && wizard.step() === 0) {
      <div
        class="field flex flex-col gap-1.75 min-w-0 [&.full]:col-span-full max-[480.01px]:[&.full]:col-auto [&_>_label]:justify-between [&_>_label]:text-sm [&_>_label]:text-(--text) [&_>_label]:font-[550] [&_.p-select]:w-full [&_.p-select]:min-w-0 [&_.p-inputtext]:w-full [&_textarea]:[border-width:1px] [&_textarea]:border-solid [&_textarea]:border-(--border) [&_textarea]:rounded-md [&_textarea]:p-2.5 [&_textarea]:bg-(--surface) [&_textarea]:text-(--text) [&_textarea]:resize-y [&_.error-text]:text-xs in-[.review-fields]:mb-4 in-[.target-setting]:max-w-40 max-[480.01px]:gap-2 max-[480.01px]:[&_label]:text-sm max-[480.01px]:in-[.target-setting]:max-w-none [&_p-datepicker]:w-full [&_.p-datepicker]:w-full"
      >
        <label for="upload-file">Document *</label
        ><input
          id="upload-file"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          (change)="upload($event)"
        />
      </div>
    }
    <p review>{{ file }}</p></app-form-shell
  >`,
})
export class ActionForm {
  a = inject(ActionsService);
  data = inject(WorkspaceService);
  commands = inject(ActionCommandService);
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
          new FormControl<ActionValues[string]>(f.type === 'number' ? (this.assetForm ? null : 0) : '', [
            ...(f.required ? [Validators.required] : []),
            ...(f.type === 'number' ? [Validators.min(f.min ?? (f.required ? 0.01 : 0))] : []),
            ...(f.max !== undefined ? [Validators.max(f.max)] : []),
            ...(this.assetForm && f.key === 'year' ? [Validators.pattern(/^\d{4}$/)] : []),
            ...(f.type === 'email' ? [Validators.email] : []),
          ]),
        ]),
    ),
  );
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  constructor() {
    const today = new Date().toISOString().slice(0, 10);
    this.form.patchValue({
      paymentTermsDays: 30,
      creditLimit: 25000,
      status: this.assetForm ? 'AVAILABLE' : 'Active',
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
    const truck = this.data.trucks().find((row) => row.id === this.a.context);
    if (this.a.title() === 'Edit Truck' && truck) {
      this.form.patchValue({
        name: truck.name,
        vin: truck.vin ?? '',
        year: truck.year || null,
        make: truck.make ?? '',
        model: truck.model ?? '',
        plateNumber: truck.plateNumber ?? '',
        state: truck.state ?? '',
        odometer: truck.odometer ?? null,
        status: truck.status || 'AVAILABLE',
        registrationExpiration: this.dateValue(truck.registrationExpiration),
        inspectionExpiration: this.dateValue(truck.inspectionExpiration),
        insuranceExpiration: this.dateValue(truck.insuranceExpiration),
      });
    }
    const trailer = this.data.trailers().find((row) => row.id === this.a.context);
    if (this.a.title() === 'Edit Trailer' && trailer) {
      this.form.patchValue({
        unitNumber: trailer.unitNumber,
        type: trailer.type,
        vin: trailer.vin ?? '',
        year: trailer.year || null,
        make: trailer.make ?? '',
        model: trailer.model ?? '',
        plateNumber: trailer.plateNumber ?? '',
        status: trailer.status || 'AVAILABLE',
        registrationExpiration: this.dateValue(trailer.registrationExpiration),
        inspectionExpiration: this.dateValue(trailer.inspectionExpiration),
      });
    }
  }
  private dateValue(value?: string): Date | null {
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
      if (key === 'odometer') return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(current)) + ' mi';
      return this.wizard.display(key);
    };
    return [
      {
        label: 'Vehicle Information',
        step: 0,
        rows: [
          { label: 'Unit Number', value: value('name') },
          { label: 'VIN', value: value('vin') },
          { label: 'Year / Make / Model', value: ['year', 'make', 'model'].map(value).join(' / ') },
          { label: 'License Plate / State', value: ['plateNumber', 'state'].map(value).join(' / ') },
          { label: 'Status', value: value('status') },
          { label: 'Current Odometer', value: value('odometer') },
        ],
      },
      {
        label: 'Compliance',
        step: 1,
        rows: this.sections[1].fields.map((field) => ({ label: field.label, value: value(field.key) })),
      },
    ];
  }

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }
  save() {
    return this.wizard.submit(
      async () =>
        await this.commands.execute(
          this.a.title(),
          this.form.getRawValue() as ActionValues,
          this.a.context,
          this.file,
        ),
      this.a.title() === 'Record Payment' ? 'Payment recorded.' : this.a.title() + ' saved.',
    );
  }
}
