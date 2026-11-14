import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
@Component({
  selector: 'app-relationships',
  imports: [RouterLink],
  template: `<div
    class="mb-6 flex flex-wrap gap-3 empty:hidden [&_>_a]:flex [&_>_a]:min-w-0 [&_>_a]:max-w-full [&_>_a]:items-center [&_>_a]:gap-3 [&_>_a]:rounded-xl [&_>_a]:border [&_>_a]:border-(--border) [&_>_a]:bg-(--surface) [&_>_a]:px-4 [&_>_a]:py-3 [&_>_a]:text-xs [&_>_a]:text-(--muted) [&_>_a:hover]:border-(--accent) [&_span]:min-w-0 [&_strong]:mt-1 [&_strong]:block [&_strong]:text-sm [&_strong]:text-(--heading) [&_strong]:wrap-anywhere [&_.pi]:shrink-0"
  >
    @if (trip()) {
      <a [routerLink]="'/trips/' + trip()"
        ><i aria-hidden="true" class="pi pi-directions"></i
        ><span
          >Trip<strong>{{ labels()['trip'] || trip() }}</strong></span
        ></a
      >
    }
    @if (load()) {
      <a [routerLink]="'/loads/' + load()"
        ><i aria-hidden="true" class="pi pi-box"></i
        ><span
          >Load<strong>{{ labels()['load'] || load() }}</strong></span
        ></a
      >
    }
    @if (truck()) {
      <a [routerLink]="'/trucks/' + truck()"
        ><i aria-hidden="true" class="pi pi-truck"></i
        ><span
          >Truck<strong>{{ labels()['truck'] || truck() }}</strong></span
        ></a
      >
    }
    @if (trailer()) {
      <a [routerLink]="'/trailers/' + trailer()"
        ><i aria-hidden="true" class="pi pi-warehouse"></i
        ><span
          >Trailer<strong>{{ labels()['trailer'] || trailer() }}</strong></span
        ></a
      >
    }
    @if (driver()) {
      <a [routerLink]="'/drivers/' + driver()"
        ><i aria-hidden="true" class="pi pi-user"></i
        ><span
          >Driver<strong>{{ labels()['driver'] || driver() }}</strong></span
        ></a
      >
    }
    @if (customer()) {
      <a [routerLink]="'/customers/' + customer()"
        ><i aria-hidden="true" class="pi pi-building"></i
        ><span
          >Customer<strong>{{ labels()['customer'] || customer() }}</strong></span
        ></a
      >
    }
    @if (vendor()) {
      <a [routerLink]="'/vendors/' + vendor()"
        ><i aria-hidden="true" class="pi pi-shop"></i
        ><span
          >Vendor<strong>{{ labels()['vendor'] || vendor() }}</strong></span
        ></a
      >
    }
  </div>`,
})
export class RelationshipStrip {
  labels = input<Record<string, string>>({});
  trip = input<string | null>();
  load = input<string | null>();
  truck = input<string | null>();
  trailer = input<string | null>();
  driver = input<string | null>();
  customer = input<string | null>();
  vendor = input<string | null>();
}
