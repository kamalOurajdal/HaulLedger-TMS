import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
@Component({
  selector: 'app-metric-bars',
  imports: [CommonModule],
  template: `<div class="metric-bars grid gap-4.5 mt-5.5 mr-0 mb-5.5 ml-0 max-h-85 overflow-auto">
    @for (row of rows(); track row.label) {
      <div
        class="metric-bar-row [&_>_div:first-child]:flex [&_>_div:first-child]:gap-3 [&_>_div:first-child]:justify-between [&_>_div:first-child]:text-sm [&_>_div:first-child]:mb-1.75 [&_strong]:whitespace-nowrap"
      >
        <div>
          <span>{{ row.label }}</span
          ><strong>{{ prefix() }}{{ row.value | number: '1.0-2' }}{{ suffix() }}</strong>
        </div>
        <div
          class="metric-track h-1.75 bg-(--border) rounded-[5px] overflow-hidden [&_>_span]:block [&_>_span]:h-full [&_>_span]:bg-[#278568] [&_>_span]:rounded-[5px] [&_>_.negative-bar]:bg-[#c36f61]"
        >
          <span
            class="w-(--bar-width)"
            [style.--bar-width]="width(row.value) + '%'"
            [class.negative-bar]="row.value < 0"
          ></span>
        </div>
      </div>
    } @empty {
      <p class="muted">No records in this view.</p>
    }
  </div>`,
})
export class MetricBars {
  rows = input<{ label: string; value: number }[]>([]);
  prefix = input('');
  suffix = input('');
  width(v: number) {
    return Math.max(
      2,
      (Math.abs(v) / Math.max(1, ...this.rows().map((r) => Math.abs(r.value)))) * 100,
    );
  }
}
