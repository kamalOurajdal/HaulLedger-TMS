import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
@Component({
  providers: [FormWorkflow],
  selector: 'app-fuel-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: '../../expenses/expense-form/expense-form.html',
})
export class FuelForm extends ExpenseForm {
  protected override get fuelEntry(): boolean {
    return true;
  }
}
