import { DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { CommandFailure, commandFailure } from '../../shared/utils/command-failure';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { LoadsService } from '../loads/loads.service';
import { canCancelTrip, tripCancellationValidation, tripHasStarted } from './trip-cancellation';
import {
  canAssignTrip,
  canDispatchTrip,
  canEditTrip,
  canReopenTrip,
  removableTripLoads,
} from './trip-rules';

import { TableAction } from '../../shared/components/data-table';

import { ExpenseForm } from '../expenses/expense-form/expense-form';
import { FuelForm } from '../fuel/fuel-form/fuel-form';
import { AssignLoadForm } from '../loads/assign-load/assign-load';
import { TripForm } from './trip-form/trip-form';
import {
  CompleteTripInput,
  LoadCompletionOutcome,
  Trip,
  TripExecutionMode,
  TripLoad,
  TripLoadStatus,
  TripStatus,
} from './trips.models';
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
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => canEditTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(TripForm, {
          header: 'Edit Trip',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add loads',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => canAssignTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(AssignLoadForm, {
          header: 'Assign Existing Load',
          data: { tripId: row.id },
        }),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Dispatch trip',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => canDispatchTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.dispatchTrip(row),
    },
    {
      icon: 'pi pi-play',
      tooltip: 'Start trip',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(row.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.START),
    },
    {
      icon: 'pi pi-check-circle',
      tooltip: 'Complete trip',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => row.status === TripStatus.IN_PROGRESS,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.COMPLETE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reopen Trip',
      allowedRoles: DISPATCH_ROLES,
      visible: canReopenTrip,
      disabled: () => this.commands.actionBusy(),
      loading: (row) => this.reopeningTripId() === row.id,
      onClick: (row) => this.reopenTrip(row),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Add expense',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(ExpenseForm, {
          header: 'Add Expense',
          data: {
            mode: FormMode.Create,
            values: {
              tripId: row.id,
              truckId: row.truckId,
              driverId: row.driverId,
              trailerId: row.trailerId ?? '',
            },
          },
        }),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(FuelForm, {
          header: 'Add Fuel',
          data: {
            mode: FormMode.Create,
            values: {
              tripId: row.id,
              truckId: row.truckId,
              driverId: row.driverId,
              trailerId: row.trailerId ?? '',
            },
          },
        }),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => row.status != TripStatus.CANCELLED,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.cancelTrip(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteTrip(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private executeTrip(id: string, mode: TripExecutionMode) {
    const companyId = this.permissions.company()?.id;
    return this.commands.run(async () => {
      const trip = await firstValueFrom(this.resourceData.get(id));
      if (companyId !== this.permissions.company()?.id) return;
      if (!this.destroy.destroyed) this.tripExecution.set({ trip, mode });
    });
  }
  readonly tripExecution = signal<{ trip: Trip; mode: TripExecutionMode } | null>(null);
  private readonly clearTripSelection = effect(() => {
    this.permissions.company();
    this.tripExecution.set(null);
  });
  removeTripLoad(trip: Trip, link: TripLoad) {
    if (
      !this.permissions.hasAccess(DISPATCH_ROLES) ||
      !removableTripLoads(trip).some((item) => item.id === link.id)
    )
      return;
    this.commands.confirm(
      {
        header: 'Remove load from trip?',
        message: `Remove ${link.load?.loadNumber ?? link.loadId} from ${trip.tripNumber}?`,
        effects: [
          'Eligible unsettled load earnings will be removed. Invoice, settlement, or protected compensation records may block removal.',
          'Loads marked delivered only by this historical assignment become available when safe. Genuine deliveries stay delivered.',
          'The trip status, actual dates, and odometer readings are preserved.',
        ],
        acceptLabel: 'Remove load',
      },
      async () => {
        if (
          !this.permissions.hasAccess(DISPATCH_ROLES) ||
          !removableTripLoads(trip).some((item) => item.id === link.id)
        )
          return;
        await this.commands.mutate(
          this.tripLoads.removeFromTrip(link.loadId, trip.id),
          'Load removed from trip.',
        );
      },
    );
  }
  private readonly tripLoads = inject(LoadsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(TripsService);
  readonly reopeningTripId = signal<string | null>(null);

  reopenTrip(trip: Trip) {
    if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canReopenTrip(trip)) return;
    this.commands.confirm(
      {
        header: 'Reopen Trip?',
        message:
          'This trip will return to In Progress. Its completion date and end odometer will be cleared. Existing expenses, fuel transactions, and delivered Loads will remain unchanged.',
        effects: [
          'Eligible unsettled trip and mileage earnings and automatic per diem suggestions will be removed. Delivered-load earnings are preserved.',
          'Protected completion-dependent financial records or conflicting truck, driver, or trailer assignments must be resolved first.',
        ],
        acceptLabel: 'Reopen Trip',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canReopenTrip(trip)) return;
        this.reopeningTripId.set(trip.id);
        try {
          await this.commands.mutate(
            this.resourceData.reopen(trip.id),
            'Trip reopened. Transportation is in progress.',
          );
        } finally {
          this.reopeningTripId.set(null);
        }
      },
    );
  }

  deleteTrip(row: Trip) {
    if (!row.id) return;
    this.commands.confirm(
      {
        header: 'Delete trip?',
        message: 'You are about to delete this trip.',
        effects: [
          'Assignments and eligible generated earnings will be removed. Loads and genuine delivery statuses are retained.',
          'Expenses, fuel, per diems, invoices, and settlement history may block deletion. The server will explain any dependencies.',
          'Current truck odometer readings and audit history are preserved. Retained documents are archived.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete trip',
      },
      async () => {
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Trip deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'trips',
          row.id,
        );
      },
    );
  }
  dispatchTrip(row: Trip) {
    if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canDispatchTrip(row)) return;
    this.commands.confirm(`Dispatch ${row.tripNumber}?`, () => {
      if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canDispatchTrip(row)) return;
      return this.commands.mutate(
        this.resourceData.setTripStatus(row.id, TripStatus.DISPATCHED),
        'Trip dispatched.',
      );
    });
  }

  readonly cancellation = signal<Trip | null>(null);
  readonly cancellationError = signal<CommandFailure | null>(null);
  private cancellationCompany = this.permissions.company()?.id;
  private readonly cancelContext = effect(() => {
    const companyId = this.permissions.company()?.id;
    if (companyId === this.cancellationCompany) return;
    this.cancellationCompany = companyId;
    this.cancellation.set(null);
    this.cancellationError.set(null);
    this.executionError.set(null);
  });
  private readonly destroy = inject(DestroyRef);

  cancellationEffects(trip: Trip) {
    const active = (trip.tripLoad_trip ?? []).filter((link) =>
      [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED, TripLoadStatus.IN_PROGRESS].includes(
        link.status,
      ),
    ).length;
    return [
      `Uncompleted load(s) will become available for dispatch.`,
      `Active expense(s) and fuel purchase(s) will remain.`,
      'Mileage, documents, and completed deliveries will be retained.',
    ];
  }

  async cancelTrip(row: Trip) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    const companyId = this.permissions.company()?.id;
    let current: Trip | undefined;
    const loaded = await this.commands.run(async () => {
      current = await firstValueFrom(this.resourceData.get(row.id));
    });
    if (
      !loaded ||
      !current ||
      this.destroy.destroyed ||
      companyId !== this.permissions.company()?.id ||
      !this.permissions.hasAccess(DISPATCH_ROLES)
    )
      return;
    const trip = current;
    if (!canCancelTrip(trip)) {
      await this.commands.run(() => {
        throw new Error('Only planned, dispatched, or in-progress trips can be cancelled.');
      });
      return;
    }
    this.cancellationError.set(null);
    if (tripHasStarted(trip)) {
      this.cancellation.set(trip);
      return;
    }
    this.commands.confirm(
      {
        header: `Cancel ${trip.tripNumber}?`,
        message: 'Cancel this trip and preserve its operational and financial history.',
        effects: [
          `Uncompleted load(s) will become available for dispatch.`,
          `Active expense(s) and fuel purchase(s) will remain.`,
          'Mileage, documents, and completed deliveries will be retained.',
        ],
        warning: 'This trip will no longer be available for dispatch.',
        acceptLabel: 'Cancel trip',
      },
      () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canCancelTrip(trip)) return;
        return this.commands.mutate(this.resourceData.cancel(trip.id), 'Trip cancelled.');
      },
    );
  }

  submitCancellation(input: Pick<CompleteTripInput, 'endDate' | 'endOdometer'>) {
    if (this.cancellationCompany !== this.permissions.company()?.id) return;
    const trip = this.cancellation();
    if (!trip || !this.permissions.hasAccess(DISPATCH_ROLES) || !canCancelTrip(trip)) return;
    const companyId = this.permissions.company()?.id;
    this.cancellationError.set(null);
    return this.commands.run(async () => {
      try {
        const error = tripCancellationValidation(trip, input.endDate, Number(input.endOdometer));
        if (error) throw new Error(error);
        await this.commands.mutate(this.resourceData.cancel(trip.id, input), 'Trip cancelled.');
        if (companyId === this.permissions.company()?.id) this.cancellation.set(null);
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.cancellationError.set(commandFailure(error));
        throw error;
      }
    });
  }

  submitExecution(
    trip: Trip,
    mode: TripExecutionMode,
    date: string,
    odometer: string,
    loadOutcomes: LoadCompletionOutcome[] = [],
  ) {
    if (this.cancellationCompany !== this.permissions.company()?.id) return Promise.resolve(false);
    this.executionError.set(null);
    const companyId = this.permissions.company()?.id;
    return this.commands.run(async () => {
      try {
        const request =
          mode === TripExecutionMode.START
            ? this.resourceData.startTrip(trip.id, { startDate: date, startOdometer: odometer })
            : this.resourceData.completeTrip(trip.id, {
                endDate: date,
                endOdometer: odometer,
                loadOutcomes,
                expectedUpdatedAt: trip.updatedAt,
              });
        await this.commands.mutate(
          request,
          mode === TripExecutionMode.START ? 'Trip started.' : 'Trip completed.',
        );
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.executionError.set(commandFailure(error));
        throw error;
      }
    });
  }
  readonly executionError = signal<CommandFailure | null>(null);
}
