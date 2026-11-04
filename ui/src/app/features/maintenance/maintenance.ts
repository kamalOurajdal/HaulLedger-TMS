import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Subject, combineLatest, startWith, switchMap } from 'rxjs';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/record-label';
import { MaintenanceRecord } from './maintenance.models';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { repeatLabel } from './schedule-fields/schedule-fields';
import { MaintenanceService } from './maintenance.service';
import { AppRessource } from '../../core/config/domain-options';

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
  readonly lifecycle = inject(LifecycleActionsService);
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
}
