import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators, ValidatorFn } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { finalize, firstValueFrom, map, take, throwIfEmpty } from 'rxjs';
import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormField, FormFields, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { dateTime, iso } from '../../../shared/forms/input-values';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FieldType } from '../../../shared/types/form-field';
import { LoadsService } from '../../loads/loads.service';
import { Load } from '../../loads/loads.models';
import { tripFormSections } from '../trips.form-fields';
import {
  CreateTripInput,
  UpdateTripInput,
  Trip,
  TripStatus,
  TripCorrectionPreview,
} from '../trips.models';
import { TripsService } from '../trips.service';

const mileage: ValidatorFn = (control) =>
  control.value == null || /^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(String(control.value))
    ? null
    : { message: 'Enter a nonnegative number with at most two decimal places.' };

@Component({
  providers: [FormWorkflow],
  selector: 'app-trip-form',
  imports: [CommonModule, FormFields, FormShell, ButtonModule],
  templateUrl: './trip-form.html',
})
export class TripForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<TripForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  readonly editing = this.dialogData.mode === FormMode.Edit;
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly data = inject(TripsService);
  private readonly loads = inject(LoadsService);
  readonly wizard = inject(FormWorkflow);
  readonly persist = input<((input: CreateTripInput) => Promise<unknown>) | undefined>();
  readonly attachedLoad = input<Load>();
  readonly saveLabel = input<string | undefined>();
  readonly successMessage = input<string | undefined>();
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  readonly addingLoad = signal(false);
  readonly selectedLoads = signal<Load[]>([]);
  readonly preview = signal<TripCorrectionPreview | null>(null);
  readonly previewing = signal(false);
  readonly tripStatus = TripStatus;
  private original?: Trip;
  readonly form = this.fb.group({
    truckId: [''],
    driverId: [''],
    trailerId: [''],
    status: this.fb.control<TripStatus>(TripStatus.PLANNED, Validators.required),
    startDate: this.fb.control<Date | null>(null),
    endDate: this.fb.control<Date | null>(null),
    startOdometer: this.fb.control<number | null>(null),
    endOdometer: this.fb.control<number | null>(null),
    deadheadMiles: this.fb.control<number | null>(null),
    notes: [''],
    loadIds: this.fb.control<string[]>([]),
    selectedLoadId: [''],
    confirmDelivered: [false],
  });
  readonly sections = tripFormSections();
  readonly loadFields: FormField[] = [
    {
      key: 'selectedLoadId',
      label: 'Add existing load',
      type: FieldType.Select,
      loadOption: (id) => this.loads.get(id).pipe(map(recordOption)),
      loadOptions: (search, page, pageSize) =>
        this.loads
          .list({
            search,
            page,
            pageSize,
            scope: this.completedCreation() ? 'historical-assignable' : 'available',
          })
          .pipe(
            map((page) => {
              const result = recordOptionsPage(page);
              return {
                ...result,
                options: result.options.map((option) => ({
                  ...option,
                  disabled: this.form.controls.loadIds.value.includes(option.value),
                })),
              };
            }),
          ),
    },
  ];
  readonly deliveryFields: FormField[] = [
    {
      key: 'confirmDelivered',
      label: 'I confirm the selected loads were delivered',
      type: FieldType.Toggle,
      required: true,
      hint: 'Saving records these loads as DELIVERED and generates eligible driver earnings.',
    },
  ];

  executing() {
    return [TripStatus.IN_PROGRESS, TripStatus.COMPLETED].includes(this.form.controls.status.value);
  }
  completedCreation() {
    return !this.editing && this.form.controls.status.value === TripStatus.COMPLETED;
  }
  canAddLoads() {
    return (
      !this.editing ||
      (![TripStatus.COMPLETED, TripStatus.CANCELLED].includes(this.form.controls.status.value) &&
        ![TripStatus.COMPLETED, TripStatus.CANCELLED].includes(
          this.original?.status ?? TripStatus.PLANNED,
        ))
    );
  }
  canRemoveLoad(load: Load) {
    if (load.id === this.attachedLoad()?.id) return false;
    return true;
  }
  provisional() {
    return (
      this.form.controls.status.value !== TripStatus.COMPLETED &&
      (this.form.controls.endDate.value != null || this.form.controls.endOdometer.value != null)
    );
  }

  private configureFields() {
    const status = this.form.controls.status.value;
    const executing = this.executing();
    const completed = status === TripStatus.COMPLETED;
    this.sections[0].fields.find((field) => field.key === 'status')!.options = options(
      this.editing
        ? Object.values(TripStatus)
        : [TripStatus.PLANNED, TripStatus.IN_PROGRESS, TripStatus.COMPLETED],
    );
    for (const key of ['truckId', 'driverId'] as const) {
      this.sections[0].fields.find((field) => field.key === key)!.required = executing;
      this.form.controls[key].setValidators(executing ? Validators.required : []);
    }
    this.sections[1].fields = [
      {
        key: 'startDate',
        label: 'Start date',
        type: FieldType.Datetime,
        required: executing,
        hint: executing
          ? 'Actual departure date and time.'
          : 'Optional expected departure date and time.',
      },
      { key: 'endDate', label: 'End date', type: FieldType.Datetime, required: completed },
      {
        key: 'startOdometer',
        label: 'Start odometer',
        type: FieldType.Number,
        min: 0,
        required: executing,
      },
      {
        key: 'endOdometer',
        label: 'End odometer',
        type: FieldType.Number,
        min: 0,
        required: completed,
      },
      {
        key: 'deadheadMiles',
        label: 'Deadhead miles',
        type: FieldType.Number,
        min: 0,
        hint: 'Leave blank if unknown; enter 0 to confirm no deadhead miles.',
      },
    ];
    const c = this.form.controls;
    // Status changes adjust requirements without clearing values already entered.
    c.startDate.setValidators(executing ? Validators.required : []);
    c.endDate.setValidators([
      ...(completed ? [Validators.required] : []),
      (control) =>
        control.value && c.startDate.value && control.value < c.startDate.value
          ? { message: 'End date cannot be before start date.' }
          : null,
    ]);
    c.startOdometer.setValidators([mileage, ...(executing ? [Validators.required] : [])]);
    c.endOdometer.setValidators([
      mileage,
      ...(completed ? [Validators.required] : []),
      (control) =>
        control.value != null &&
        c.startOdometer.value != null &&
        control.value < c.startOdometer.value
          ? { message: 'End odometer cannot be lower than start odometer.' }
          : null,
    ]);
    c.deadheadMiles.setValidators([
      mileage,
      (control) =>
        control.value != null &&
        c.startOdometer.value != null &&
        c.endOdometer.value != null &&
        control.value > Math.round((c.endOdometer.value - c.startOdometer.value) * 100) / 100
          ? { message: 'Deadhead miles cannot exceed actual trip miles.' }
          : null,
    ]);
    c.confirmDelivered.setValidators(
      this.completedCreation() && c.loadIds.value.length ? Validators.requiredTrue : [],
    );
    for (const key of [
      'truckId',
      'driverId',
      'startDate',
      'endDate',
      'startOdometer',
      'endOdometer',
      'deadheadMiles',
      'confirmDelivered',
    ] as const)
      c[key].updateValueAndValidity({ emitEvent: false });
  }

  async addLoad() {
    const id = this.form.controls.selectedLoadId.value;
    if (!id || this.addingLoad() || this.wizard.saving) return;
    this.addingLoad.set(true);
    try {
      const load = await firstValueFrom(
        this.loads.get(id).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (!this.selectedLoads().some((item) => item.id === id))
        this.selectedLoads.update((items) => [...items, load]);
      this.syncLoads();
      this.form.controls.selectedLoadId.setValue('');
    } catch (error) {
      this.wizard.error = error instanceof Error ? error.message : 'Unable to add load.';
    } finally {
      this.addingLoad.set(false);
    }
  }
  removeLoad(load: Load) {
    if (!this.canRemoveLoad(load) || this.wizard.saving) return;
    this.selectedLoads.update((items) => items.filter((item) => item.id !== load.id));
    this.syncLoads();
  }
  private syncLoads() {
    this.form.controls.loadIds.setValue(this.selectedLoads().map((item) => item.id));
    this.form.controls.confirmDelivered.setValue(false);
    this.form.markAsDirty();
  }

  private correctionInput(): UpdateTripInput {
    const value = this.form.getRawValue();
    const old = this.original!;
    const result: UpdateTripInput = { expectedUpdatedAt: old.updatedAt };
    if (value.truckId !== (old.truckId ?? '')) result.truckId = value.truckId || null;
    if (value.driverId !== (old.driverId ?? '')) result.driverId = value.driverId || null;
    if (value.trailerId !== (old.trailerId ?? '')) {
      if (value.trailerId) result.trailerId = value.trailerId;
      else result.removeTrailer = true;
    }
    if (value.status !== old.status) result.status = value.status;
    if (iso(value.startDate) !== iso(old.startDate))
      result.startDate = iso(value.startDate) ?? null;
    if (iso(value.endDate) !== iso(old.endDate)) result.endDate = iso(value.endDate) ?? null;
    if (value.notes !== (old.notes ?? '')) result.notes = value.notes;
    for (const key of ['startOdometer', 'endOdometer'] as const)
      if (value[key] != null && (old[key] == null || value[key] !== Number(old[key])))
        result[key] = String(value[key]);
    if (value.deadheadMiles !== (old.deadheadMiles == null ? null : Number(old.deadheadMiles)))
      result.deadheadMiles = value.deadheadMiles == null ? null : String(value.deadheadMiles);
    const oldIds = (old.tripLoad_trip ?? []).map((link) => link.loadId).sort();
    if (JSON.stringify([...value.loadIds].sort()) !== JSON.stringify(oldIds))
      result.loadIds = value.loadIds;
    return result;
  }

  async save() {
    if (
      this.initializing() ||
      this.initializationError() ||
      this.previewing() ||
      this.addingLoad() ||
      this.wizard.saving
    )
      return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.wizard.step.set(
        Math.max(
          0,
          this.sections.findIndex((_, index) => !this.wizard.validStep(index)),
        ),
      );
      this.wizard.error = 'Check the highlighted fields.';
      return;
    }
    const value = this.form.getRawValue();
    const create: CreateTripInput = {
      truckId: value.truckId || undefined,
      driverId: value.driverId || undefined,
      trailerId: value.trailerId || undefined,
      status: value.status,
      startDate: iso(value.startDate),
      notes: value.notes,
      startOdometer: value.startOdometer == null ? undefined : String(value.startOdometer),
      endOdometer: value.endOdometer == null ? undefined : String(value.endOdometer),
      endDate: iso(value.endDate),
      deadheadMiles: value.deadheadMiles == null ? null : String(value.deadheadMiles),
      loadIds: value.loadIds,
      confirmDelivered: value.confirmDelivered,
    };
    const input = this.editing ? this.correctionInput() : create;
    const consequential =
      this.editing &&
      Object.keys(input).some((key) => !['expectedUpdatedAt', 'notes'].includes(key));
    if (consequential && !this.preview()) {
      this.previewing.set(true);
      this.wizard.error = '';
      try {
        const result = await firstValueFrom(
          this.data
            .previewCorrection(this.recordId, input)
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
        if (JSON.stringify(this.correctionInput()) !== JSON.stringify(input)) {
          this.wizard.error =
            'The form changed during the preview. Review the updated correction again.';
          return;
        }
        this.preview.set(result);
        this.wizard.go(this.sections.length);
      } catch (error) {
        this.wizard.error =
          error instanceof Error ? error.message : 'Unable to preview this correction.';
      } finally {
        this.previewing.set(false);
      }
      return;
    }
    return this.wizard.submit(
      async () => {
        const persist = this.persist();
        if (persist) await persist(create);
        else
          await firstValueFrom(
            (this.editing ? this.data.update(this.recordId, input) : this.data.create(create)).pipe(
              takeUntilDestroyed(this.destroyRef),
            ),
          );
      },
      this.successMessage() || (this.editing ? 'Trip saved.' : 'Trip created.'),
    );
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.preview.set(null);
      this.configureFields();
    });
    this.configureFields();
    effect(() => {
      const load = this.attachedLoad();
      if (load)
        untracked(() => {
          if (!this.selectedLoads().some((item) => item.id === load.id)) {
            this.selectedLoads.update((items) => [...items, load]);
            this.syncLoads();
            this.form.markAsPristine();
          }
        });
    });
    if (this.dialogData.mode && this.dialogData.mode !== FormMode.Create) this.load();
    else if (this.dialogData.values) this.form.patchValue(this.dialogData.values);
  }

  load(): void {
    if (!this.recordId) {
      this.initializationError.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.initializing.set(true);
    this.initializationError.set('');
    this.data
      .get(this.recordId)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The record was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (this.form.dirty) {
            this.initializationError.set(
              'The form has unsaved changes. Reopen it to load the record.',
            );
            return;
          }
          this.original = record;
          this.selectedLoads.set(
            this.editing
              ? (record.tripLoad_trip ?? []).flatMap((link) => (link.load ? [link.load] : []))
              : [],
          );
          this.form.patchValue({
            truckId: record.truckId ?? '',
            driverId: record.driverId ?? '',
            trailerId: record.trailerId ?? '',
            status: this.editing ? record.status : TripStatus.PLANNED,
            startDate: this.editing ? dateTime(record.startDate) : null,
            endDate: this.editing ? dateTime(record.endDate) : null,
            startOdometer:
              this.editing && record.startOdometer != null ? Number(record.startOdometer) : null,
            endOdometer:
              this.editing && record.endOdometer != null ? Number(record.endOdometer) : null,
            deadheadMiles:
              this.editing && record.deadheadMiles != null ? Number(record.deadheadMiles) : null,
            notes: record.notes ?? '',
            loadIds: this.selectedLoads().map((load) => load.id),
          });
        },
        error: (error: unknown) =>
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the record.',
          ),
      });
  }
}
