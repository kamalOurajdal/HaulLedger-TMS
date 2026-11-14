import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { catchError, of } from 'rxjs';
import { InboxService } from '../../features/inbox/inbox.service';
import { AuthStore } from '../auth/auth-store';
export const navigation = [
  {
    label: 'Overview',
    items: [
      ['Dashboard', 'dashboard', 'pi-th-large'],
      ['Inbox', 'inbox', 'pi-inbox'],
    ],
  },
  {
    label: 'Operations',
    items: [
      ['Loads', 'loads', 'pi-box'],
      ['Trips', 'trips', 'pi-directions'],
    ],
  },
  {
    label: 'Fleet',
    items: [
      ['Trucks', 'trucks', 'pi-truck'],
      ['Trailers', 'trailers', 'pi-warehouse'],
      ['Drivers', 'drivers', 'pi-users'],
      ['Maintenance', 'maintenance', 'pi-wrench'],
    ],
  },
  {
    label: 'Finance',
    items: [
      ['Expenses', 'expenses', 'pi-wallet'],
      ['Fuel', 'fuel', 'pi-gauge'],
      ['Customers', 'customers', 'pi-building'],
      ['Vendors', 'vendors', 'pi-shop'],
      ['Invoices', 'invoices', 'pi-file-check'],
      ['Settlements', 'settlements', 'pi-credit-card'],
      ['Per Diems', 'per-diems', 'pi-calendar'],
      ['Profitability', 'profitability', 'pi-chart-line'],
    ],
  },
  {
    label: 'Reporting',
    items: [['Reports', 'reports', 'pi-chart-bar']],
  },
  {
    label: 'Workspace',
    items: [
      ['Documents', 'documents', 'pi-file'],
      ['Integrations', 'integrations', 'pi-objects-column'],
      ['Settings', 'settings', 'pi-cog'],
    ],
  },
];
@Component({
  selector: 'app-sidebar',
  host: { class: 'contents' },
  imports: [FormsModule, RouterLink, RouterLinkActive, InputTextModule, TooltipModule],
  templateUrl: './sidebar.html',
})
export class AppSidebar {
  auth = inject(AuthStore);
  data = inject(InboxService);
  private readonly inbox = toSignal(
    this.data.list({ tab: 'Needs Review', pageSize: 1 }).pipe(catchError(() => of(null))),
  );
  unread = computed(() => this.inbox()?.meta.total ?? 0);
  collapsed = input(false);
  navigate = output<void>();
  close = output<void>();
  readonly query = signal('');
  private readonly closed = signal<ReadonlySet<string>>(new Set());
  readonly groups = computed(() => {
    const term = this.query().trim().toLowerCase();
    return navigation
      .map((group) => ({
        ...group,
        items: term
          ? group.items.filter((item) => item[0].toLowerCase().includes(term))
          : group.items,
      }))
      .filter((group) => group.items.length > 0);
  });

  expanded(label: string) {
    return !!this.query().trim() || !this.closed().has(label);
  }

  toggle(label: string) {
    if (this.query().trim()) return;
    this.closed.update((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }
}
