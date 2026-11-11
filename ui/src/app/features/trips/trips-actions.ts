import { effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { LoadsService } from '../loads/loads.service';
import {
  canAssignTrip,
  canCompleteTrip,
  canDispatchTrip,
  canEditTrip,
  canStartTrip,
  removableTripLoads,
} from './trip-rules';

import { AppRessource } from '../../core/config/domain-options';
import { TableAction } from '../../shared/components/data-table';

import { Trip, TripExecutionMode, TripLoad, TripStatus } from './trips.models';
import { TripsService } from './trips.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class TripsActions {
  readonly tripsTableActions: TableAction<Trip>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trips', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canEditTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Trip', row.id),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Assign Existing Load', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Dispatch trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canDispatchTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.TRIPS, `Dispatch ${row.tripNumber}?`, () =>
          this.commands.mutate(
            this.tripData.setTripStatus(row.id, TripStatus.DISPATCHED),
            'Trip dispatched.',
          ),
        ),
    },
    {
      icon: 'pi pi-play',
      tooltip: 'Start trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canStartTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.START),
    },
    {
      icon: 'pi pi-check-circle',
      tooltip: 'Complete trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canCompleteTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.COMPLETE),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Add expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Add Expense', row.id, {
          tripId: row.id,
          truckId: row.truckId,
          driverId: row.driverId,
          trailerId: row.trailerId ?? '',
        }),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Add Fuel', row.id, {
          tripId: row.id,
          truckId: row.truckId,
          driverId: row.driverId,
          trailerId: row.trailerId ?? '',
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRIPS, row, row.tripNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRIPS, row, row.tripNumber, RecordAction.CANCEL),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly tripData = inject(TripsService);
  private executeTrip(id: string, mode: TripExecutionMode) {
    const companyId = this.actionAuth.company()?.id;
    return this.commands.run(async () => {
      const trip = await firstValueFrom(this.tripData.get(id));
      if (companyId !== this.actionAuth.company()?.id) return;
      if (!this.commands.canManage(AppRessource.TRIPS)) return;
      if (!(mode === TripExecutionMode.START ? canStartTrip(trip) : canCompleteTrip(trip))) {
        this.commands.saved.next();
        throw new Error(
          'This trip is no longer eligible for that action. Review its current assignments and status.',
        );
      }
      this.tripExecution.set({ trip, mode });
    });
  }
  private readonly actionAuth = inject(AuthStore);
  readonly tripExecution = signal<{ trip: Trip; mode: TripExecutionMode } | null>(null);
  private readonly clearTripSelection = effect(() => {
    this.actionAuth.company();
    this.tripExecution.set(null);
  });
  removeTripLoad(trip: Trip, link: TripLoad) {
    if (!removableTripLoads(trip).some((item) => item.id === link.id)) return;
    this.commands.confirmFor(
      AppRessource.TRIPS,
      `Remove ${link.load?.loadNumber ?? link.loadId} from ${trip.tripNumber}? The load will become available for dispatch again.`,
      async () => {
        await this.commands.mutate(
          this.tripLoads.removeFromTrip(link.loadId, trip.id),
          'Load removed from trip.',
        );
      },
    );
  }
  private readonly tripLoads = inject(LoadsService);
}
