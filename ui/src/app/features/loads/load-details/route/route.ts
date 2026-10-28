import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TimelineModule } from 'primeng/timeline';
import { LoadingContent } from '../../../../shared/components/loading-content';
import { StatusBadge } from '../../../../shared/components/ui';
import { LoadStop, LoadStopType } from '../../loads.models';

@Component({
  selector: 'app-load-route',
  imports: [CommonModule, TimelineModule, LoadingContent, StatusBadge],
  templateUrl: './route.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // On desktop, the adjacent information panels determine the available height.
  host: { class: 'block min-w-0 lg:relative lg:min-h-0' },
})
export class LoadRoute {
  readonly stops = input<LoadStop[]>();
  readonly roundTrip = input(false);
  readonly loading = input(false);

  protected readonly placeholder = computed(() => this.loading() && !this.stops());
  protected readonly routeStops = computed(() => {
    const stops = this.stops();
    return stops
      ? stops.map((stop, index) => ({ ...stop, position: index + 1 }))
      : this.loading()
        ? [LoadStopType.PICKUP, LoadStopType.DELIVERY].map((type, index) => ({
            type,
            position: index + 1,
            facilityName: '',
            address: '',
            city: '',
            state: '',
            zip: '',
            appointmentStart: null,
            appointmentEnd: null,
            referenceNumber: '',
            notes: '',
          }))
        : [];
  });
}
