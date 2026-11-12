import { FormMode } from '../../../shared/forms/form-dialog-data';
import { MaintenanceForm } from '../../maintenance/maintenance-form/maintenance-form';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { TruckForm } from '../truck-form/truck-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { ExpensesTable } from '../../expenses/expenses-table';
import { FuelTable } from '../../fuel/fuel-table';
import { LoadsTable } from '../../loads/loads-table';
import { MaintenanceTable } from '../../maintenance/maintenance-table';
import { TripsTable } from '../../trips/trips-table';
import { TrucksActions } from '../trucks-actions';
import { Truck } from '../trucks.models';
import { TrucksService } from '../trucks.service';

@Component({
  providers: [TrucksActions],
  selector: 'app-truck-detail',
  imports: [
    TripsTable,
    MaintenanceTable,
    LoadsTable,
    FuelTable,
    ExpensesTable,
    DocumentsTable,

    DialogModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
  ],
  templateUrl: './truck-detail.html',
})
export class TruckDetail extends ResourceDetailBase<Truck, TrucksService> {
  readonly TruckForm = TruckForm;
  readonly FormMode = FormMode;
  readonly ExpenseForm = ExpenseForm;
  readonly MaintenanceForm = MaintenanceForm;
  readonly rowActions = inject(TrucksActions);
  readonly trucksTableActions = this.rowActions.trucksTableActions;

  constructor() {
    super(AppRessource.TRUCKS, inject(TrucksService));
  }

  readonly recordLabel = recordLabel;
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.financials());
  }
  readonly a = this.actionService;
  router = inject(Router);
  truck = this.readDetail;
  finance = computed(() => this.readEntityFinance('truck', this.truck()?.id ?? ''));
  reviewDocuments() {
    this.router.navigate(['/documents']);
  }

  readonly commands = inject(ActionsService);
}
