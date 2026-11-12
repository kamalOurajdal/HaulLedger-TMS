import { FormMode } from '../../../shared/forms/form-dialog-data';
import { MaintenanceForm } from '../../maintenance/maintenance-form/maintenance-form';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { TrailerForm } from '../trailer-form/trailer-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { ExpensesTable } from '../../expenses/expenses-table';
import { LoadsTable } from '../../loads/loads-table';
import { MaintenanceTable } from '../../maintenance/maintenance-table';
import { TripsTable } from '../../trips/trips-table';
import { TrailersActions } from '../trailers-actions';
import { Trailer } from '../trailers.models';
import { TrailersService } from '../trailers.service';

@Component({
  providers: [TrailersActions],
  selector: 'app-trailer-detail',
  imports: [
    TripsTable,
    MaintenanceTable,
    LoadsTable,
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

    RelationshipStrip,
  ],
  templateUrl: './trailer-detail.html',
})
export class TrailerDetail extends ResourceDetailBase<Trailer, TrailersService> {
  readonly TrailerForm = TrailerForm;
  readonly FormMode = FormMode;
  readonly ExpenseForm = ExpenseForm;
  readonly MaintenanceForm = MaintenanceForm;
  readonly rowActions = inject(TrailersActions);
  readonly trailersTableActions = this.rowActions.trailersTableActions;

  constructor() {
    super(AppRessource.TRAILERS, inject(TrailersService));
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
  trailer = this.readDetail;
  trip = computed(() => this.trailer()?.currentTrip);
  finance = computed(() =>
    this.trailer() ? this.readEntityFinance('trailer', this.trailer()!.id) : null,
  );
  inspectionDue = computed(() =>
    this.trailer() ? Date.parse(this.trailer()!.inspectionExpiration ?? '') <= Date.now() : false,
  );
  reviewDocuments() {
    this.router.navigate(['/documents']);
  }

  readonly commands = inject(ActionsService);
}
