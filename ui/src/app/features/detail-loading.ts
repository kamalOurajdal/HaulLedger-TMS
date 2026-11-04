import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { LoadingContent } from '../shared/components/loading-content';
import { PageHeader, StatCard, StatusBadge } from '../shared/components/ui';

export type DetailKind =
  | 'customer'
  | 'driver'
  | 'expense'
  | 'fuel'
  | 'maintenance'
  | 'invoice'
  | 'settlement'
  | 'trailer'
  | 'trip'
  | 'truck'
  | 'vendor';

interface DetailPanel {
  title: string;
  rows: string[];
  columns?: string[];
}

interface DetailConfig {
  title: string;
  subtitle: string;
  eyebrow: string;
  back?: { label: string; path: string };
  status?: boolean;
  actions: string[];
  relationships?: string[];
  stats: string[];
  tabs?: string[];
  statsInsideTabs?: boolean;
  metrics?: string[];
  panels: DetailPanel[];
  stackPanels?: boolean;
}

const DETAIL_CONFIG: Record<DetailKind, DetailConfig> = {
  customer: {
    title: 'Customer details',
    subtitle: 'Customer account',
    eyebrow: 'CONNECTED RECORDS',
    back: { label: 'All customers', path: '/customers' },
    status: true,
    actions: ['Create invoice', 'Edit Customer'],
    stats: ['Load revenue', 'Loads', 'Outstanding invoices', 'Average load rate'],
    tabs: ['Overview', 'Loads', 'Invoices', 'Payments', 'Documents', 'Notes'],
    panels: [
      {
        title: 'Account information',
        rows: ['Name', 'Type', 'Contact', 'Email', 'Phone', 'Address'],
      },
      { title: 'Account notes', rows: ['Notes'] },
    ],
  },
  driver: {
    title: 'Driver details',
    subtitle: 'Driver profile',
    eyebrow: 'YOUR TEAM ON THE ROAD',
    back: { label: 'Drivers', path: '/drivers' },
    status: true,
    actions: ['Edit driver', 'Create Settlement', 'Add Expense', 'Add Per Diem', 'More'],
    stats: [
      'Trips this month',
      'Loads this month',
      'Miles this month',
      'Gross driver pay',
      'Reimbursements',
      'Deductions',
      'Per diem',
    ],
    statsInsideTabs: true,
    tabs: [
      'Overview',
      'Trips',
      'Loads',
      'Pay & Settlements',
      'Expenses',
      'Per Diems',
      'Documents',
      'Compliance',
      'Activity',
    ],
    panels: [
      { title: 'Current assignment', rows: ['Trip', 'Truck', 'Trailer', 'Status'] },
      { title: 'Contact information', rows: ['Phone', 'Email', 'Address', 'License'] },
    ],
  },
  maintenance: {
    title: 'Maintenance details',
    subtitle: 'Work performed and individual charges',
    eyebrow: 'MAINTENANCE',
    actions: ['Edit Maintenance', 'Add Expense'],
    stats: ['Total cost'],
    panels: [
      {
        title: 'Work performed',
        rows: ['Service date', 'Equipment', 'Service provider', 'Odometer'],
      },
      { title: 'Expenses', rows: ['Description', 'Category', 'Amount'] },
    ],
  },
  expense: {
    title: 'Expense details',
    subtitle: 'Category · Description',
    eyebrow: 'EXPENSE LEDGER',
    status: true,
    actions: ['Delete'],
    relationships: ['Trip', 'Truck', 'Trailer', 'Driver', 'Vendor'],
    stats: ['Expense amount', 'Paid by', 'Driver adjustment'],
    panels: [
      {
        title: 'Transaction details',
        rows: ['Date', 'Vendor', 'Category', 'Receipt', 'Adjustment status', 'Paid by driver'],
      },
      {
        title: 'Linked records',
        rows: ['Fuel purchase', 'Maintenance', 'Receipt'],
      },
    ],
  },
  fuel: {
    title: 'Fuel purchase',
    subtitle: 'Fuel type · Date',
    eyebrow: 'FUEL PURCHASE',
    actions: ['View expense'],
    relationships: ['Truck', 'Driver', 'Trip', 'Vendor'],
    stats: ['Gallons', 'Price / gallon', 'Total purchase'],
    panels: [
      {
        title: 'Purchase details',
        rows: ['Date', 'Vendor', 'Odometer', 'Fuel type', 'Receipt', 'Financial record'],
      },
    ],
  },
  invoice: {
    title: 'Invoice details',
    subtitle: 'Customer billing · recorded payments',
    eyebrow: 'INVOICE',
    status: true,
    actions: ['Edit', 'Send'],
    relationships: ['Customer'],
    stats: ['Invoice total', 'Payments received', 'Remaining balance'],
    panels: [
      { title: 'Invoice details', rows: ['Invoice date', 'Due date', 'Customer'] },
      { title: 'Line items', rows: [], columns: ['Description', 'Quantity', 'Rate', 'Amount'] },
    ],
    stackPanels: true,
  },
  settlement: {
    title: 'Settlement details',
    subtitle: 'Pay period',
    eyebrow: 'DRIVER PAY',
    status: true,
    actions: ['Approve settlement'],
    relationships: ['Driver'],
    stats: ['Earnings', 'Additions', 'Net pay'],
    panels: [
      {
        title: 'Settlement summary',
        rows: [
          'Load pay',
          'Bonus',
          'Reimbursements',
          'Per diem',
          'Expense deductions',
          'Advances',
          'Net pay',
        ],
      },
      {
        title: 'Source line items',
        rows: ['Earnings', 'Reimbursements', 'Deductions', 'Per diem'],
      },
    ],
  },
  trailer: {
    title: 'Trailer details',
    subtitle: 'Year · Make · Model',
    eyebrow: 'TRAILER PERFORMANCE',
    back: { label: 'Trailers', path: '/trailers' },
    status: true,
    actions: ['Edit trailer', 'Add expense', 'Log service'],
    stats: ['Revenue', 'Margin', 'Miles', 'Loaded miles', 'Cost / mile', 'Assigned trips'],
    statsInsideTabs: true,
    tabs: ['Overview', 'Trips', 'Loads', 'Expenses', 'Maintenance', 'Documents'],
    panels: [
      { title: 'Recent loads', rows: ['Load', 'Customer', 'Revenue'] },
      { title: 'Trailer information', rows: ['Type', 'Plate', 'Registration', 'Inspection'] },
    ],
  },
  trip: {
    title: 'Trip details',
    subtitle: 'Start location → End location',
    eyebrow: 'OPERATIONS',
    back: { label: 'All trips', path: '/trips' },
    actions: ['Add Load', 'Complete Trip', 'Add Expense', 'Add Fuel'],
    relationships: ['Truck', 'Trailer', 'Driver'],
    stats: ['Trip revenue', 'Total cost', 'Margin', 'Margin / mile'],
    metrics: ['Start odometer', 'End odometer', 'Actual miles'],
    tabs: ['Overview', 'Loads', 'Expenses', 'Fuel', 'Documents', 'Activity'],
    panels: [
      {
        title: 'Trip summary',
        rows: ['Start', 'End', 'Driver cost', 'Direct expenses', 'Notes'],
      },
      {
        title: 'Trip Margin',
        rows: ['Revenue', 'Expenses', 'Driver pay', 'Margin'],
      },
    ],
  },
  truck: {
    title: 'Truck details',
    subtitle: 'Make · Model',
    eyebrow: 'TRUCK PERFORMANCE',
    back: { label: 'Your fleet', path: '/trucks' },
    status: true,
    actions: ['Edit truck', 'Add expense', 'Log service'],
    stats: ['Recorded revenue', 'Margin', 'Miles', 'Fuel economy', 'Cost / mile'],
    statsInsideTabs: true,
    tabs: ['Overview', 'Trips', 'Loads', 'Expenses', 'Fuel', 'Maintenance', 'Documents'],
    panels: [
      { title: 'Recorded mileage', rows: ['Actual miles', 'Current odometer'] },
      { title: 'Truck information', rows: ['Unit number', 'Year', 'Make', 'Model', 'Plate'] },
    ],
  },
  vendor: {
    title: 'Vendor details',
    subtitle: 'Vendor account',
    eyebrow: 'CONNECTED RECORDS',
    back: { label: 'All vendors', path: '/vendors' },
    status: true,
    actions: ['Add expense', 'Edit Vendor'],
    stats: ['Ledger spend', 'Transactions', 'Fuel purchases', 'Service records'],
    tabs: ['Overview', 'Expenses', 'Fuel Transactions', 'Maintenance', 'Documents'],
    panels: [
      {
        title: 'Account information',
        rows: ['Name', 'Type', 'Contact', 'Email', 'Phone', 'Address'],
      },
      { title: 'Account notes', rows: ['Notes'] },
    ],
  },
};

@Component({
  selector: 'app-detail-loading',
  imports: [
    CommonModule,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    TabsModule,
    LoadingContent,
    PageHeader,
    StatCard,
    StatusBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', 'aria-busy': 'true' },
  template: `
    <span class="sr-only" role="status">Loading {{ config().title.toLowerCase() }}…</span>
    @if (config().back; as back) {
      <a
        [routerLink]="back.path"
        class="back-link text-sm text-(--muted) flex items-center gap-1.75 mb-4.75 [&_.pi]:text-xs"
      >
        <i class="pi pi-arrow-left" aria-hidden="true"></i>{{ back.label }}
      </a>
    }
    <app-page-header
      [loading]="true"
      [title]="config().title"
      [subtitle]="config().subtitle"
      [eyebrow]="config().eyebrow"
    >
      @if (config().status) {
        <app-loading-content [loading]="true" radius="0.375rem">
          <app-status value="PENDING" />
        </app-loading-content>
      }
      <app-loading-content [loading]="true" radius="var(--p-button-border-radius)">
        <button pButton type="button" severity="secondary" variant="outlined" disabled>
          <i class="pi pi-refresh" aria-hidden="true"></i>Refresh
        </button>
      </app-loading-content>
      @for (action of config().actions; track action) {
        <app-loading-content [loading]="true" radius="var(--p-button-border-radius)">
          <button
            pButton
            type="button"
            [severity]="$last ? 'primary' : 'secondary'"
            [variant]="$last ? undefined : 'outlined'"
            disabled
          >
            {{ action }}
          </button>
        </app-loading-content>
      }
    </app-page-header>
    @if (config().relationships?.length) {
      <div class="relationship-strip flex flex-wrap gap-2.5 mt-4 mb-5.5">
        @for (relationship of config().relationships; track relationship) {
          <app-loading-content [loading]="true" radius="0.625rem">
            <div
              class="rounded-[10px] border border-(--border) bg-(--surface) px-4 py-2.75 min-w-30 text-sm"
            >
              <span class="text-(--muted)">{{ relationship }}</span
              ><strong class="block mt-0.75">Record name</strong>
            </div>
          </app-loading-content>
        }
      </div>
    }
    @if (!config().statsInsideTabs) {
      <ng-container *ngTemplateOutlet="stats" />
    }
    @if (config().metrics?.length) {
      <div
        class="flex flex-wrap gap-8.75 mb-6.25 rounded-lg border border-(--border) bg-(--surface) px-5.5 py-4.25"
      >
        @for (metric of config().metrics; track metric) {
          <div class="grid gap-2 min-w-24">
            <span class="text-xs text-(--muted)">{{ metric }}</span
            ><p-skeleton width="5rem" height="1.25rem" />
          </div>
        }
      </div>
    }
    @if (config().tabs?.length) {
      <p-tabs value="Overview">
        <p-tablist>
          @for (tab of config().tabs; track tab) {
            <p-tab [value]="tab" [disabled]="true">{{ tab }}</p-tab>
          }
        </p-tablist>
        <p-tabpanels>
          <p-tabpanel value="Overview">
            @if (config().statsInsideTabs) {
              <ng-container *ngTemplateOutlet="stats" />
            }
            <ng-container *ngTemplateOutlet="panels" />
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    } @else {
      <ng-container *ngTemplateOutlet="panels" />
    }

    <ng-template #stats>
      <div
        class="stats-grid grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4 mb-7"
      >
        @for (stat of config().stats; track stat) {
          <app-stat
            [loading]="true"
            [label]="stat"
            value="—"
            [featured]="$last && config().stats.length > 2"
          />
        }
      </div>
    </ng-template>
    <ng-template #panels>
      <div
        class="grid gap-5.5 *:min-w-0"
        [ngClass]="config().panels.length > 1 && !config().stackPanels ? 'md:grid-cols-2' : ''"
      >
        @for (panel of config().panels; track panel.title) {
          <section
            class="panel-pad rounded-[9px] border border-(--border) bg-(--surface) p-5.5 shadow-(--shadow) min-w-0"
          >
            <h2>{{ panel.title }}</h2>
            @if (panel.columns?.length) {
              <div class="overflow-auto mt-4">
                <table class="w-full text-left text-sm">
                  <thead>
                    <tr>
                      @for (column of panel.columns; track column) {
                        <th class="p-3 border-b border-(--border)">{{ column }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of rows; track row) {
                      <tr>
                        @for (column of panel.columns; track column) {
                          <td class="p-3 border-b border-(--border)">
                            <p-skeleton width="100%" height="1.25rem" />
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <dl class="mt-3">
                @for (row of panel.rows; track row) {
                  <div
                    class="flex items-center justify-between gap-4 py-3.25 border-b border-(--border) text-sm"
                  >
                    <dt class="text-(--muted)">{{ row }}</dt>
                    <dd class="m-0">
                      <app-loading-content [loading]="true"
                        ><span class="inline-block min-w-20 text-right"
                          >Value</span
                        ></app-loading-content
                      >
                    </dd>
                  </div>
                }
              </dl>
            }
          </section>
        }
      </div>
    </ng-template>
  `,
})
export class DetailLoading {
  kind = input.required<DetailKind>();
  readonly config = computed(() => DETAIL_CONFIG[this.kind()]);
  readonly rows = [0, 1, 2, 3, 4];
}
