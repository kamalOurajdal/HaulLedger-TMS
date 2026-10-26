import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { debounceTime, startWith } from 'rxjs';
import { decimalString, isoDate } from '../../../shared/forms/input-values';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { SettlementPreview } from '../settlements.models';
import { SettlementsService } from '../settlements.service';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: SettlementsService }],
  selector: 'app-settlement-form',
  imports: [CommonModule, FormFields, FormShell],
  template: ` <app-form-shell
    [wizard]="wizard"
    saveLabel="Create Settlement"
    (cancel)="a.close()"
    (save)="save()"
  >
    @if (previewing()) {
      <p role="status">Loading eligible earnings and adjustments…</p>
    }
    @if (wizard.step() < sections.length) {
      <app-form-fields [form]="form" [fields]="sections[wizard.step()].fields" />
    }
    @if (wizard.step() === 1) {
      @for (line of earnings(); track line.loadId) {
        <p>{{ line.description }} · {{ line.amount | currency }}</p>
      } @empty {
        <p class="muted">
          No unpaid delivered loads in this period. Hourly, salary, or custom pay can be entered as
          confirmed period earnings.
        </p>
      }
    }
    @if (wizard.step() === 2) {
      <p>Reimbursements: {{ totals().reimbursements | currency }}</p>
      <section class="mt-5 rounded-lg border border-(--border) p-4">
        <h3 class="font-semibold mb-3">Per diem · Approved entries</h3>
        @for (line of preview()?.lines || []; track $index) {
          @if (line.type === 'PER_DIEM') {
            <p class="flex justify-between gap-3 py-2">
              <span>{{ line.description }}</span
              ><strong>{{ line.amount | currency }}</strong>
            </p>
          }
        }
        @if (!totals().perDiem) {
          <p class="text-(--muted)">No approved, unreserved per diems in this period.</p>
        }
        <p class="font-semibold border-t border-(--border) pt-3 mt-3">
          Total: {{ totals().perDiem | currency }}
        </p>
      </section>
    }
    @if (wizard.step() === 3) {
      <p>Driver expense deductions: {{ totals().deductions | currency }}</p>
    }
    <section
      review
      class="p-4.5 mt-3 mr-0 mb-3 ml-0 [border-width:1px] border-solid border-(--border) rounded-xl bg-(--surface) min-w-0 [&_h3]:mt-0 [&_h3]:mr-0 [&_h3]:mb-2.5 [&_h3]:ml-0 [&_dl]:m-0 [&_dl_>_div]:flex [&_dl_>_div]:justify-between [&_dl_>_div]:gap-4 [&_dl_>_div]:pt-2 [&_dl_>_div]:pr-0 [&_dl_>_div]:pb-2 [&_dl_>_div]:pl-0 [&_dl_>_div]:[border-bottom-width:1px] [&_dl_>_div]:[border-bottom-style:solid] [&_dl_>_div]:border-b-(--border) [&_dt]:text-(--muted) [&_dd]:m-0 [&_dd]:text-right [&_dd]:wrap-anywhere max-[700.01px]:[&_dl_>_div]:flex-wrap"
    >
      <h3>Settlement summary</h3>
      <dl>
        <div>
          <dt>Gross pay</dt>
          <dd>{{ totals().gross | currency }}</dd>
        </div>
        <div>
          <dt>Reimbursements</dt>
          <dd>{{ totals().reimbursements | currency }}</dd>
        </div>
        <div>
          <dt>Per diem</dt>
          <dd>{{ totals().perDiem | currency }}</dd>
        </div>
        <div>
          <dt>Deductions</dt>
          <dd>{{ totals().deductions | currency }}</dd>
        </div>
        <div>
          <dt>Net pay</dt>
          <dd>{{ totals().net | currency }}</dd>
        </div>
      </dl>
    </section>
  </app-form-shell>`,
})
export class SettlementForm {
  data = inject(SettlementsService);
  a = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    driverId: [this.data.getDriver(this.a.context)?.id || '', Validators.required],
    periodStart: [
      new Date(new Date().getFullYear(), new Date().getMonth(), 1),
      Validators.required,
    ],
    periodEnd: [new Date(), Validators.required],
    otherEarnings: [0, Validators.min(0)],
    bonus: [0, Validators.min(0)],
    advance: [0, Validators.min(0)],
  });
  sections: FormSection[] = [
    {
      label: 'Driver & Period',
      fields: [
        {
          key: 'driverId',
          label: 'Driver',
          type: 'select',
          required: true,
          options: this.data
            .drivers()
            .map((d) => ({ value: d.id, label: d.firstName + ' ' + d.lastName })),
        },
        { key: 'periodStart', label: 'Period start', type: 'date', required: true },
        { key: 'periodEnd', label: 'Period end', type: 'date', required: true },
      ],
    },
    {
      label: 'Earnings',
      fields: [
        { key: 'otherEarnings', label: 'Confirmed period earnings ($)', type: 'number', min: 0 },
        { key: 'bonus', label: 'Bonus ($)', type: 'number', min: 0 },
      ],
    },
    { label: 'Additions', fields: [] },
    {
      label: 'Deductions',
      fields: [{ key: 'advance', label: 'Advance recovery ($)', type: 'number', min: 0 }],
    },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  preview = signal<SettlementPreview | null>(null);
  previewing = signal(false);
  private version = 0;
  private reviewedKey = '';
  constructor() {
    this.form.valueChanges
      .pipe(startWith(this.form.value), debounceTime(350), takeUntilDestroyed())
      .subscribe(() => void this.loadPreview());
  }
  async loadPreview() {
    const v = this.form.getRawValue(),
      version = ++this.version;
    this.reviewedKey = '';
    this.preview.set(null);
    if (!v.driverId || !v.periodStart || !v.periodEnd) return;
    this.previewing.set(true);
    this.wizard.error = '';
    try {
      const result = await this.data.preview({
        driverId: v.driverId,
        dateFrom: isoDate(v.periodStart)!,
        dateTo: isoDate(v.periodEnd)!,
        bonus: decimalString(v.bonus),
        advance: decimalString(v.advance),
        otherEarnings: decimalString(v.otherEarnings),
      });
      if (version === this.version) {
        this.preview.set(result);
        this.reviewedKey = JSON.stringify(v);
      }
    } catch (error) {
      if (version === this.version) this.wizard.error = (error as Error).message;
    } finally {
      if (version === this.version) this.previewing.set(false);
    }
  }
  earnings() {
    return (
      this.preview()
        ?.lines.filter((l) => l.type === 'LOAD_PAY')
        .map((l) => ({ ...l, amount: Number(l.amount) })) ?? []
    );
  }
  totals() {
    const t = this.preview()?.totals ?? {};
    return {
      gross: Number(t['grossPay'] ?? 0),
      reimbursements: Number(t['reimbursements'] ?? 0),
      deductions: Number(t['deductions'] ?? 0),
      perDiem: Number(t['perDiem'] ?? 0),
      net: Number(t['netPay'] ?? 0),
    };
  }

  save() {
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      if (this.previewing() || this.reviewedKey !== JSON.stringify(v))
        throw Error('Wait for the updated settlement preview before saving.');
      const preview = this.preview();
      if (!preview?.lines.length)
        throw Error('There are no eligible earnings or adjustments in this period.');
      await this.data.create({
        driverId: v.driverId,
        periodStart: isoDate(v.periodStart)!,
        periodEnd: isoDate(v.periodEnd)!,
        lines: preview.lines.map((line) =>
          line.loadId
            ? { type: line.type, loadId: line.loadId, description: line.description }
            : line,
        ),
      });
    }, 'Driver settlement created.');
  }
}
