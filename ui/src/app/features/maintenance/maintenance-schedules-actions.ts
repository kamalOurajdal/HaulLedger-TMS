import { FormMode } from '../../shared/forms/form-dialog-data';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { MaintenanceSchedule } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceForm } from './maintenance-form/maintenance-form';
import { MaintenanceScheduleForm } from './maintenance-schedule-form/maintenance-schedule-form';

@Injectable()
export class MaintenanceSchedulesActions {
  readonly maintenanceSchedulesTableActions: TableAction<MaintenanceSchedule>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit schedule',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceScheduleForm, {
          header: 'Edit Maintenance Schedule',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log service',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'ACTIVE',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceForm, {
          header: 'Add Maintenance',
          data: { mode: FormMode.Create, values: { scheduleId: row.id } },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteSchedule(row),
    },
  ];
  readonly commands = inject(ActionsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(MaintenanceService);
  private readonly actionRouter = inject(Router);

  deleteSchedule(row: MaintenanceSchedule) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete maintenance schedule?',
        message: 'You are about to delete this maintenance schedule.',
        effects: [
          'The schedule will be deleted and future reminders will stop.',
          'Completed maintenance records and their expenses are kept.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete maintenance schedule',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(
          this.resourceData.deleteSchedule(row.id),
          'Maintenance schedule deleted.',
        );
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'maintenance-schedules',
          row.id,
        );
      },
    );
  }
}
