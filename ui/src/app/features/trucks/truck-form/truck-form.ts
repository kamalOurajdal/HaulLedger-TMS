import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact, decimalString, iso } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { requestState } from '../../../shared/utils/request-state';
import { CreateTruckInput } from '../trucks.models';
import { TrucksService } from '../trucks.service';
@Component({
  selector: 'app-truck-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class TruckForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(TrucksService);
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
      const truck: CreateTruckInput = compact({
        unitNumber: s('unitNumber'),
        model: s('model'),
        make: s('make'),
        year: optionalNumber('year'),
        vin: s('vin'),
        plate: s('plate'),
        state: s('state'),
        currentOdometer: decimalString(optionalNumber('currentOdometer')),
        status: (s('status') || 'AVAILABLE') as CreateTruckInput['status'],
        registrationExpiration: iso(date('registrationExpiration')) ?? null,
        inspectionExpiration: iso(date('inspectionExpiration')) ?? null,
        insuranceExpiration: iso(date('insuranceExpiration')) ?? null,
      });
      if (this.a.title() === 'Edit Truck') {
        if (!this.a.context) throw Error('Choose a truck to edit.');
        await firstValueFrom(
          this.service
            .saveTruck(this.a.context, truck)
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
        return;
      }
      await firstValueFrom(
        this.service
          .addTruck({
            ...truck,
          })
          .pipe(takeUntilDestroyed(this.commandDestroy)),
      );
    }
  }
}
