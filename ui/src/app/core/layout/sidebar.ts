import { AuthStore } from '../auth/auth-store';
import { WorkspaceService } from '../services/workspace.service';
import { Component, input, output, inject, computed } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TooltipModule } from 'primeng/tooltip';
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
    label: 'Tax & Reporting',
    items: [
      ['IFTA', 'ifta', 'pi-map'],
      ['Reports', 'reports', 'pi-chart-bar'],
    ],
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
  data = inject(WorkspaceService);
  unread = computed(() => this.data.inbox().filter((item) => item.status !== 'Processed').length);
  collapsed = input(false);
  navigate = output<void>();
  nav = navigation;
}
