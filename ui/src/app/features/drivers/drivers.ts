import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { DriversService } from './drivers.service';

import { DRIVER_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { driverCompliance, formatPayConfig } from '../../core/utils/driver';

@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: DriversService }],
  selector: 'app-drivers',
  imports: [
    RouterLink,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './drivers.html',
})
export class Drivers {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status(),
  }));
  data = inject(DriversService);
  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...DRIVER_STATUSES];
  rows = computed(() =>
    this.data.drivers().map((driver) => {
      const trip = this.data.getActiveTripForDriver(driver.id);
      const stats = this.data.driverMonthStats(driver.id);
      const compliance = driverCompliance(driver, this.data.driverDefaults().complianceWarningDays);
      return {
        ...driver,
        currentTruck: trip ? this.data.label(trip.truckId, 'truck') : 'Available',
        currentTrip: trip?.tripNumber || 'No Active Trip',
        tripId: trip?.id || '',
        truckId: trip?.truckId || '',
        loadsThisMonth: stats.loads,
        milesThisMonth: stats.miles,
        defaultPay: formatPayConfig(driver),
        compliance: compliance.label,
        availability: this.data.isDriverAvailable(driver.id)
          ? 'Available'
          : trip
            ? `On Trip ${trip.tripNumber}`
            : driver.status,
      };
    }),
  );
  filtered = computed(() => this.rows());
  activeCount = computed(() => this.data.drivers().filter((row) => row.status === 'ACTIVE').length);
  onTripCount = computed(
    () => this.data.drivers().filter((row) => !!this.data.getActiveTripForDriver(row.id)).length,
  );
  availableCount = computed(
    () => this.data.drivers().filter((row) => this.data.isDriverAvailable(row.id)).length,
  );
  attentionCount = computed(
    () =>
      this.rows().filter(
        (row) => row.compliance === 'Attention Needed' || row.compliance === 'Expiring Soon',
      ).length,
  );
  pendingSettlements = computed(
    () => this.data.settlements().filter((row) => row.status !== 'PAID').length,
  );
  columns: Column[] = [
    { field: 'firstName', label: 'Driver', type: 'link', route: '/drivers', idField: 'id' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'engagement', label: 'Engagement' },
    { field: 'currentTruck', label: 'Current truck' },
    {
      field: 'currentTrip',
      label: 'Current trip',
      type: 'link',
      route: '/trips',
      idField: 'tripId',
    },
    { field: 'loadsThisMonth', label: 'Loads this month', type: 'number' },
    { field: 'milesThisMonth', label: 'Miles this month', type: 'number' },
    { field: 'defaultPay', label: 'Default pay' },
    { field: 'compliance', label: 'Compliance', type: 'status' },
  ];
}
