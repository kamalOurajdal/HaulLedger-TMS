import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { AppRessource } from '../../../core/config/domain-options';
import { DataTable } from '../../../shared/components/data-table';
import { expenseColumns } from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { DetailLoading } from '../../detail-loading';
import { MaintenanceRecord } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';
@Component({
  selector: 'app-maintenance-detail',
  imports: [
    CommonModule,
    RouterLink,
    ButtonModule,
    MenuModule,
    DataTable,
    RemotePageState,
    DetailLoading,
    ...SHARED,
  ],
  template: `
    <app-remote-page-state [error]="error()" (retry)="refresh()" />
    @if (loading()) {
      <app-detail-loading kind="maintenance" />
    }
    @if (readDetail(); as record) {
      <app-page-header
        [title]="record.serviceType"
        subtitle="Work performed and its individual charges."
        eyebrow="MAINTENANCE"
      >
        <a pButton routerLink="/maintenance" severity="secondary" variant="outlined">Back</a>
        @if (lifecycleActions.canManage(resource)) {
          <button pButton (click)="edit()">Edit Maintenance</button>
          <button
            pButton
            icon="pi pi-ellipsis-v"
            severity="secondary"
            aria-label="Maintenance actions"
            (click)="menu.toggle($event)"
          ></button>
          <p-menu #menu [popup]="true" [model]="lifecycleMenuItems(record)" appendTo="body" />
        }
      </app-page-header>
      <section class="rounded-lg border border-(--border) bg-(--surface) p-5 mb-5">
        <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <dt class="text-sm text-(--muted)">Service date</dt>
            <dd>{{ record.serviceDate | date }}</dd>
          </div>
          <div>
            <dt class="text-sm text-(--muted)">Equipment</dt>
            <dd>{{ record.truck?.unitNumber || record.trailer?.unitNumber || '—' }}</dd>
          </div>
          <div>
            <dt class="text-sm text-(--muted)">Service provider</dt>
            <dd>{{ record.vendor?.name || '—' }}</dd>
          </div>
          <div>
            <dt class="text-sm text-(--muted)">Odometer</dt>
            <dd>{{ record.odometer == null ? '—' : (record.odometer | number) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-(--muted)">Next due mileage</dt>
            <dd>{{ record.nextDueMiles == null ? '—' : (record.nextDueMiles | number) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-(--muted)">Next due date</dt>
            <dd>{{ record.nextDueDate ? (record.nextDueDate | date) : '—' }}</dd>
          </div>
        </dl>
        @if (record.description) {
          <p class="mt-5 whitespace-pre-wrap">{{ record.description }}</p>
        }
      </section>
      <section class="rounded-lg border border-(--border) bg-(--surface) overflow-hidden">
        <div class="flex flex-wrap justify-between items-center gap-4 p-5">
          <div>
            <h2>Expenses</h2>
            <p class="text-(--muted)">
              {{ record.expenses.length }} active charge(s) · Total {{ record.cost | currency }}
            </p>
          </div>
          @if (lifecycleActions.canManage(resource)) {
            <button pButton icon="pi pi-plus" (click)="edit(true)">Add Expense</button>
          }
        </div>
        @if (record.expenses.length) {
          <app-data-table resource="expenses" [rows]="record.expenses" [columns]="columns" />
        } @else {
          <p class="p-5 text-(--muted)">No expenses recorded. Total cost is $0.</p>
        }
      </section>
    }
  `,
})
export class MaintenanceDetail extends ResourceDetailBase<MaintenanceRecord, MaintenanceService> {
  readonly columns = expenseColumns;
  constructor() {
    super(AppRessource.MAINTENANCE, inject(MaintenanceService));
  }
  edit(addExpense = false) {
    this.actionService.open('Edit Maintenance', this.recordId(), { addExpense });
  }
}
