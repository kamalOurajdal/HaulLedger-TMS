import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { PER_DIEM_STATUSES } from '../../../core/config/domain-options';
import { SHARED } from '../../../shared/components/ui';
import { RemoteSelect } from '../../../shared/forms/remote-select';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { PerDiemEntry, PerDiemStatus } from '../per-diems.models';
import { PerDiemsService } from '../per-diems.service';
export function dayString(date: Date | null): string {
  return date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    : '';
}
@Component({
  selector: 'app-per-diem-panel',
  providers: [{ provide: RECORD_CONTEXT, useExisting: PerDiemsService }],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TableModule,
    ButtonModule,
    DialogModule,
    SelectModule,
    InputTextModule,
    DatePickerModule,
    PaginatorModule,
    TextareaModule,
    RemoteSelect,
    ...SHARED,
  ],
  templateUrl: './per-diem-panel.html',
})
export class PerDiemPanel {
  driverId = input('');
  tripId = input('');
  showSummary = input(false);
  changed = output<void>();
  store = inject(PerDiemsService);
  data = this.store;
  driverOptions = computed(() =>
    this.data.drivers().map((d) => ({ id: d.id, label: `${d.firstName} ${d.lastName}` })),
  );
  private fb = inject(FormBuilder).nonNullable;
  statuses = [...PER_DIEM_STATUSES];
  driver = '';
  trip = '';
  status: PerDiemStatus | '' = '';
  search = '';
  from: Date | null = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  to: Date | null = new Date();
  selected: PerDiemEntry[] = [];
  reviewRows: PerDiemEntry[] = [];
  reviewOpen = false;
  reason = '';
  manualOpen = false;
  editing: PerDiemEntry | null = null;
  dialogError = signal('');
  page = 1;
  pageSize = 25;
  total = computed(() => this.store.page()?.meta.total ?? 0);
  form = this.fb.group({
    driverId: ['', Validators.required],
    tripId: [''],
    date: this.fb.control<Date | null>(new Date(), Validators.required),
    baseRate: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    percentage: [100, [Validators.required, Validators.min(0.01), Validators.max(100)]],
    notes: ['', Validators.maxLength(2000)],
  });
  constructor() {
    effect(() => {
      this.driver = this.driverId();
      this.trip = this.tripId();
      if (this.driver || this.trip) {
        this.from = null;
        this.to = null;
      }
      void this.load();
    });
  }
  load(reset = false) {
    if (reset) this.page = 1;
    this.selected = [];
    return this.store.load({
      driverId: this.driverId() || this.driver,
      tripId: this.tripId() || this.trip,
      status: this.status,
      search: this.search,
      dateFrom: dayString(this.from),
      dateTo: dayString(this.to),
      page: this.page,
      pageSize: this.pageSize,
    });
  }
  summary(status: PerDiemStatus) {
    return this.store.page()?.summary[status] ?? { count: 0, amount: 0 };
  }
  review(rows: PerDiemEntry[]) {
    this.reviewRows = rows;
    this.reason = '';
    this.reviewOpen = true;
  }
  reviewTotal() {
    return this.reviewRows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  }
  canApprove() {
    return (
      this.reviewRows.length > 0 &&
      this.reviewRows.every((r) => r.status === 'SUGGESTED' && !r.settlementId)
    );
  }
  canReject() {
    return (
      this.reviewRows.length > 0 &&
      this.reviewRows.every((r) => ['SUGGESTED', 'APPROVED'].includes(r.status) && !r.settlementId)
    );
  }
  async act(action: 'approve' | 'reject') {
    if (
      await this.store.mutate(() =>
        this.store.review(
          action,
          this.reviewRows.map((r) => r.id),
          this.reason || undefined,
        ),
      )
    ) {
      this.reviewOpen = false;
      this.changed.emit();
    }
  }
  async revise(row: PerDiemEntry) {
    if (await this.store.mutate(() => this.store.revise(row.id))) {
      this.reviewOpen = false;
      this.changed.emit();
    }
  }
  manual(row?: PerDiemEntry) {
    this.editing = row ?? null;
    this.dialogError.set('');
    this.form.reset({
      driverId: row?.driverId ?? this.driverId() ?? '',
      tripId: row?.tripId ?? this.tripId() ?? '',
      date: row ? new Date(row.date.slice(0, 10) + 'T12:00:00') : new Date(),
      baseRate: row ? Number(row.baseRate) : null,
      percentage: Number(row?.percentage ?? 100),
      notes: row?.notes ?? '',
    });
    this.manualOpen = true;
  }
  previewAmount() {
    const v = this.form.getRawValue();
    return ((v.baseRate ?? 0) * (v.percentage ?? 0)) / 100;
  }
  async saveManual() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.dialogError.set('');
    const snapshot = {
      baseRate: String(v.baseRate),
      percentage: String(v.percentage),
      notes: v.notes,
    };
    const okay = await this.store.mutate(() =>
      this.editing
        ? this.store.edit(this.editing.id, snapshot)
        : this.store.create({
            ...snapshot,
            driverId: v.driverId,
            tripId: v.tripId || undefined,
            date: dayString(v.date),
          }),
    );
    if (okay) {
      this.manualOpen = false;
      this.reviewOpen = false;
      this.changed.emit();
    } else this.dialogError.set(this.store.error());
  }
}
