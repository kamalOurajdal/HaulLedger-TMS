import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { TripsService } from '../trips.service';

import { ActionsService } from '../../../core/services/actions.service';
import { StatusBadge } from '../../../shared/components/ui';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TripsService }],
  selector: 'app-trip-route-planner',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, SelectButtonModule, StatusBadge],
  template: ` <div
      class="flush flex items-center justify-between gap-3.75 pt-5 pr-5.25 pb-4.5 pl-5.25 [&_p]:text-sm [&_p]:text-(--muted) [&_p]:mt-1.25 [&.flush]:pt-0 [&.flush]:pr-0 [&.flush]:pb-5 [&.flush]:pl-0 in-[.attention-panel]:pt-4.25 in-[.attention-panel]:pr-4.25 in-[.attention-panel]:pb-2.25 in-[.attention-panel]:pl-4.25 in-[.attention-panel]:flex-wrap in-[.attention-panel]:gap-1 [.attention-panel_&_>_.small]:text-xs [.attention-panel_&_>_.small]:hidden in-[.fleet-panel]:pt-4.25 in-[.fleet-panel]:pr-4.25 in-[.fleet-panel]:pb-2.5 in-[.fleet-panel]:pl-4.25 [.fleet-panel_&_p]:text-xs in-[.recent-loads]:pb-4.25 min-[1600px]:[&_h2]:text-lg max-[760.01px]:in-[.attention-panel]:pt-4.75 max-[760.01px]:in-[.attention-panel]:pr-5 max-[760.01px]:in-[.attention-panel]:pb-2.5 max-[760.01px]:in-[.attention-panel]:pl-5 max-[760.01px]:[&_p]:text-sm max-[480.01px]:pt-4.75 max-[480.01px]:pr-4.25 max-[480.01px]:pb-4.75 max-[480.01px]:pl-4.25 max-[480.01px]:[&_h2]:text-lg max-[480.01px]:[&_.text-link]:text-xs max-[700.01px]:flex-wrap max-[700.01px]:gap-3"
    >
      <div>
        <h2>Trip route</h2>
        <p>
          {{
            mode() === 'Planned'
              ? 'Arrange physical stops. Customer stop requirements stay intact.'
              : 'Recorded stop order and arrival times.'
          }}
        </p>
      </div>
      <p-selectbutton
        [options]="['Planned', 'Actual']"
        [ngModel]="mode()"
        (ngModelChange)="mode.set($event || 'Planned')"
        ariaLabel="Route order"
      />
    </div>
    @if (mode() === 'Actual' && !rows().length) {
      <p class="muted">No actual stop order has been recorded for this trip.</p>
    }
    <div class="route-planner max-w-212.5 mt-6 mr-0 mb-6 ml-0">
      @for (row of rows(); track row.stop.id; let i = $index) {
        <section
          class="route-planner-stop flex items-center gap-4 p-4 [border-width:1px] border-solid border-(--border) rounded-xl bg-(--surface) max-[700.01px]:p-3 max-[700.01px]:gap-2.5 max-[700.01px]:flex-wrap"
        >
          <span
            class="stop-number grid place-items-center rounded-[50%] bg-(--accent) text-white font-extrabold size-7.5"
            >{{ i + 1 }}</span
          >
          <div
            class="route-stop-body flex-1 min-w-0 [&_p]:mt-1.25 [&_p]:mr-0 [&_p]:mb-1.25 [&_p]:ml-0"
          >
            <strong
              >{{ row.requirement?.type || row.stop.type.replaceAll('_', ' ') }}
              @if (row.load) {
                —
                <a
                  [routerLink]="['/loads', row.load.id]"
                  class="text-link inline-flex items-center gap-1.75 text-(--accent) text-sm font-[550] [&_.pi]:text-sm [&:hover]:[text-decoration:underline] in-[.fleet-panel]:text-sm"
                  >{{ row.load.loadNumber }}</a
                >
              }
            </strong>
            <p>{{ data.locationLabel(row.stop.location) }}</p>
            <small class="muted">{{
              (mode() === 'Actual' ? row.stop.actualArrival : row.stop.plannedArrival)
                | date: 'MMM d, h:mm a'
            }}</small>
          </div>
          @if (mode() === 'Planned' && editable()) {
            <div
              class="stop-actions flex items-center shrink-0 gap-0.5 ml-auto [&_.p-button]:w-8 [&_.p-button]:min-w-8 [&_.p-button]:justify-center [&_.p-button]:min-h-8! [&_.p-button]:p-0! [&_.p-button_.pi]:text-sm [&_.p-button_.pi]:leading-none max-[700.01px]:self-stretch max-[700.01px]:justify-end max-[700.01px]:[&_.p-button]:min-w-11 max-[700.01px]:[&_.p-button]:min-h-11"
            >
              <button
                pButton
                type="button"
                icon="pi pi-arrow-up"
                variant="text"
                [disabled]="i <= 1 || row.stop.type === 'TRIP_END'"
                aria-label="Move stop up"
                (click)="move(i, -1)"
              ></button
              ><button
                pButton
                type="button"
                icon="pi pi-arrow-down"
                variant="text"
                [disabled]="
                  i === 0 || i === rows().length - 1 || rows()[i + 1].stop.type === 'TRIP_END'
                "
                aria-label="Move stop down"
                (click)="move(i, 1)"
              ></button>
            </div>
          }
        </section>
        @if (row.segment && mode() === 'Planned') {
          <div
            class="route-leg mt-0 mr-0 mb-0 ml-7.5 pt-4.5 pr-6 pb-4.5 pl-6 [border-left-width:2px] [border-left-style:solid] border-l-(--border) [&_>_div:first-child]:flex [&_>_div:first-child]:gap-3 [&_>_div:first-child]:items-center [&_>_div:first-child]:flex-wrap [&_small]:text-(--muted) [&_p]:mt-2.5 [&_p]:mr-0 [&_p]:mb-2.5 [&_p]:ml-0 max-[700.01px]:ml-4.5 max-[700.01px]:p-4"
          >
            <div>
              <i class="pi pi-arrow-down"></i>
              <strong>{{ row.segment.actualMiles ?? row.segment.plannedMiles | number }} mi</strong>
              <app-status [value]="row.segment.movementType" /><small>{{
                row.segment.actualMiles != null
                  ? row.segment.actualMilesSource
                  : row.segment.plannedMilesSource
              }}</small>
            </div>
            <p>
              Freight onboard:
              @for (
                link of row.segment.tripSegmentLoad_tripSegment ?? [];
                track link.id;
                let last = $last
              ) {
                <a
                  [routerLink]="['/loads', link.loadId]"
                  class="text-link inline-flex items-center gap-1.75 text-(--accent) text-sm font-[550] [&_.pi]:text-sm [&:hover]:[text-decoration:underline] in-[.fleet-panel]:text-sm"
                  >{{ loadLabel(link.loadId) }}</a
                >{{ last ? '' : ' + ' }}
              } @empty {
                None — empty movement
              }
            </p>
            @if (row.segment.positioningForLoadId) {
              <small>Positioning for {{ loadLabel(row.segment.positioningForLoadId) }}</small>
            }
            @if (editable()) {
              <details>
                <summary>Edit mileage</summary>
                <div
                  class="mileage-editor flex [align-items:end] gap-3 flex-wrap mt-3 [&_label]:grid [&_label]:gap-1.5 [&_input]:w-30 [&_input]:bg-(--surface) [&_input]:text-(--text) [&_input]:[border-width:1px] [&_input]:border-solid [&_input]:border-(--border) [&_input]:rounded-[7px] [&_input]:p-2.5"
                >
                  <label
                    >Planned miles<input
                      type="number"
                      min="0"
                      [ngModel]="row.segment.plannedMiles"
                      (ngModelChange)="draft[row.segment.id] = $event" /></label
                  ><button
                    pButton
                    type="button"
                    size="small"
                    variant="outlined"
                    (click)="saveMiles(row.segment.id, false)"
                  >
                    Save planned</button
                  ><label
                    >Actual miles<input
                      type="number"
                      min="0"
                      [ngModel]="row.segment.actualMiles"
                      (ngModelChange)="actualDraft[row.segment.id] = $event" /></label
                  ><button
                    pButton
                    type="button"
                    size="small"
                    variant="outlined"
                    (click)="saveMiles(row.segment.id, true)"
                  >
                    Record actual
                  </button>
                </div>
              </details>
            }
          </div>
        }
      }
    </div>
    <p class="muted">
      Record planned mileage from your routing source and actual mileage when available.
    </p>`,
})
export class TripRoutePlanner {
  tripId = input.required<string>();
  data = inject(TripsService);
  a = inject(ActionsService);
  mode = signal('Planned');
  draft: Record<string, number> = {};
  actualDraft: Record<string, number> = {};
  editable = computed(
    () =>
      !['COMPLETED', 'CANCELLED'].includes(
        this.data.trips().find((t) => t.id === this.tripId())?.status || '',
      ),
  );
  rows = computed(() =>
    this.data
      .tripStops()
      .filter(
        (s) =>
          s.tripId === this.tripId() && (this.mode() === 'Planned' || s.actualSequence != null),
      )
      .sort((a, b) =>
        this.mode() === 'Planned'
          ? a.plannedSequence - b.plannedSequence
          : (a.actualSequence || 0) - (b.actualSequence || 0),
      )
      .map((stop) => {
        const requirement = this.data.loadStops().find((s) => s.id === stop.loadStopId);
        return {
          stop,
          requirement,
          load: this.data.loads().find((l) => l.id === requirement?.loadId),
          segment: this.data.tripSegments().find((s) => s.fromTripStopId === stop.id),
        };
      }),
  );
  loadLabel(id: string) {
    return this.data.loads().find((l) => l.id === id)?.loadNumber || id;
  }
  async move(i: number, delta: number) {
    const ids = this.rows().map((r) => r.stop.id);
    [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]];
    try {
      await this.data.reorderTripStops(this.tripId(), ids);
      this.a.notify('Stop order updated.');
    } catch (e) {
      this.a.notify((e as Error).message, 'Check route', 'warn');
    }
  }
  async saveMiles(id: string, actual: boolean) {
    const miles = (actual ? this.actualDraft : this.draft)[id];
    try {
      await this.data.setSegmentMiles(id, Number(miles).toFixed(2), actual);
      this.a.notify('Mileage updated.');
    } catch (e) {
      this.a.notify((e as Error).message, 'Check miles', 'warn');
    }
  }
}
