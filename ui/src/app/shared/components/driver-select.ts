import { Component, inject, input, output } from '@angular/core';
import { SelectModule } from 'primeng/select';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { WorkspaceService } from '../../core/services/workspace.service';
import { formatPayConfig } from '../../core/utils/driver';

@Component({
  selector: 'app-driver-select',
  imports: [CommonModule, FormsModule, SelectModule],
  template: `
    <p-select
      [inputId]="inputId()"
      [options]="options()"
      optionLabel="fullName"
      optionValue="id"
      optionDisabled="disabled"
      [ngModel]="value()"
      (ngModelChange)="valueChange.emit($event)"
      [placeholder]="placeholder()"
      appendTo="body"
      [filter]="true"
      [showClear]="true"
    >
      <ng-template #item let-driver>
        <div class="driver-option grid gap-0.5 pt-0.5 pr-0 pb-0.5 pl-0 [&_small]:text-(--muted)">
          <strong>{{ driver.fullName }}</strong>
          <small>{{ driver.availability }} · {{ driver.pay }}</small>
        </div>
      </ng-template>
    </p-select>
    @if (selectedHint()) {
      <small
        class="note text-(--muted) text-xs leading-[1.8] mt-4.25 [&_.pi]:text-xs [&_.pi]:mr-1"
        >{{ selectedHint() }}</small
      >
    }
    @if (selectedPay()) {
      <p class="muted">Default pay · {{ selectedPay() }}</p>
    }
  `,
})
export class DriverSelect {
  data = inject(WorkspaceService);
  inputId = input('driver-select');
  placeholder = input('Select driver');
  allowBusy = input(false);
  value = input('');
  valueChange = output<string>();
  options() {
    return this.data.drivers().map((driver) => {
      const trip = this.data.getActiveTripForDriver(driver.id);
      const available = this.data.isDriverAvailable(driver.id);
      return {
        ...driver,
        availability: available ? 'Available' : trip ? `On Trip ${trip.tripNumber}` : 'Unavailable',
        pay: formatPayConfig(driver.payConfig),
        disabled: !this.allowBusy() && !available,
      };
    });
  }
  selectedHint() {
    const driver = this.data.getDriver(this.value());
    if (!driver) return '';
    const trip = this.data.getActiveTripForDriver(driver.id);
    return trip ? `Driver currently assigned to Trip ${trip.tripNumber}.` : '';
  }
  selectedPay() {
    const driver = this.data.getDriver(this.value());
    return driver ? `${driver.fullName} · ${formatPayConfig(driver.payConfig)}` : '';
  }
}
