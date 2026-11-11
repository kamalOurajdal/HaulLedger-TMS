import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { financialSummary } from '../../shared/utils/financial-summary';
import { recordLabel } from '../../shared/utils/record-label';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';

@Component({
  selector: 'app-trailers',
  imports: [
    HasAccessPipe,
    TooltipModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
  ],
  templateUrl: './trailers.html',
})
export class Trailers extends ResourcePageBase<
  Trailer,
  ObservableValue<ReturnType<TrailersService['stats']>>
> {
  constructor() {
    super(AppRessource.TRAILERS, inject(TrailersService));
  }

  protected override additionalFilters() {
    return {
      status:
        this.status() === 'ACTIVE_FLEET'
          ? undefined
          : this.status()?.toUpperCase().replaceAll(' ', '_'),
      purpose: this.status() === 'ACTIVE_FLEET' ? 'active' : undefined,
    };
  }

  readonly recordLabel = recordLabel;
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.rows().find((trailer) => trailer.id === id)?.financials);
  }
  status = signal('');
  statuses = [...ASSET_STATUSES];
  cards = computed(() =>
    this.rows().map((trailer) => {
      const trip = trailer.currentTrip;
      return {
        ...trailer,
        truck: this.recordLabel(trip?.truck),
        driver: this.recordLabel(trip?.driver),
        tripId: trip?.id || '',
        tripNumber: trip?.tripNumber || '',
        finance: this.readEntityFinance('trailer', trailer.id),
        inspectionDue: Date.parse(trailer.inspectionExpiration ?? '') <= Date.now(),
      };
    }),
  );
  filtered = computed(() => this.cards());

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly trailersTableActions: TableAction<Trailer>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trailers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Trailer', row.id),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log maintenance',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Maintenance', row.id, { trailerId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRAILERS, row, row.unitNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRAILERS, row, row.unitNumber, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRAILERS, row, row.unitNumber, RecordAction.ACTIVATE),
    },
  ];
}
