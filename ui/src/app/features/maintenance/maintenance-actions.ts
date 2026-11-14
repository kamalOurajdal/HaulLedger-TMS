import { DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { CommandFailure, commandFailure } from '../../shared/utils/command-failure';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { MaintenanceForm } from './maintenance-form/maintenance-form';
import { MaintenanceRecord } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class MaintenanceActions {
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
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceForm, {
          header: 'Edit Maintenance',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add expense',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceForm, {
          header: 'Edit Maintenance',
          data: { mode: FormMode.Edit, recordId: row.id, values: { addExpense: true } },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteMaintenance(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(MaintenanceService);
  readonly deletion = signal<MaintenanceRecord | null>(null);
  readonly deletionError = signal<CommandFailure | null>(null);
  private readonly destroy = inject(DestroyRef);
  private deletionCompany = this.permissions.company()?.id;
  private readonly deletionContext = effect(() => {
    const companyId = this.permissions.company()?.id;
    if (companyId === this.deletionCompany) return;
    this.deletionCompany = companyId;
    this.deletion.set(null);
    this.deletionError.set(null);
  });

  async deleteMaintenance(row: MaintenanceRecord) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    const companyId = this.permissions.company()?.id;
    await this.commands.run(async () => {
      const record = await firstValueFrom(this.resourceData.get(row.id));
      if (
        this.destroy.destroyed ||
        companyId !== this.permissions.company()?.id ||
        !this.permissions.hasAccess(ACCOUNTING_ROLES)
      )
        return;
      this.deletionError.set(null);
      this.deletion.set(record);
    });
  }

  submitDeletion() {
    if (this.deletionCompany !== this.permissions.company()?.id) return;
    const record = this.deletion();
    if (!record || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    const companyId = this.permissions.company()?.id;
    this.deletionError.set(null);
    return this.commands.run(async () => {
      try {
        await this.commands.mutate(
          this.resourceData.delete(record.id),
          'Maintenance record and linked expenses deleted.',
        );
        if (companyId !== this.permissions.company()?.id) return;
        this.deletion.set(null);
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'maintenance',
          record.id,
        );
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.deletionError.set(commandFailure(error));
        throw error;
      }
    });
  }
}
