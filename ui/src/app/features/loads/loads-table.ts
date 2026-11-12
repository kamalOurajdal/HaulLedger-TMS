import { CommonModule } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { canAssignTrip } from '../trips/trip-rules';
import { Trip } from '../trips/trips.models';
import { loadView } from './load-presentation';
import { canRemoveLoad } from './load-rules';
import { LoadsActions } from './loads-actions';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';
import { AssignLoadForm } from './assign-load/assign-load';

@Component({
  providers: [LoadsActions],
  selector: 'app-loads-table',
  imports: [
    RouterLink,
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    DatePickerModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    TabsModule,
    DataTable,
    ...SHARED,
  ],
  templateUrl: './loads-table.html',
})
export class LoadsTable extends ResourceTableBase<Load> {
  readonly rowActions = inject(LoadsActions);
  readonly loadsTableActions = this.rowActions.loadsTableActions;
  removeLoad = this.rowActions.removeLoad.bind(this.rowActions);

  readonly tripContext = input<Trip>();
  readonly readLoadView = loadView;
  canRemove(load: Load) {
    return this.auth.hasAccess(['OWNER', 'ADMIN', 'DISPATCHER']) && canRemoveLoad(load);
  }
  canAddLoad() {
    const trip = this.tripContext();
    return !!trip && this.auth.hasAccess(['OWNER', 'ADMIN', 'DISPATCHER']) && canAssignTrip(trip);
  }
  assignLoad() {
    const tripId = this.tripContext()?.id;
    if (!tripId) return;
    this.commands.show(AssignLoadForm, {
      header: 'Assign Existing Load',
      data: { context: tripId },
    });
  }
  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }

  readonly commands = inject(ActionsService);
}
