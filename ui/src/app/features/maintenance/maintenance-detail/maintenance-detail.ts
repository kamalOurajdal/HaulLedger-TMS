import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RecordAction } from '../../../domain/models/record-state';
import { DataTable, TableAction } from '../../../shared/components/data-table';
import { expenseColumns } from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { DetailLoading } from '../../detail-loading';
import { Expense } from '../../expenses/expenses.models';
import { MaintenanceRecord } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';
@Component({
  selector: 'app-maintenance-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
    CommonModule,
    RouterLink,
    ButtonModule,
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
        @if (commands.canManage(resource)) {
          <button pButton (click)="edit()">Edit Maintenance</button>
          <div class="flex items-center gap-1">
            @for (action of maintenanceTableActions; track action) {
              @if (
                (action.allowedRoles | hasAccess) && (!action.visible || action.visible(record))
              ) {
                <button
                  pButton
                  type="button"
                  iconOnly
                  [pTooltip]="action.tooltip"
                  tooltipPosition="top"
                  [attr.aria-label]="action.tooltip || 'Row action'"
                  [severity]="action.severity || 'secondary'"
                  [variant]="action.variant || 'text'"
                  [disabled]="action.disabled ? action.disabled(record) : false"
                  (click)="$event.stopPropagation(); action.onClick(record)"
                >
                  <i [class]="action.icon" aria-hidden="true"></i>
                </button>
              }
            }
          </div>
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
          @if (commands.canManage(resource)) {
            <button pButton icon="pi pi-plus" (click)="edit(true)">Add Expense</button>
          }
        </div>
        @if (record.expenses.length) {
          <app-data-table
            [actions]="expensesTableActions"
            resource="expenses"
            [rows]="record.expenses"
            [columns]="columns"
          />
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

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly expensesTableActions: TableAction<Expense>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.id]),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Manage maintenance expenses',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !!row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.maintenanceRecordId!),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.EXPENSES, row, 'Expense', RecordAction.DELETE),
    },
    {
      icon: 'pi pi-minus-circle',
      tooltip: 'Remove driver adjustment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENSES,
          row,
          'Expense',
          RecordAction.REMOVE_ADJUSTMENT,
        ),
    },
  ];

  readonly maintenanceTableActions: TableAction<MaintenanceRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/maintenance', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id, { addExpense: true }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.MAINTENANCE,
          row,
          'MaintenanceRecord',
          RecordAction.DELETE,
        ),
    },
  ];
}
