import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact, iso } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { requestState } from '../../../shared/utils/request-state';
import { CreateTrailerInput, TrailerStatus } from '../trailers.models';
import { TrailersService } from '../trailers.service';
@Component({
  selector: 'app-trailer-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class TrailerForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(TrailersService);
  private readonly recordState = this.a.title().startsWith('Edit ')
    ? toSignal(requestState(this.service.get(this.a.context)))
    : undefined;
  private readonly populate = effect(() => {
    const state = this.recordState?.();
    this.initializing.set(state?.loading ?? false);
    this.initializationError.set(state?.error ?? '');
    if (state?.value) this.populateRecord(state.value as unknown as Record<string, unknown>);
  });

  protected override async persist(values: ActionValues) {
    const { s, optionalNumber, date } = formValues(values);
    {
      const trailer: CreateTrailerInput = compact({
        unitNumber: s('unitNumber'),
        type: s('type') as CreateTrailerInput['type'],
        vin: s('vin'),
        year: optionalNumber('year'),
        make: s('make'),
        model: s('model'),
        plate: s('plate'),
        status: (s('status') || 'AVAILABLE') as TrailerStatus,
        registrationExpiration: iso(date('registrationExpiration')) ?? null,
        inspectionExpiration: iso(date('inspectionExpiration')) ?? null,
      });
      if (this.a.title() === 'Edit Trailer') {
        if (!this.a.context) throw Error('Choose a trailer to edit.');
        await firstValueFrom(
          this.service
            .saveTrailer(this.a.context, trailer)
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
        return;
      }
      await firstValueFrom(
        this.service
          .addTrailer({
            ...trailer,
          })
          .pipe(takeUntilDestroyed(this.commandDestroy)),
      );
    }
  }
}
