import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Subject, combineLatest, startWith, switchMap } from 'rxjs';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { Column, DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { requestState } from '../../shared/utils/request-state';
import { MaintenanceRecord, MaintenanceSchedule } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';
import { repeatLabel } from './schedule-fields/schedule-fields';

@Component({
  selector: 'app-maintenance',
  imports: [RemotePageState, CommonModule, FormsModule, ButtonModule, ...SHARED, DataTable],
  templateUrl: './maintenance.html',
})
export class MaintenancePage extends ResourcePageBase<
  MaintenanceRecord,
  ObservableValue<ReturnType<MaintenanceService['stats']>>
> {
  constructor() {
    super(AppRessource.MAINTENANCE, inject(MaintenanceService));
  }

  readonly recordLabel = recordLabel;
  data = inject(MaintenanceService);
  AppRessource = AppRessource;
  readonly schedulePages = new Subject<{ page: number; pageSize: number }>();
  readonly scheduleFilters = resourceFilterState(AppRessource.MAINTENANCE_SCHEDULES);
  readonly scheduleState = toSignal(
    combineLatest([
      toObservable(this.refreshTick),
      toObservable(this.auth.company),
      toObservable(this.scheduleFilters.query),
    ]).pipe(
      switchMap(([, , sort]) =>
        this.schedulePages.pipe(
          startWith({ page: 1, pageSize: 10 }),
          switchMap((page) => requestState(this.data.schedules({ ...page, ...sort }))),
        ),
      ),
    ),
  );
  readonly readSchedules = computed(() => this.scheduleState()?.value?.data ?? []);
  history = computed(() => this.rows());
  schedule = computed(() =>
    this.readSchedules().map((s) => ({
      ...s,
      equipment: s.truckId ? this.recordLabel(s.truck) : this.recordLabel(s.trailer),
      repeat: repeatLabel(s),
      due:
        [
          s.nextDueMileage == null ? '' : Number(s.nextDueMileage).toLocaleString() + ' mi',
          s.nextDueDate?.slice(0, 10) ?? '',
        ]
          .filter(Boolean)
          .join(' or ') || '—',
    })),
  );
  scheduleColumns: Column[] = [
    { field: 'equipment', label: 'Equipment' },
    { field: 'serviceType', label: 'Service' },
    { field: 'due', label: 'Next due' },
    { field: 'repeat', label: 'Repeats' },
    { field: 'status', label: 'Status', type: 'status' },
  ];

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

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

  readonly maintenanceSchedulesTableActions: TableAction<MaintenanceSchedule>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit schedule',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance Schedule', row.id),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log service',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'ACTIVE',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Maintenance', row.id, { scheduleId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.MAINTENANCE_SCHEDULES,
          row,
          'MaintenanceSchedule',
          RecordAction.DELETE,
        ),
    },
  ];
}
