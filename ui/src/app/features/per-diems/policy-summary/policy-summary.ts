import { CommonModule } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { EffectivePerDiemPolicy } from '../per-diems.models';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-driver-per-diem-summary',
  imports: [CommonModule],
  template: ` <div class="mt-5 border-t border-(--border) pt-4">
    <h3 class="font-semibold mb-2">Per diem policy</h3>
    @if (policy(); as p) {
      <p>
        {{ p.enabled ? 'Enabled' : 'Disabled' }} ·
        {{ p.source === 'COMPANY_DEFAULT' ? 'Company Default' : 'Custom Policy' }}
      </p>
      <p class="mt-2 font-semibold">{{ p.dailyRate | currency }}/day</p>
      <p class="text-sm text-(--muted) mt-1">
        Departure {{ p.departureDayPercent }}% · Full {{ p.fullDayPercent }}% · Return
        {{ p.returnDayPercent }}%
      </p>
    } @else {
      <p class="text-(--muted)" role="status">{{ error() || 'Loading policy…' }}</p>
    }
  </div>`,
})
export class DriverPerDiemSummary {
  driverId = input.required<string>();
  private store = inject(PerDiemsService);
  policy = signal<EffectivePerDiemPolicy | null>(null);
  error = signal('');
  private version = 0;
  constructor() {
    effect(() => {
      void this.load(this.driverId());
    });
  }
  async load(id: string) {
    const version = ++this.version;
    this.error.set('');
    this.policy.set(null);
    try {
      const policy = await this.store.effective(id);
      if (version === this.version) this.policy.set(policy);
    } catch (e) {
      if (version === this.version) this.error.set((e as Error).message);
    }
  }
}
