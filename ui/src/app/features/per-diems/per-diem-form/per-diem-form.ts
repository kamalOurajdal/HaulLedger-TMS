import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-per-diem-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PerDiemForm extends RecordForm {
  private readonly destroyRef = inject(DestroyRef);
  private service = inject(PerDiemsService);
  protected override async persist(values: ActionValues) {
    const { s, date } = formValues(values);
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
