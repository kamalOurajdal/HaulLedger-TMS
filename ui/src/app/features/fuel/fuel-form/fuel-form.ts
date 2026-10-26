import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { FuelService } from '../fuel.service';
@Component({
  selector: 'app-fuel-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: FuelService }],
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: '../../expenses/expense-form/expense-form.html',
})
export class FuelForm extends ExpenseForm {}
