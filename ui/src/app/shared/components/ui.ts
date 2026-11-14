import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';
import { statusMetadata } from '../../core/config/domain-metadata';
import { DETAIL_LAYOUT } from './detail-layout';
import { LoadingContent } from './loading-content';
import { ErrorState, LoadingSkeleton } from './presentation-state';
import { RecordActions } from './record-actions';
import { RelatedPanel } from './related-panel';
import { ResourceFiltersComponent } from './resource-filters/resource-filters';
export const UI = [
  CommonModule,
  FormsModule,
  RouterLink,
  ButtonModule,
  TableModule,
  SelectModule,
  InputTextModule,
  DatePickerModule,
  TabsModule,
  SelectButtonModule,
  TooltipModule,
  SkeletonModule,
];
@Component({
  selector: 'app-page-header',
  imports: [LoadingContent],
  template: `<div class="page-heading flex flex-wrap items-start justify-between gap-5 mb-6">
    <div class="min-w-0 flex-1 basis-80">
      <div class="eyebrow text-xs font-semibold tracking-wide text-(--muted) mb-2 empty:hidden">
        {{ eyebrow() }}
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <app-loading-content class="min-w-0" [loading]="loading()">
          <h1 class="wrap-anywhere">{{ title() || 'Page details' }}</h1>
        </app-loading-content>
        <ng-content select="[page-status]" />
      </div>
      @if (subtitle()) {
        <div class="mt-2 max-w-180">
          <app-loading-content [loading]="loading()">
            <p class="text-base leading-relaxed text-(--muted)">
              {{ subtitle() || 'Loading details' }}
            </p>
          </app-loading-content>
        </div>
      }
    </div>
    <div class="page-actions flex max-w-full flex-wrap items-center gap-2 max-[760.01px]:w-full">
      <ng-content />
    </div>
  </div>`,
})
export class PageHeader {
  title = input('');
  subtitle = input('');
  eyebrow = input('');
  loading = input(false);
}
@Component({
  selector: 'app-refresh-button',
  imports: [ButtonModule],
  host: { class: 'inline-flex' },
  template: `<button
    pButton
    type="button"
    severity="secondary"
    variant="outlined"
    [disabled]="loading() || disabled()"
    [attr.aria-label]="ariaLabel()"
    (click)="refresh.emit()"
  >
    <i [class]="loading() ? 'pi pi-spinner pi-spin' : 'pi pi-refresh'" aria-hidden="true"></i>
    Refresh
  </button>`,
})
export class RefreshButton {
  loading = input(false);
  disabled = input(false);
  ariaLabel = input('Refresh records');
  refresh = output<void>();
}
@Component({
  selector: 'app-stat',
  imports: [LoadingContent],
  host: { class: 'block h-full min-w-0' },
  template: `
    <app-loading-content class="h-full w-full" [loading]="loading()" radius="0.75rem">
      <div
        class="stat h-full min-w-0 rounded-xl border border-(--border) bg-(--surface) p-5 shadow-(--shadow) [&.featured]:bg-(--accent-soft) [&.featured]:border-(--accent)/25"
        [class.featured]="featured()"
      >
        <div
          class="stat-label flex items-start justify-between gap-3 text-sm font-medium leading-normal text-(--muted) [&_i]:shrink-0 [&_i]:pt-1 [&_i]:text-(--accent)"
        >
          {{ label() }} <i aria-hidden="true" [class]="'pi ' + icon()"></i>
        </div>
        <div
          class="stat-value my-3 text-[1.875rem] font-semibold leading-tight tracking-tight text-(--heading) tabular-nums wrap-anywhere in-[.featured]:text-(--accent)"
        >
          {{ value() ?? 'N/A' }}
        </div>
        <div
          class="stat-note text-xs leading-relaxed text-(--muted) [&_.pi]:mr-1"
          [class.positive]="positive()"
        >
          @if (positive()) {
            <i aria-hidden="true" class="pi pi-arrow-up-right"></i>
          }
          {{ note() }}
        </div>
      </div>
    </app-loading-content>
  `,
})
export class StatCard {
  loading = input(false);
  label = input('');
  value = input<string | number | null | undefined>('');
  note = input('');
  icon = input('pi-chart-line');
  featured = input(false);
  positive = input(false);
}
@Component({
  selector: 'app-status',
  template: `<span
    class="status in-[.fleet-right]:text-xs in-[.fleet-right]:pt-0.75 in-[.fleet-right]:pr-1.25 in-[.fleet-right]:pb-0.75 in-[.fleet-right]:pl-1.25 in-[.fleet-right]:gap-1 inline-flex items-center gap-1.25 whitespace-nowrap pt-0.75 pr-1.75 pb-0.75 pl-1.75 rounded-md text-xs leading-normal font-medium [&.success]:bg-[#edf5ec] [&.success]:text-[#3c7135] [&.info]:bg-[#edf3f8] [&.info]:text-[#416d8a] [&.warning]:bg-[#fbf4e7] [&.warning]:text-[#84631d] [&.danger]:bg-[#fbedeb] [&.danger]:text-[#a3473e] [&.neutral]:bg-[#f0f1ee] [&.neutral]:text-[#616b5b] [.app-dark_&.success]:bg-[#29412d] [.app-dark_&.success]:text-[#a1c28f] [.app-dark_&.info]:bg-[#253c46] [.app-dark_&.info]:text-[#9bbacb] [.app-dark_&.warning]:bg-[#413823] [.app-dark_&.warning]:text-[#d1b77d] [.app-dark_&.danger]:bg-[#472e29] [.app-dark_&.danger]:text-[#d7a294] [.app-dark_&.neutral]:bg-[#313a30] [.app-dark_&.neutral]:text-[#b1bba7] max-[760.01px]:in-[.fleet-right]:text-xs"
    [class]="'status ' + tone()"
    ><span
      class="status-dot in-[.fleet-right]:size-1 rounded-[50%] bg-[currentColor] inline-block shrink-0 size-1"
    ></span
    >{{ display() }}</span
  >`,
})
export class StatusBadge {
  value = input('');
  display() {
    return statusMetadata(this.value()).label;
  }
  tone() {
    return statusMetadata(this.value()).tone;
  }
}
@Component({
  selector: 'app-empty',
  imports: [ButtonModule],
  template: `<div
    class="empty pt-13.75 pr-5 pb-13.75 pl-5 text-center flex items-center flex-col gap-3 [&_h3]:text-base [&_p]:text-(--muted) [&_p]:text-sm [&_p]:max-w-82.5"
  >
    <span
      class="empty-icon flex items-center justify-center bg-(--surface-alt) [border-width:1px] border-solid border-(--border) rounded-xl text-(--muted) text-[22px] size-13"
      ><i aria-hidden="true" class="pi pi-inbox"></i
    ></span>
    <h3>{{ title() }}</h3>
    <p>{{ description() }}</p>
    @if (action()) {
      <button pButton type="button" [attr.aria-label]="action()" (click)="activate.emit()">
        {{ action() }}
      </button>
    }
  </div>`,
})
export class EmptyState {
  title = input('No results found');
  description = input('Try adjusting your search or filters.');
  action = input('');
  activate = output<void>();
}
@Component({
  selector: 'app-chart',
  host: { class: 'block' },
  imports: [CommonModule],
  template: `<div
    class="flex h-58.75 gap-3.75 pt-2"
    role="img"
    [attr.aria-label]="
      fuel()
        ? 'Weekly fuel efficiency: 6.8, 7.1, 6.9, 7.3 MPG'
        : 'Weekly revenue and expenses comparison'
    "
  >
    <div class="flex flex-col justify-between pb-7 text-xs text-(--muted)">
      <span>{{ fuel() ? '8.0' : '$12k' }}</span
      ><span>{{ fuel() ? '7.5' : '$9k' }}</span
      ><span>{{ fuel() ? '7.0' : '$6k' }}</span
      ><span>{{ fuel() ? '6.5' : '$3k' }}</span
      ><span>{{ fuel() ? '6.0' : '$0' }}</span>
    </div>
    <div class="min-w-0 flex-1">
      <svg class="h-51.25 w-full overflow-visible" viewBox="0 0 700 205" preserveAspectRatio="none">
        <defs>
          <linearGradient [id]="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#239779" stop-opacity=".17" />
            <stop offset="100%" stop-color="#239779" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g>
          <path
            class="fill-none stroke-(--border) [stroke-dasharray:3_5]"
            d="M0 10H700 M0 55H700 M0 100H700 M0 145H700 M0 190H700"
          />
        </g>
        @if (fuel()) {
          <path
            d="M0 125 C90 125 130 60 220 78 S350 125 440 105 S600 45 700 52"
            class="fill-none stroke-[#239779] stroke-3"
          />
        } @else {
          <path
            [attr.d]="
              period() === 'This week'
                ? 'M0 150 C60 150 75 110 120 120 S200 75 235 80 S300 100 350 55 S450 85 470 60 S580 25 590 40 S660 10 700 15 L700 205 L0 205Z'
                : 'M0 150 C50 150 65 115 110 120 S170 155 220 115 S270 40 330 65 S390 110 445 70 S500 105 550 60 S630 40 700 15 L700 205 L0 205Z'
            "
            [attr.fill]="'url(#' + gradientId + ')'"
          />
          <path
            [attr.d]="
              period() === 'This week'
                ? 'M0 150 C60 150 75 110 120 120 S200 75 235 80 S300 100 350 55 S450 85 470 60 S580 25 590 40 S660 10 700 15'
                : 'M0 150 C50 150 65 115 110 120 S170 155 220 115 S270 40 330 65 S390 110 445 70 S500 105 550 60 S630 40 700 15'
            "
            class="fill-none stroke-[#239779] stroke-3"
          />
          <path
            d="M0 175 C60 175 70 155 110 160 S180 140 220 150 S280 110 330 120 S400 145 445 130 S520 145 550 115 S640 120 700 90"
            class="fill-none stroke-[#a6b4ad] stroke-[2.5] [stroke-dasharray:6_5]"
          />
        }
      </svg>
      <div class="flex justify-between pt-2.5 text-xs text-(--muted)">
        @for (label of labels(); track label) {
          <span>{{ label }}</span>
        }
      </div>
    </div>
  </div>`,
})
export class RevenueChart {
  static nextId = 0;
  gradientId = 'chart-fill-' + RevenueChart.nextId++;
  fuel = input(false);
  period = input('This month');
  labels() {
    return this.period() === 'This week'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Oct 1', 'Oct 5', 'Oct 10', 'Oct 15', 'Oct 20', 'Oct 25', 'Oct 31'];
  }
}
export const SHARED = [
  ...DETAIL_LAYOUT,
  RecordActions,
  ResourceFiltersComponent,
  LoadingContent,
  RelatedPanel,
  LoadingSkeleton,
  ErrorState,
  PageHeader,
  RefreshButton,
  StatCard,
  StatusBadge,
  EmptyState,
  RevenueChart,
];
