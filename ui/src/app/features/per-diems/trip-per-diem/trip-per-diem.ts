import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { combineLatest, firstValueFrom, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RecordAction } from '../../../domain/models/record-state';
import { DataTable, TableAction } from '../../../shared/components/data-table';
import { perDiemColumns } from '../../../shared/components/domain-columns';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemEntry } from '../per-diems.models';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-trip-per-diem',
  imports: [
    LoadingSkeleton,
    ErrorState,
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    DataTable,
  ],
  template: ` @if (loading()) {
      <app-loading-skeleton layout="card" />
    }
    @if (loadError()) {
      <app-error-state [message]="loadError()" (retry)="load()" />
    }
    @if (summary(); as s) {
      @if (s.enabled || s.entries.length) {
        <section class="rounded-xl border border-(--border) bg-(--surface) p-5 my-5">
          <div class="flex flex-wrap justify-between gap-4">
            <div>
              <h2 class="text-lg font-semibold">Per diem</h2>
              <p class="mt-2">{{ s.driver.name }}</p>
              @if (s.actualStartDate && s.actualEndDate) {
                <p class="text-sm text-(--muted)">
                  {{ localDate(s.actualStartDate, s.timezone) }} –
                  {{ localDate(s.actualEndDate, s.timezone) }} · {{ s.timezone }}
                </p>
              }
              @if (s.suggestedDays) {
                <p class="mt-3 font-semibold">
                  {{ s.suggestedDays }} suggested days · {{ s.suggestedTotal | currency }}
                </p>
                <p class="text-sm text-(--muted)">
                  Based on company policy and recorded trip dates.
                </p>
              } @else {
                <p class="text-(--muted) mt-3">{{ reason(s.reason) }}</p>
              }
            </div>
            <div class="flex flex-wrap items-center gap-2">
              @if (s.entries.length) {
                <button pButton (click)="reviewOpen = true">Review Per Diem</button>
              }
              @if (canManage()) {
                <button
                  pButton
                  severity="secondary"
                  variant="outlined"
                  (click)="generateOpen = true"
                >
                  {{ s.entries.length ? 'Regenerate suggestions' : 'Generate suggestions' }}
                </button>
              }
              @if (canRecordDates) {
                <button pButton variant="text" (click)="openDates()">Record actual dates</button>
              }
            </div>
          </div>
        </section>
      }
    }
    @if (error()) {
      <p role="alert" class="error-text">{{ error() }}</p>
      <button pButton variant="text" (click)="load()">Retry</button>
    }
    <p-dialog
      header="Trip per diem"
      [(visible)]="reviewOpen"
      [modal]="true"
      styleClass="w-[min(1200px,97vw)]"
    >
      @if (reviewOpen) {
        @if (canManage()) {
          <button
            pButton
            (click)="
              actions.open('Add Per Diem', '', {
                tripId: tripId(),
                driverId: summary()?.driver?.id ?? '',
              })
            "
          >
            Add per diem
          </button>
        }
        <app-data-table
          [actions]="perDiemsTableActions"
          resource="per-diems"
          [rows]="summary()?.entries ?? []"
          [loading]="loading()"
          [columns]="columns"
        />
      }
    </p-dialog>
    <p-dialog
      header="Generate per diem suggestions"
      [(visible)]="generateOpen"
      [modal]="true"
      [closable]="!busy()"
      styleClass="w-[min(540px,95vw)]"
    >
      <p>
        Use the current policy and recorded actual dates. Existing suggested entries from policy
        will be replaced. Approved, settled, and manual entries keep their saved amounts.
      </p>
      <p class="text-sm text-(--muted)">All new entries require review before settlement.</p>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
      <ng-template #footer
        ><button pButton severity="secondary" [disabled]="busy()" (click)="generateOpen = false">
          Cancel</button
        ><button pButton [loading]="busy()" (click)="generate()">
          Generate suggestions
        </button></ng-template
      >
    </p-dialog>
    <p-dialog
      header="Record actual trip dates"
      [(visible)]="datesOpen"
      [modal]="true"
      [closable]="!busy()"
      styleClass="w-[min(600px,95vw)]"
    >
      <form [formGroup]="dates" (ngSubmit)="saveDates()" class="space-y-4">
        <p>
          Enter recorded execution times in {{ browserTimezone }}. Travel days will be determined
          using the company timezone.
        </p>
        <div class="flex flex-col gap-2">
          <label for="actual-start">Actual start *</label
          ><input pInputText id="actual-start" type="datetime-local" formControlName="start" />
        </div>
        <div class="flex flex-col gap-2">
          <label for="actual-end">Actual end *</label
          ><input pInputText id="actual-end" type="datetime-local" formControlName="end" />
        </div>
        <p class="text-sm text-(--muted)">
          Suggested entries may be regenerated. Approved and settled amounts remain unchanged and
          must be reviewed separately.
        </p>
        @if (dates.invalid && dates.touched) {
          <p class="error-text">Enter both actual dates.</p>
        }
        @if (error()) {
          <p class="error-text" role="alert">{{ error() }}</p>
        }
        <div class="flex justify-end gap-3">
          <button
            pButton
            type="button"
            severity="secondary"
            [disabled]="busy()"
            (click)="datesOpen = false"
          >
            Cancel</button
          ><button pButton type="submit" [loading]="busy()">Save actual dates</button>
        </div>
      </form>
    </p-dialog>`,
})
export class TripPerDiem {
  readonly actions = inject(ActionsService);
  readonly columns = perDiemColumns;
  constructor() {
    this.actions.saved.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }
  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  private readonly commandDestroy = inject(DestroyRef);
  tripId = input.required<string>();
  store = inject(PerDiemsService);
  private auth = inject(AuthStore);
  private fb = inject(FormBuilder).nonNullable;
  private readonly refresh = signal(0);
  private readonly summaryState = toSignal(
    combineLatest([
      toObservable(this.tripId),
      toObservable(this.refresh),
      toObservable(this.auth.company),
    ]).pipe(switchMap(([id]) => requestState(this.store.trip(id)))),
  );
  readonly summary = computed(() => this.summaryState()?.value ?? null);
  readonly loading = computed(() => this.summaryState()?.loading ?? true);
  readonly loadError = computed(() => this.summaryState()?.error ?? '');
  error = signal('');
  busy = signal(false);
  reviewOpen = false;
  generateOpen = false;
  datesOpen = false;
  browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  canRecordDates = ['OWNER', 'ADMIN', 'DISPATCHER'].includes(this.auth.user()?.role ?? '');
  dates = this.fb.group({ start: ['', Validators.required], end: ['', Validators.required] });
  load() {
    this.refresh.update((value) => value + 1);
  }
  localDate(value: string, timezone: string) {
    return new Intl.DateTimeFormat(undefined, { timeZone: timezone, dateStyle: 'medium' }).format(
      new Date(value),
    );
  }
  reason(value: string | null) {
    return (
      (
        {
          MISSING_ACTUAL_DATES:
            'No suggestion yet. Record actual trip start and end dates, or add a manual entry.',
          NO_OVERNIGHT_TRAVEL: 'No per diem suggested. The trip did not include overnight travel.',
          ZERO_POLICY_AMOUNT: 'No per diem suggested based on the configured percentages.',
          DISABLED: 'Per diem is currently disabled.',
          AUTO_SUGGEST_DISABLED: 'Automatic suggestions are turned off.',
        } as Record<string, string>
      )[value ?? ''] ??
      (this.summary()?.entries.length
        ? 'All entries have been reviewed.'
        : 'No suggestions yet. Generate them when the recorded dates are ready.')
    );
  }
  async generate() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        this.store.generate(this.tripId(), true).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
      this.generateOpen = false;
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  openDates() {
    const local = (v: string | null | undefined) => {
      if (!v) return '';
      const d = new Date(v);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    };
    this.dates.reset({
      start: local(this.summary()?.actualStartDate),
      end: local(this.summary()?.actualEndDate),
    });
    this.datesOpen = true;
  }
  async saveDates() {
    this.dates.markAllAsTouched();
    if (this.dates.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const v = this.dates.getRawValue();
      await firstValueFrom(
        this.store
          .actualDates(
            this.tripId(),
            new Date(v.start).toISOString(),
            new Date(v.end).toISOString(),
          )
          .pipe(takeUntilDestroyed(this.commandDestroy)),
      );
      this.datesOpen = false;
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }

  readonly commands = inject(ActionsService);

  readonly perDiemsTableActions: TableAction<PerDiemEntry>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Per Diem', row.id),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(
          AppRessource.PER_DIEMS,
          `Approve the per diem for ${row.date.slice(0, 10)}?`,
          () => this.commands.mutate(this.perDiemData.approve([row.id]), 'Per diem approved.'),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.PER_DIEMS, row, 'PerDiemEntry', RecordAction.DELETE),
    },
  ];

  private readonly perDiemData = inject(PerDiemsService);
}
