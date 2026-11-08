import { DocumentActionsService } from '../../features/documents/document-actions.service';
import { Injectable, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { LifecycleAction, lifecycleResource, resourcePath } from '../../domain/models/lifecycle';
import { Load, LoadStatus } from '../../features/loads/loads.models';
import { LoadsService } from '../../features/loads/loads.service';
import { AuthStore } from '../auth/auth-store';
import { Trip, TripLoad, TripExecutionMode, TripStatus } from '../../features/trips/trips.models';
import { TripsService } from '../../features/trips/trips.service';
import { AppRessource } from '../config/domain-options';
import {
  LoadAction,
  LoadActionHandlers,
  loadActionDefinitions,
  activeLoadAssignment,
  canDeliverLoad,
  canRemoveLoad,
  canDeleteLoad,
} from '../../features/loads/load-actions';
import {
  TripAction,
  TripActionHandlers,
  tripActionDefinitions,
  canStartTrip,
  canCompleteTrip,
  canDispatchTrip,
  removableTripLoads,
  canDeleteTrip,
} from '../../features/trips/trip-actions';
import { PerDiemEntry } from '../../features/per-diems/per-diems.models';
import { PerDiemsService } from '../../features/per-diems/per-diems.service';
import { ActionsService } from './actions.service';
import { LifecycleActionsService } from './lifecycle-actions.service';

/** Row workflows shared by resource lists and related-record tables. */
@Injectable({ providedIn: 'root' })
export class ResourceActionsService {
  private readonly actions = inject(ActionsService);
  readonly documentActions = inject(DocumentActionsService);
  private readonly lifecycle = inject(LifecycleActionsService);
  private readonly router = inject(Router);
  private readonly api = inject(ApiClient);
  private readonly loads = inject(LoadsService);
  private readonly auth = inject(AuthStore);
  private readonly trips = inject(TripsService);
  private readonly perDiems = inject(PerDiemsService);
  readonly tripExecution = signal<{ trip: Trip; mode: TripExecutionMode } | null>(null);
  readonly tripRemoval = signal<Trip | null>(null);
  private readonly clearExecution = effect(() => {
    this.auth.company();
    this.tripExecution.set(null);
    this.tripRemoval.set(null);
  });
  private executeTrip(id: string, mode: TripExecutionMode) {
    const companyId = this.auth.company()?.id;
    return this.actions.run(async () => {
      const trip = await firstValueFrom(this.trips.get(id));
      if (companyId !== this.auth.company()?.id) return;
      const allowed = mode === TripExecutionMode.START ? canStartTrip(trip) : canCompleteTrip(trip);
      if (!allowed) {
        this.actions.saved.next();
        throw new Error(
          'This trip is no longer eligible for that action. Review its current assignments and status.',
        );
      }
      this.tripExecution.set({ trip, mode });
    });
  }

  readonly loadHandlers: LoadActionHandlers = {
    [LoadAction.VIEW]: (load) => this.router.navigate(['/loads', load.id]),
    [LoadAction.EDIT]: (load) => this.actions.open('Edit Load', load.id),
    [LoadAction.ASSIGN]: (load) => this.actions.open('Dispatch Load', load.id),
    [LoadAction.REMOVE_FROM_TRIP]: (load) => this.removeLoad(load),
    [LoadAction.MARK_DELIVERED]: (load) => this.deliverLoad(load),
    [LoadAction.CREATE_INVOICE]: (load) =>
      this.actions.open('Create Invoice', load.id, {
        customerId: load.customerId,
        loadId: load.id,
      }),
    [LoadAction.DUPLICATE]: (load) => this.actions.open('Duplicate Load', load.id),
    [LoadAction.CANCEL]: (load) =>
      this.lifecycle.perform(AppRessource.LOADS, load, load.loadNumber, LifecycleAction.CANCEL),
  };
  readonly tripHandlers: TripActionHandlers = {
    [TripAction.VIEW]: (trip) => this.router.navigate(['/trips', trip.id]),
    [TripAction.EDIT]: (trip) => this.actions.open('Edit Trip', trip.id),
    [TripAction.ASSIGN_DRIVER]: (trip) => this.actions.open('Edit Trip', trip.id),
    [TripAction.ASSIGN_EQUIPMENT]: (trip) => this.actions.open('Edit Trip', trip.id),
    [TripAction.ADD_LOAD]: (trip) => this.actions.open('Assign Existing Load', trip.id),
    [TripAction.REMOVE_LOAD]: (trip) => this.tripRemoval.set(trip),
    [TripAction.DISPATCH]: (trip) =>
      this.confirmCommand(AppRessource.TRIPS, `Dispatch ${trip.tripNumber}?`, () =>
        canDispatchTrip(trip)
          ? this.mutate(
              this.trips.setTripStatus(trip.id, TripStatus.DISPATCHED),
              'Trip dispatched.',
            )
          : undefined,
      ),
    [TripAction.START]: (trip) => this.executeTrip(trip.id, TripExecutionMode.START),
    [TripAction.COMPLETE]: (trip) => this.executeTrip(trip.id, TripExecutionMode.COMPLETE),
    [TripAction.CANCEL]: (trip) =>
      this.lifecycle.perform(AppRessource.TRIPS, trip, trip.tripNumber, LifecycleAction.CANCEL),
    [TripAction.ADD_EXPENSE]: (trip) => this.openTripCost('Add Expense', trip),
    [TripAction.ADD_FUEL]: (trip) => this.openTripCost('Add Fuel', trip),
  };

  loadMenuItems(load: Load, handlers: LoadActionHandlers = this.loadHandlers): MenuItem[] {
    return [
      ...this.lifecycle.actionMenuItems(load, loadActionDefinitions, handlers),
      ...this.lifecycle.menuItems(
        AppRessource.LOADS,
        load,
        canDeleteLoad(load)
          ? [LifecycleAction.CANCEL]
          : [LifecycleAction.CANCEL, LifecycleAction.DELETE],
      ),
    ];
  }
  tripMenuItems(trip: Trip, handlers: TripActionHandlers = this.tripHandlers): MenuItem[] {
    return [
      ...this.lifecycle.actionMenuItems(trip, tripActionDefinitions, handlers),
      ...this.lifecycle.menuItems(
        AppRessource.TRIPS,
        trip,
        canDeleteTrip(trip)
          ? [LifecycleAction.CANCEL]
          : [LifecycleAction.CANCEL, LifecycleAction.DELETE],
      ),
    ];
  }
  private openTripCost(title: string, trip: Trip) {
    return this.actions.open(title, trip.id, {
      tripId: trip.id,
      truckId: trip.truckId,
      driverId: trip.driverId,
      trailerId: trip.trailerId ?? '',
    });
  }
  private confirmCommand(resource: AppRessource, message: string, command: () => unknown) {
    if (this.lifecycle.actionBusy() || !this.lifecycle.canManage(resource)) return;
    const companyId = this.auth.company()?.id;
    this.actions.confirm(message, () => {
      if (
        companyId === this.auth.company()?.id &&
        !this.lifecycle.busy() &&
        this.lifecycle.canManage(resource)
      )
        return command();
      return undefined;
    });
  }
  deliverLoad(load: Load) {
    const link = activeLoadAssignment(load);
    if (!load.id || !link?.tripId || !canDeliverLoad(load)) return;
    this.confirmCommand(AppRessource.LOADS, 'Mark this commercial load delivered?', () =>
      this.mutate(
        this.loads.update(load.id, LoadStatus.DELIVERED, link.tripId),
        'Load marked delivered.',
      ),
    );
  }
  removeLoad(load: Load) {
    const link = activeLoadAssignment(load);
    if (!load.id || !link?.tripId || !canRemoveLoad(load)) return;
    this.confirmCommand(
      AppRessource.LOADS,
      `Remove ${load.loadNumber} from its trip? The load will become available for dispatch again.`,
      () => this.mutate(this.loads.removeFromTrip(load.id, link.tripId), 'Load removed from trip.'),
    );
  }
  removeTripLoad(trip: Trip, link: TripLoad) {
    if (!trip.id || !removableTripLoads(trip).some((item) => item.id === link.id)) return;
    this.confirmCommand(
      AppRessource.TRIPS,
      `Remove ${link.load?.loadNumber ?? link.loadId} from ${trip.tripNumber}? The load will become available for dispatch again.`,
      async () => {
        await this.mutate(
          this.loads.removeFromTrip(link.loadId, trip.id),
          'Load removed from trip.',
        );
        this.tripRemoval.set(null);
      },
    );
  }

  perDiemMenuItems(row: PerDiemEntry): MenuItem[] {
    const editable = (entry: PerDiemEntry) => entry.status === 'SUGGESTED' && !entry.settlementId;
    return [
      ...this.lifecycle.actionMenuItems<PerDiemEntry, 'edit' | 'approve'>(
        row,
        [
          {
            id: 'edit',
            label: 'Edit',
            icon: 'pi pi-pencil',
            permission: AppRessource.PER_DIEMS,
            visible: editable,
          },
          {
            id: 'approve',
            label: 'Approve',
            icon: 'pi pi-check',
            permission: AppRessource.PER_DIEMS,
            visible: editable,
          },
        ],
        {
          edit: (entry) => this.actions.open('Edit Per Diem', entry.id),
          approve: (entry) =>
            this.confirmCommand(
              AppRessource.PER_DIEMS,
              `Approve the per diem for ${entry.date.slice(0, 10)}?`,
              () =>
                editable(entry)
                  ? this.mutate(this.perDiems.approve([entry.id]), 'Per diem approved.')
                  : undefined,
            ),
        },
      ),
      ...this.lifecycle.menuItems(AppRessource.PER_DIEMS, row),
    ];
  }

  menuItems(resource: string, row: ApiRecord): MenuItem[] {
    const resourceId = lifecycleResource(resource);
    if (!resourceId || !row['id']) return [];
    // Generic related tables are the API boundary; list/detail callers use typed methods.
    if (resourceId === AppRessource.LOADS) return this.loadMenuItems(row as Load);
    if (resourceId === AppRessource.TRIPS) return this.tripMenuItems(row as Trip);
    if (resourceId === AppRessource.PER_DIEMS) return this.perDiemMenuItems(row as PerDiemEntry);
    const key = resourcePath(resourceId);
    const items: MenuItem[] = [];
    const add = (label: string, command: () => unknown, icon = 'pi pi-arrow-right') =>
      items.push({
        label,
        icon,
        disabled: this.actions.mutating(),
        command: () => {
          void command();
        },
      });
    const open = (
      label: string,
      title: string,
      values: Record<string, string | number | boolean> = {},
    ) => add(label, () => this.actions.open(title, row['id'], values));
    const can = (area: AppRessource) => this.lifecycle.canManage(area);
    const upload = () => {
      if (can(AppRessource.DOCUMENTS))
        add('Upload document', () => this.documentActions.upload());
    };
    if (
      [
        'loads',
        'trips',
        'trucks',
        'trailers',
        'drivers',
        'customers',
        'vendors',
        'invoices',
        'expenses',
        'fuel',
        'maintenance',
        'settlements',
      ].includes(key)
    )
      add('View details', () => this.router.navigate(['/', key, row['id']]), 'pi pi-eye');

    switch (key) {
      case 'trucks':
      case 'trailers':
      case 'drivers':
      case 'customers':
      case 'vendors': {
        const name = {
          trucks: 'Truck',
          trailers: 'Trailer',
          drivers: 'Driver',
          customers: 'Customer',
          vendors: 'Vendor',
        }[key];
        const values = { [`${key.slice(0, -1)}Id`]: row['id'] };
        if (this.lifecycle.canManage(resourceId)) open('Edit', `Edit ${name}`);
        if (can(AppRessource.INVOICES)) {
          if (key === 'drivers') open('Create settlement', 'Create Settlement', values);
          if (key === 'customers') open('Create invoice', 'Create Invoice', values);
          if (['trucks'].includes(key)) open('Add fuel', 'Add Fuel', values);
          if (['trucks', 'trailers'].includes(key))
            open('Log maintenance', 'Add Maintenance', values);
        }
        break;
      }
      case 'invoices':
        if (can(AppRessource.INVOICES)) {
          if (row['status'] === 'DRAFT') {
            open('Edit', 'Edit Invoice');
            add('Mark sent', () =>
              this.actions.confirm('Mark this invoice as sent?', () =>
                this.mutate(
                  this.api.post(`invoices/${row['id']}/send`, {}),
                  'Invoice marked as sent.',
                ),
              ),
            );
          }
          if (!['DRAFT', 'PAID'].includes(row['status']) && Number(row['balance']) > 0)
            open('Record payment', 'Record Payment', {
              invoiceId: row['id'],
              amount: Number(row['balance']),
            });
        }
        break;
      case 'settlements':
        if (can(AppRessource.INVOICES)) {
          if (row['status'] === 'DRAFT')
            add('Approve', () =>
              this.actions.confirm('Approve this settlement?', () =>
                this.mutate(
                  this.api.post(`settlements/${row['id']}/approve`, {}),
                  'Settlement approved.',
                ),
              ),
            );
          if (row['status'] === 'APPROVED')
            add('Mark paid', () =>
              this.actions.confirm('Mark this settlement paid?', () =>
                this.mutate(
                  this.api.post(`settlements/${row['id']}/pay`, {
                    paidDate: new Date().toISOString(),
                  }),
                  'Settlement marked paid. No funds were transferred.',
                ),
              ),
            );
        }
        break;
      case 'expenses':
        if (row['maintenanceRecordId'] && can(AppRessource.MAINTENANCE))
          add('Manage maintenance expenses', () =>
            this.actions.open('Edit Maintenance', row['maintenanceRecordId']),
          );
        upload();
        break;
      case 'maintenance':
        if (can(AppRessource.MAINTENANCE)) {
          open('Edit', 'Edit Maintenance');
          open('Add expense', 'Edit Maintenance', { addExpense: true });
        }
        break;
      case 'maintenance-schedules':
        if (can(AppRessource.MAINTENANCE_SCHEDULES)) {
          open('Edit schedule', 'Edit Maintenance Schedule');
          if (row['status'] === 'ACTIVE')
            open('Log service', 'Add Maintenance', { scheduleId: row['id'] });
        }
        break;
      case 'fuel':
        if (row['expenseId'])
          add('View expense', () => this.router.navigate(['/expenses', row['expenseId']]));
        if (row['expenseId']) upload();
        break;
      case 'payments':
        if (row['customerId'])
          add('View customer', () => this.router.navigate(['/customers', row['customerId']]));
        break;
      case 'documents':
        add('Review', () =>
          this.router.navigate(['/documents'], { queryParams: { documentId: row['id'] } }),
        );
        if (can(AppRessource.DOCUMENTS) && row['status'] === 'UPLOADED')
          add('Mark verified', () =>
            this.actions.run(() =>
              this.mutate(
                this.api.patch(`documents/${row['id']}`, { status: 'VERIFIED' }),
                'Document verified.',
              ),
            ),
          );
        break;
    }
    return [...items, ...this.lifecycle.menuItems(resourceId, { ...row, id: row['id'] })];
  }

  private async mutate(request: Observable<unknown>, message: string) {
    const companyId = this.auth.company()?.id;
    await firstValueFrom(request);
    if (companyId !== this.auth.company()?.id) return;
    this.actions.saved.next();
    this.actions.notify(message);
  }
}
