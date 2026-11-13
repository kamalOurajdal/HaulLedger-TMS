import { FormMode } from '../../shared/forms/form-dialog-data';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, computed, HostListener, inject, input, output, PLATFORM_ID } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogService, DynamicDialogRef } from 'primeng/dynamicdialog';
import { MenuModule } from 'primeng/menu';
import { PopoverModule } from 'primeng/popover';
import { filter, map } from 'rxjs';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from '../services/actions.service';
import { WorkspaceSearch } from './workspace-search';
import { ExpenseForm } from '../../features/expenses/expense-form/expense-form';
import { FuelForm } from '../../features/fuel/fuel-form/fuel-form';
import { InvoiceEditor } from '../../features/invoices/invoice-editor/invoice-editor';
import { LoadForm } from '../../features/loads/load-form/load-form';
import { MaintenanceForm } from '../../features/maintenance/maintenance-form/maintenance-form';
import { PerDiemForm } from '../../features/per-diems/per-diem-form/per-diem-form';
import { TripForm } from '../../features/trips/trip-form/trip-form';
import { Tooltip } from 'primeng/tooltip';
@Component({
  selector: 'app-header',
  imports: [CommonModule, RouterLink, ButtonModule, MenuModule, PopoverModule, Tooltip],
  templateUrl: './header.html',
})
export class AppHeader {
  auth = inject(AuthStore);
  a = inject(ActionsService);
  router = inject(Router);
  dark = input(false);
  toggleSidebar = output<void>();
  toggleTheme = output<void>();
  private readonly dialogs = inject(DialogService);
  private readonly platform = inject(PLATFORM_ID);
  private searchRef: DynamicDialogRef | null = null;
  path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  context = computed(() => {
    const name = this.router.parseUrl(this.path()).root.children['primary']?.segments[0]?.path;
    return name === 'dashboard'
      ? 'Overview'
      : name
        ? (name.charAt(0).toUpperCase() + name.slice(1)).replaceAll('-', ' ')
        : 'Overview';
  });
  quickItems = [
    'New Trip',
    'New Load',
    'Add Expense',
    'Add Fuel',
    'Upload Document',
    'Add Maintenance',
    'Create Invoice',
    'Add Per Diem',
  ].map((label) => ({
    label,
    icon: 'pi pi-plus',
    command: () => this.openQuickAction(label),
  }));

  private openQuickAction(label: string) {
    switch (label) {
      case 'New Trip':
        return this.a.show(TripForm, { header: label, data: { mode: FormMode.Create } });
      case 'New Load':
        return this.a.show(LoadForm, { header: label, data: { mode: FormMode.Create } });
      case 'Add Expense':
        return this.a.show(ExpenseForm, { header: label, data: { mode: FormMode.Create } });
      case 'Add Fuel':
        return this.a.show(FuelForm, { header: label, data: { mode: FormMode.Create } });
      case 'Add Maintenance':
        return this.a.show(MaintenanceForm, { header: label, data: { mode: FormMode.Create } });
      case 'Create Invoice':
        return this.a.show(InvoiceEditor, { header: label, data: { mode: FormMode.Create } });
      case 'Add Per Diem':
        return this.a.show(PerDiemForm, { header: label, data: { mode: FormMode.Create } });
      default:
        return this.a.uploadDocument();
    }
  }
  profileItems = computed(() => [
    { label: [this.auth.user()?.firstName, this.auth.user()?.lastName].join(' '), disabled: true },
    { label: 'Company settings', icon: 'pi pi-cog', routerLink: '/settings' },
    { label: 'Getting started', icon: 'pi pi-compass', routerLink: '/onboarding' },
    {
      label: 'Sign out',
      icon: 'pi pi-sign-out',
      command: async () => {
        try {
          await this.auth.logout();
          await this.router.navigate(['/signin']);
        } catch (error) {
          this.a.notify((error as Error).message, 'Sign out failed', 'error');
        }
      },
    },
  ]);
  openSearch() {
    if (this.searchRef) {
      this.searchRef.close();
      return;
    }
    const ref = this.dialogs.open(WorkspaceSearch, {
      header: 'Search your workspace',
      modal: true,
      width: '38.75rem',
      closable: true,
      closeOnEscape: true,
      dismissableMask: true,
      breakpoints: { '700px': '94vw' },
    });
    this.searchRef = ref;
    ref?.onClose.subscribe(() => {
      if (this.searchRef === ref) this.searchRef = null;
    });
  }

  private readonly mac =
    isPlatformBrowser(this.platform) && /Mac|iPhone|iPad/.test(navigator.userAgent);
  readonly searchShortcut = this.mac ? '⌘K' : 'Ctrl+K';

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    }
  }
}
