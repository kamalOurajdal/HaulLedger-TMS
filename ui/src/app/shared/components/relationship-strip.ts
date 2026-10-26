import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectRecordContext } from '../utils/record-context';
@Component({
  selector: 'app-relationships',
  imports: [RouterLink],
  template: `<div
    class="relationship-strip flex gap-2.5 flex-wrap mt-4 mr-0 mb-5.5 ml-0 [&_>_a]:flex [&_>_a]:gap-2.5 [&_>_a]:items-center [&_>_a]:pt-2.75 [&_>_a]:pr-4 [&_>_a]:pb-2.75 [&_>_a]:pl-4 [&_>_a]:bg-(--surface) [&_>_a]:[border-width:1px] [&_>_a]:border-solid [&_>_a]:border-(--border) [&_>_a]:rounded-[10px] [&_>_a]:text-(--muted) [&_>_a]:text-sm [&_strong]:block [&_strong]:text-(--text) [&_strong]:text-sm [&_strong]:mt-0.75 max-[700.01px]:[&_>_a]:flex-1 max-[700.01px]:[&_>_a]:min-w-32.5 max-[700.01px]:[&_>_a]:p-2.5 max-[700.01px]:gap-2"
  >
    @if (trip()) {
      <a [routerLink]="'/trips/' + trip()"
        ><i aria-hidden="true" class="pi pi-directions"></i
        ><span
          >Trip<strong>{{ data.tripLabel(trip()) }}</strong></span
        ></a
      >
    }
    @if (load()) {
      <a [routerLink]="'/loads/' + load()"
        ><i aria-hidden="true" class="pi pi-box"></i
        ><span
          >Load<strong>{{ data.loadLabel(load()) }}</strong></span
        ></a
      >
    }
    @if (truck()) {
      <a [routerLink]="'/trucks/' + truck()"
        ><i aria-hidden="true" class="pi pi-truck"></i
        ><span
          >Truck<strong>{{ data.label(truck(), 'truck') }}</strong></span
        ></a
      >
    }
    @if (trailer()) {
      <a [routerLink]="'/trailers/' + trailer()"
        ><i aria-hidden="true" class="pi pi-warehouse"></i
        ><span
          >Trailer<strong>{{ data.label(trailer(), 'trailer') }}</strong></span
        ></a
      >
    }
    @if (driver()) {
      <a [routerLink]="'/drivers/' + driver()"
        ><i aria-hidden="true" class="pi pi-user"></i
        ><span
          >Driver<strong>{{ data.label(driver(), 'driver') }}</strong></span
        ></a
      >
    }
    @if (customer()) {
      <a [routerLink]="'/customers/' + customer()"
        ><i aria-hidden="true" class="pi pi-building"></i
        ><span
          >Customer<strong>{{ data.label(customer(), 'customer') }}</strong></span
        ></a
      >
    }
    @if (vendor()) {
      <a [routerLink]="'/vendors/' + vendor()"
        ><i aria-hidden="true" class="pi pi-shop"></i
        ><span
          >Vendor<strong>{{ data.label(vendor(), 'vendor') }}</strong></span
        ></a
      >
    }
  </div>`,
})
export class RelationshipStrip {
  private recordContext = injectRecordContext();
  get data() {
    return this.recordContext();
  }
  trip = input<string | null>();
  load = input<string | null>();
  truck = input<string | null>();
  trailer = input<string | null>();
  driver = input<string | null>();
  customer = input<string | null>();
  vendor = input<string | null>();
}
