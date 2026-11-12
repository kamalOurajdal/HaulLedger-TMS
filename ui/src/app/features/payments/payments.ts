import { FormMode } from '../../shared/forms/form-dialog-data';
import { PaymentForm } from './payment-form/payment-form';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { PaymentsService } from './payments.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { PaymentsTable } from './payments-table';
@Component({
  selector: 'app-payments',
  imports: [PaymentsTable, CommonModule, FormsModule, ButtonModule, InputTextModule, ...SHARED],
  templateUrl: './payments.html',
})
export class Payments extends ResourceStatisticsBase<
  ObservableValue<ReturnType<PaymentsService['stats']>>
> {
  readonly PaymentForm = PaymentForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.PAYMENTS, inject(PaymentsService));
  }
}
