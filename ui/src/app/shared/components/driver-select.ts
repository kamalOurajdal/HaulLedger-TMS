import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { formatPayConfig } from '../../core/utils/driver';
import { Driver } from '../../features/drivers/drivers.models';

@Component({
  selector: 'app-driver-select',
  imports: [CommonModule, FormsModule, SelectModule],
  template: `
    <p-select
      (onShow)="opened.emit()"
      [inputId]="inputId()"
      [options]="options()"
      optionLabel="label"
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
          <strong>{{ driver.firstName + ' ' + driver.lastName }}</strong>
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
  drivers = input<Driver[]>([]);
  opened = output<void>();
  inputId = input('driver-select');
  placeholder = input('Select driver');
  allowBusy = input(false);
  value = input('');
  valueChange = output<string>();
  options() {
    return this.drivers().map((driver) => {
      const trip = driver.trip_driver?.find((trip) =>
        ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(trip.status),
      );
      const available = driver.status === 'ACTIVE' && !trip;
      return {
        ...driver,
        label: `${driver.firstName} ${driver.lastName}`,
        availability: available ? 'Available' : trip ? `On Trip ${trip.tripNumber}` : 'Unavailable',
        pay: formatPayConfig(driver),
        disabled: !this.allowBusy() && !available,
      };
    });
  }
  selectedHint() {
    const driver = this.drivers().find((driver) => driver.id === this.value());
    if (!driver) return '';
    const trip = driver.trip_driver?.find((trip) =>
      ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(trip.status),
    );
    return trip ? `Driver currently assigned to Trip ${trip.tripNumber}.` : '';
  }
  selectedPay() {
    const driver = this.drivers().find((driver) => driver.id === this.value());
    return driver ? `${driver.firstName + ' ' + driver.lastName} · ${formatPayConfig(driver)}` : '';
  }
}
