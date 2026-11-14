import { FormMode } from '../../../shared/forms/form-dialog-data';
import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { DetailLoading } from '../../detail-loading';
import { ExpensesTable } from '../../expenses/expenses-table';
import { MaintenanceActions } from '../maintenance-actions';
import { MaintenanceDeleteDialog } from '../maintenance-delete-dialog';
import { MaintenanceRecord } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';
import { MaintenanceForm } from '../maintenance-form/maintenance-form';
@Component({
  providers: [MaintenanceActions],
  selector: 'app-maintenance-detail',
  imports: [
    MaintenanceDeleteDialog,
    ExpensesTable,
    CommonModule,
    RouterLink,
    ButtonModule,

    RemotePageState,
    DetailLoading,
    ...SHARED,
  ],
  template: `
    <div appDetailPage>
      <a
        routerLink="/maintenance"
        class="mb-5 inline-flex items-center gap-2 text-sm text-(--muted) hover:text-(--accent)"
        ><i class="pi pi-arrow-left text-xs" aria-hidden="true"></i>All maintenance</a
      >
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
          @if (commands.canManage(resource)) {
            <button pButton (click)="edit()">Edit Maintenance</button>
            <app-record-actions [actions]="maintenanceTableActions" [record]="record" />
          }
        </app-page-header>
        <section appDetailSection class="mb-5">
          <h2>Service details</h2>
          <dl appDetailFields class="sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt>Service date</dt>
              <dd>{{ record.serviceDate | date }}</dd>
            </div>
            <div>
              <dt>Equipment</dt>
              <dd>{{ record.truck?.unitNumber || record.trailer?.unitNumber || '—' }}</dd>
            </div>
            <div>
              <dt>Service provider</dt>
              <dd>{{ record.vendor?.name || '—' }}</dd>
            </div>
            <div>
              <dt>Odometer</dt>
              <dd>{{ record.odometer == null ? '—' : (record.odometer | number) }}</dd>
            </div>
            <div>
              <dt>Next due mileage</dt>
              <dd>{{ record.nextDueMiles == null ? '—' : (record.nextDueMiles | number) }}</dd>
            </div>
            <div>
              <dt>Next due date</dt>
              <dd>{{ record.nextDueDate ? (record.nextDueDate | date) : '—' }}</dd>
            </div>
          </dl>
          @if (record.description) {
            <p class="mt-5 whitespace-pre-wrap">{{ record.description }}</p>
          }
        </section>
        <section class="min-w-0 rounded-xl border border-(--border) bg-(--surface) overflow-hidden">
          <div class="flex flex-wrap justify-between items-center gap-4 p-5">
            <div>
              <h2>Expenses</h2>
              <p class="text-(--muted)">
                {{ record.expenses.length }} active charge(s) · Total {{ record.cost | currency }}
              </p>
            </div>
            @if (commands.canManage(resource)) {
              <button pButton icon="pi pi-plus" (click)="edit(true)">Add Expense</button>
            }
          </div>
          @if (record.expenses.length) {
            <app-expenses-table
              [fixedFilters]="{ maintenanceRecordId: recordId() }"
              [refreshKey]="refreshTick()"
            />
          } @else {
            <app-empty
              title="No expenses recorded"
              description="Total cost is $0. Add an expense to record a charge for this service."
            />
          }
        </section>
      }

      @if (!loading() && !error() && !readDetail()) {
        <app-empty
          title="Maintenance record not found"
          description="Return to maintenance to choose an existing record."
        />
      }
      @if (rowActions.deletion()) {
        <app-maintenance-delete-dialog />
      }
    </div>
  `,
})
export class MaintenanceDetail extends ResourceDetailBase<MaintenanceRecord, MaintenanceService> {
  readonly rowActions = inject(MaintenanceActions);
  private readonly clearDeletion = effect(() => {
    this.recordId();
    this.rowActions.deletion.set(null);
  });
  readonly maintenanceTableActions = this.rowActions.maintenanceTableActions;

  constructor() {
    super(AppRessource.MAINTENANCE, inject(MaintenanceService));
  }
  edit(addExpense = false) {
    this.actionService.show(MaintenanceForm, {
      header: 'Edit Maintenance',
      data: { mode: FormMode.Edit, recordId: this.recordId(), values: { addExpense } },
    });
  }

  readonly commands = inject(ActionsService);
}
