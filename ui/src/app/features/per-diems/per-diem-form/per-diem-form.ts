import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-per-diem-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PerDiemForm extends RecordForm {
  private readonly destroyRef = inject(DestroyRef);
  private service = inject(PerDiemsService);
  private readonly editing = this.a.title() === 'Edit Per Diem';
  private readonly recordState = this.editing
    ? toSignal(requestState(this.service.get(this.a.context)))
    : undefined;
  private readonly populate = effect(() => {
    const state = this.recordState?.();
    this.initializing.set(state?.loading ?? false);
    this.initializationError.set(state?.error ?? '');
    if (state?.value) this.populateRecord({ ...state.value, rate: state.value.baseRate });
  });
  constructor() {
    super();
    this.form.patchValue(this.a.values);
  }
  protected override async persist(values: ActionValues) {
    const { s, date } = formValues(values);
    if (this.editing) {
      return firstValueFrom(
        this.service
          .edit(this.a.context, {
            baseRate: s('rate'),
            percentage: s('percentage'),
            notes: s('notes'),
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }
    return firstValueFrom(
      this.service
        .create({
          driverId: s('driverId'),
          tripId: s('tripId') || undefined,
          date: date('date'),
          baseRate: s('rate'),
          percentage: s('percentage'),
          notes: s('notes'),
        })
        .pipe(takeUntilDestroyed(this.destroyRef)),
    );
  }
}
