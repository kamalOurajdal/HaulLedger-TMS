import { ButtonModule } from 'primeng/button';
import { removableTripLoads } from '../../features/trips/trip-actions';
import { TripExecutionDialog } from '../../features/trips/trip-detail/trip-execution-dialog';
import { ResourceActionsService } from '../services/resource-actions.service';
import { Component, effect, inject } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { CustomerForm } from '../../features/customers/customer-form/customer-form';
import { DocumentForm } from '../../features/documents/document-form/document-form';
import { DriverForm } from '../../features/drivers/driver-form/driver-form';
import { ExpenseForm } from '../../features/expenses/expense-form/expense-form';
import { FuelForm } from '../../features/fuel/fuel-form/fuel-form';
import { InvoiceEditor } from '../../features/invoices/invoice-editor/invoice-editor';
import { AssignLoadForm } from '../../features/loads/assign-load/assign-load';
import { DispatchLoad } from '../../features/loads/dispatch-load/dispatch-load';
import { LoadForm } from '../../features/loads/load-form/load-form';
import { MaintenanceForm } from '../../features/maintenance/maintenance-form/maintenance-form';
import { MaintenanceScheduleForm } from '../../features/maintenance/maintenance-schedule-form/maintenance-schedule-form';
import { PaymentForm } from '../../features/payments/payment-form/payment-form';
import { PerDiemForm } from '../../features/per-diems/per-diem-form/per-diem-form';
import { SettlementForm } from '../../features/settlements/settlement-form/settlement-form';
import { TrailerForm } from '../../features/trailers/trailer-form/trailer-form';
import { TripForm } from '../../features/trips/trip-form/trip-form';
import { TruckForm } from '../../features/trucks/truck-form/truck-form';
import { VendorForm } from '../../features/vendors/vendor-form/vendor-form';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from '../services/actions.service';
@Component({
  selector: 'app-action-dialog',
  imports: [
    ButtonModule,
    TripExecutionDialog,
    MaintenanceForm,
    MaintenanceScheduleForm,
    FuelForm,
    TripForm,
    AssignLoadForm,
    DocumentForm,
    PaymentForm,
    VendorForm,
    CustomerForm,
    TrailerForm,
    TruckForm,
    DialogModule,
    SkeletonModule,
    LoadForm,
    DriverForm,
    DispatchLoad,
    ExpenseForm,
    InvoiceEditor,
    SettlementForm,
    PerDiemForm,
  ],
  templateUrl: './action-dialog.html',
})
export class ActionDialog {
  readonly removableLoads = removableTripLoads;
  a = inject(ActionsService);
  readonly resourceActions = inject(ResourceActionsService);
  private readonly auth = inject(AuthStore);
  private companyId = this.auth.company()?.id;
  private readonly companyChange = effect(() => {
    const id = this.auth.company()?.id;
    if (id !== this.companyId) {
      this.a.visible.set(false);
      this.a.dirtyCheck = null;
      this.companyId = id;
    }
  });
}
