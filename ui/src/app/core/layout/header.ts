import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { PopoverModule } from 'primeng/popover';
import { filter, map } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from '../services/actions.service';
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
    const name = this.path().split('/')[1];
    return name === 'dashboard'
      ? 'Overview'
      : name
        ? name.charAt(0).toUpperCase() + name.slice(1)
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
    command: () => this.a.open(label),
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
  private api = inject(ApiClient);
  results = signal<{ label: string; detail: string; link: string; icon: string }[]>([]);
  searchLoading = signal(false);
  searchError = signal('');
  constructor() {
    effect((onCleanup) => {
      const search = this.query().trim();
      let active = true;
      this.results.set([]);
      this.searchError.set('');
      this.searchLoading.set(!!search);
      const timer = setTimeout(async () => {
        if (!search) return;
        try {
          const rows = await this.api.read<
            { label: string; detail: string; link: string; icon: string }[]
          >('workspace/search', { search });
          if (active) this.results.set(rows);
        } catch (error) {
          if (active) this.searchError.set((error as Error).message);
        } finally {
          if (active) this.searchLoading.set(false);
        }
      }, 350);
      onCleanup(() => {
        active = false;
        clearTimeout(timer);
      });
    });
  }
}
