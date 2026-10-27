import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { firstValueFrom } from 'rxjs';
import { SHARED } from '../../../shared/components/ui';
import { LoadEstimate } from '../loads.models';
import { LoadsService } from '../loads.service';
@Component({
  selector: 'app-analyzer',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, InputTextModule, ...SHARED],
  templateUrl: './analyze.html',
})
export class Analyzer {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(LoadsService);
  number = Number;
  origin = '';
  destination = '';
  values = {
    rate: 0,
    loadedMiles: 0,
    deadheadMiles: 0,
    fuelCostPerMile: 0,
    driverCostPerMile: 0,
    otherCostPerMile: 0,
  };
  fields: { key: keyof Analyzer['values']; label: string; step: string }[] = [
    { key: 'rate', label: 'Offered rate ($)', step: '0.01' },
    { key: 'loadedMiles', label: 'Loaded miles', step: '0.1' },
    { key: 'deadheadMiles', label: 'Deadhead miles', step: '0.1' },
    { key: 'fuelCostPerMile', label: 'Estimated fuel / mile ($)', step: '0.01' },
    { key: 'driverCostPerMile', label: 'Estimated driver cost / mile ($)', step: '0.01' },
    { key: 'otherCostPerMile', label: 'Other costs / mile ($)', step: '0.01' },
  ];
  loading = signal(false);
  error = signal('');
  result = signal<LoadEstimate | null>(null);
  async analyze() {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.result.set(null);
    try {
      const v = this.values;
      this.result.set(
        await firstValueFrom(
          this.service
            .estimate({
              rate: Number(v.rate).toFixed(2),
              loadedMiles: Number(v.loadedMiles).toFixed(2),
              deadheadMiles: Number(v.deadheadMiles).toFixed(2),
              fuelCostPerMile: Number(v.fuelCostPerMile).toFixed(2),
              driverCostPerMile: Number(v.driverCostPerMile).toFixed(2),
              otherCostPerMile: Number(v.otherCostPerMile).toFixed(2),
            })
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        ),
      );
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
