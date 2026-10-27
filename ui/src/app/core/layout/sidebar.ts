import { Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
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
  imports: [RouterLink, RouterLinkActive, TooltipModule],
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
  nav = navigation;
}
