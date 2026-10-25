import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Component, inject, signal } from '@angular/core';
import { SHARED } from '../../../shared/components/ui';
import { ApiClient } from '../../../data-access/http/api-client';
interface Estimate {
  rate: number;
  loadedMiles: number;
  deadheadMiles: number;
  totalMiles: number;
  fuel: number;
  driver: number;
  other: number;
  operating: number;
  costs: number;
  profit: number;
  profitPerMile: number;
  revenuePerMile: number;
  targetProfitPerMile: number;
  minimumRate: number;
}
@Component({
  selector: 'app-analyzer',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, InputTextModule, ...SHARED],
  templateUrl: './analyze.html',
})
export class Analyzer {
  private api = inject(ApiClient);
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
  result = signal<Estimate | null>(null);
  async analyze() {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.result.set(null);
    try {
      const raw = await this.api.command<Record<string, string>>(
        'POST',
        'profitability/estimate',
        Object.fromEntries(
          Object.entries(this.values).map(([key, value]) => [key, Number(value).toFixed(2)]),
        ),
      );
      this.result.set(
        Object.fromEntries(
          Object.entries(raw).map(([key, value]) => [key, Number(value)]),
        ) as unknown as Estimate,
      );
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
