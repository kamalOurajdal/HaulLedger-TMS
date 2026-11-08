import { DocumentActionsService } from '../../features/documents/document-actions.service';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { PopoverModule } from 'primeng/popover';
import { debounceTime, filter, map, of, switchMap } from 'rxjs';
import { requestState } from '../../shared/utils/request-state';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from '../services/actions.service';
import { SearchService } from '../services/search.service';
@Component({
  selector: 'app-header',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    MenuModule,
    PopoverModule,
    Dialog,
  ],
  templateUrl: './header.html',
})
export class AppHeader {
  auth = inject(AuthStore);
  readonly documentActions = inject(DocumentActionsService);
  a = inject(ActionsService);
  router = inject(Router);
  dark = input(false);
  toggleSidebar = output<void>();
  toggleTheme = output<void>();
  searchOpen = false;
  query = signal('');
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
    command: () =>
      label === 'Upload Document' ? this.documentActions.upload() : this.a.open(label),
  }));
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
  private readonly searchService = inject(SearchService);
  private readonly searchState = toSignal(
    toObservable(this.query).pipe(
      debounceTime(350),
      switchMap((query) =>
        requestState(query.trim() ? this.searchService.search(query.trim()) : of([])),
      ),
    ),
  );
  readonly results = computed(() => this.searchState()?.value ?? []);
  readonly searchLoading = computed(() => this.searchState()?.loading ?? false);
  readonly searchError = computed(() => this.searchState()?.error ?? '');
}
