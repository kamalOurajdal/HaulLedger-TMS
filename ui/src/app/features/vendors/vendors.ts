import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { Vendor } from './vendors.models';
import { VendorsService } from './vendors.service';

@Component({
  selector: 'app-vendors',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './vendors.html',
})
export class Vendors extends ResourcePageBase<
  Vendor,
  ObservableValue<ReturnType<VendorsService['stats']>>
> {
  constructor() {
    super(AppRessource.VENDORS, inject(VendorsService), { loadStats: false });
  }

  kind: 'customers' | 'vendors' = 'vendors';
  status = signal('ACTIVE');
  title = this.kind.charAt(0).toUpperCase() + this.kind.slice(1);
  action = 'Add Vendor';
  subtitle = 'The people and businesses that keep your fleet moving.';
  statuses() {
    return [...ENTITY_STATUSES];
  }

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly vendorsTableActions: TableAction<Vendor>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/vendors', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Vendor', row.id),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.ACTIVATE),
    },
  ];
}
