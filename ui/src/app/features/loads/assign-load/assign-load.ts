import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { LoadsService } from '../loads.service';
@Component({
  selector: 'app-assign-load',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class AssignLoadForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(LoadsService);
  protected override async persist(values: ActionValues) {
    const { s, n, optionalNumber, date } = formValues(values);
    await firstValueFrom(
      this.service
        .dispatchLoadToTrip(s('loadId'), this.a.context)
        .pipe(takeUntilDestroyed(this.commandDestroy)),
    );
  }
}
