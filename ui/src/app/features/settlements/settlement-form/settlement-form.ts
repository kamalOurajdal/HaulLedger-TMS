import { EarningCorrectionForm } from './earning-correction-form';
import { PeriodEarningForm } from './period-earning-form';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, Validators } from '@angular/forms';
import {
  Subject,
  combineLatest,
  debounceTime,
  firstValueFrom,
  map,
  of,
  skip,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { optionRecords, recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { requestState } from '../../../shared/utils/request-state';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { SettlementsService } from '../settlements.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-settlement-form',
  imports: [CommonModule, FormsModule, FormFields, FormShell, PeriodEarningForm],
  template: ` <app-form-shell
    [wizard]="wizard"
    saveLabel="Create Settlement"
    (cancel)="wizard.close()"
    (save)="save()"
  >
    @if (previewing()) {
      <p role="status">Loading eligible earnings and adjustments…</p>
    }
    @if (wizard.step() < sections.length) {
      <app-form-fields [form]="form" [fields]="sections[wizard.step()].fields" />
    }
    @if (wizard.step() === 1) {
      @for (line of earnings(); track line.earningId ?? line.loadId) {
        @if (line.requiresAmountConfirmation) {
          <label class="flex flex-col gap-2 my-3"
            >{{ line.description }} · Confirm pay amount
            <input
              type="number"
              min="0"
              step="0.01"
              class="p-inputtext"
              [ngModel]="confirmedPay()[line.loadId!] ?? null"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="setConfirmedPay(line.loadId!, $event)"
            />
          </label>
          <small class="text-(--muted)"
            >Confirm the agreed pay for this load; trip mileage is not allocated across
            loads.</small
          >
        } @else {
          <div class="flex items-center justify-between gap-3 py-2">
            <p>{{ line.description }} · {{ line.amount | currency }}</p>
            @if (line.earningId) {
              <button
                type="button"
                class="text-sm text-(--accent) underline"
                (click)="correctEarning(line.earningId, line.amount)"
              >
                Correct earning
              </button>
            }
          </div>
        }
      } @empty {
        <p class="muted">
          No unreserved earnings in this period. Record approved hours or a completed salary period
          below.
        </p>
      }
    }
    @if (wizard.step() === 1) {
      <app-period-earning-form
        [driverId]="form.controls.driverId.value"
        (recorded)="loadPreview()"
      />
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
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<SettlementForm['form']['getRawValue']> & {}
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  data = inject(SettlementsService);
  readonly auth = inject(AuthStore);
  private readonly companyChanges = toObservable(this.auth.company);

  private readonly driversService = inject(DriversService);
  readonly driversOptionRows = signal<Driver[]>([]);
  readonly readDrivers = computed<Driver[]>(() => this.driversOptionRows());
  readonly driversOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.driversService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.driversOptionRows.update((rows) => optionRecords(rows, page))),
    );

  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    driverId: ['', Validators.required],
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
          loadOption: (value) => this.driversService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.driversOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
          label: 'Driver',
          type: FieldType.Select,
          required: true,
          options: this.readDrivers().map((d) => ({
            value: d.id,
            label: d.name || d.firstName + ' ' + d.lastName,
          })),
        },
        { key: 'periodStart', label: 'Period start', type: FieldType.Date, required: true },
        { key: 'periodEnd', label: 'Period end', type: FieldType.Date, required: true },
      ],
    },
    {
      label: 'Earnings',
      fields: [
        {
          key: 'otherEarnings',
          label: 'Additional earnings ($)',
          type: FieldType.Number,
          min: 0,
        },
        { key: 'bonus', label: 'Bonus ($)', type: FieldType.Number, min: 0 },
      ],
    },
    { label: 'Additions', fields: [] },
    {
      label: 'Deductions',
      fields: [{ key: 'advance', label: 'Advance recovery ($)', type: FieldType.Number, min: 0 }],
    },
  ];
  readonly wizard = inject(FormWorkflow);
  private readonly previewRefresh = new Subject<void>();
  readonly previewState = toSignal(
    combineLatest([
      this.form.valueChanges.pipe(startWith(this.form.value), debounceTime(350)),
      this.previewRefresh.pipe(startWith(undefined)),
      this.actions.saved.pipe(startWith(undefined)),
      this.companyChanges,
    ]).pipe(
      switchMap(() => {
        const value = this.form.getRawValue();
        if (!value.driverId || !value.periodStart || !value.periodEnd)
          return of({ loading: false, error: '', value: undefined });
        return requestState(
          this.data
            .preview({
              driverId: value.driverId,
              dateFrom: isoDate(value.periodStart)!,
              dateTo: isoDate(value.periodEnd)!,
              bonus: decimalString(value.bonus),
              advance: decimalString(value.advance),
              otherEarnings: decimalString(value.otherEarnings),
            })
            .pipe(map((preview) => ({ preview, key: JSON.stringify(value) }))),
        );
      }),
    ),
  );
  readonly preview = computed(() => this.previewState()?.value?.preview ?? null);
  readonly previewing = computed(() => this.previewState()?.loading ?? false);

  correctEarning(id: string, amount: number) {
    const ref = this.actions.show(EarningCorrectionForm, {
      header: 'Correct earning',
      data: { mode: FormMode.Edit, recordId: id, values: { amount } },
    });
    ref?.onClose.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadPreview());
  }
  loadPreview() {
    this.previewRefresh.next();
  }
  readonly confirmedPay = signal<Record<string, number | null>>({});
  setConfirmedPay(id: string, amount: number | null) {
    this.confirmedPay.update((values) => ({ ...values, [id]: amount }));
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
    const confirmed = (this.preview()?.lines ?? [])
      .filter((l) => l.requiresAmountConfirmation)
      .reduce((sum, line) => sum + (this.confirmedPay()[line.loadId!] ?? 0), 0);
    return {
      gross: Number(t['grossPay'] ?? 0) + confirmed,
      reimbursements: Number(t['reimbursements'] ?? 0),
      deductions: Number(t['deductions'] ?? 0),
      perDiem: Number(t['perDiem'] ?? 0),
      net: Number(t['netPay'] ?? 0) + confirmed,
    };
  }

  save() {
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      if (this.previewing() || this.previewState()?.value?.key !== JSON.stringify(v))
        throw Error('Wait for the updated settlement preview before saving.');
      const preview = this.preview();
      if (!preview?.lines.length)
        throw Error('There are no eligible earnings or adjustments in this period.');
      for (const line of preview.lines.filter((l) => l.requiresAmountConfirmation)) {
        const amount = this.confirmedPay()[line.loadId!];
        if (amount == null || !Number.isFinite(amount) || amount < 0)
          throw Error('Enter a confirmed pay amount for each load in Earnings.');
      }
      await firstValueFrom(
        this.data
          .create({
            driverId: v.driverId,
            periodStart: isoDate(v.periodStart)!,
            periodEnd: isoDate(v.periodEnd)!,
            lines: preview.lines.map((line) =>
              line.earningId
                ? { type: line.type, earningId: line.earningId, description: line.description }
                : line.loadId
                  ? {
                      type: line.type,
                      loadId: line.loadId,
                      description: line.description,
                      ...(line.requiresAmountConfirmation
                        ? { amount: decimalString(this.confirmedPay()[line.loadId]!) }
                        : {}),
                    }
                  : {
                      type: line.type,
                      description: line.description,
                      amount: line.amount,
                      expenseAdjustmentId: line.expenseAdjustmentId,
                      perDiemId: line.perDiemId,
                    },
            ),
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Driver settlement created.');
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
    effect(() => {
      this.auth.company();
      this.driversOptionRows.set([]);
    });
    effect(() => {
      this.wizard.error = this.previewState()?.error ?? '';
    });
  }
}
