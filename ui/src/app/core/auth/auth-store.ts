import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { AuthProfile } from '../../features/auth/auth.models';
import { Company as AuthCompany } from '../../features/settings/settings.models';
export type { AuthProfile, User as AuthUser } from '../../features/auth/auth.models';
export type { Company as AuthCompany } from '../../features/settings/settings.models';
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private api = inject(ApiClient);
  private platform = inject(PLATFORM_ID);
  private profile = signal<AuthProfile | null>(null);
  private initialization?: Promise<void>;
  readonly user = computed(() => this.profile()?.user ?? null);
  readonly company = computed(() => this.profile()?.company ?? null);
  readonly authenticated = computed(() => !!this.user());
  readonly initialized = signal(false);
  readonly error = signal('');
  readonly initials = computed(() =>
    ((this.user()?.firstName[0] ?? '') + (this.user()?.lastName[0] ?? '')).toUpperCase(),
  );
  hasAccess(allowedRoles?: string[]): boolean {
    return !allowedRoles?.length || allowedRoles.some((role) => role === this.user()?.role);
  }

  initialize() {
    if (!isPlatformBrowser(this.platform)) return Promise.resolve();
    return (this.initialization ??= this.reload()
      .then(
        () => {},
        (error) => {
          if (error.status !== 401) this.error.set(error.message);
        },
      )
      .finally(() => this.initialized.set(true)));
  }
  async reload() {
    this.profile.set(await firstValueFrom(this.api.get<AuthProfile>('auth/me')));
  }
  async signin(value: { email: string; password: string; rememberMe: boolean }) {
    this.profile.set(await firstValueFrom(this.api.post<AuthProfile>('auth/signin', value)));
    this.error.set('');
  }
  async signup(value: {
    companyName: string;
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    termsAccepted: boolean;
  }) {
    this.profile.set(await firstValueFrom(this.api.post<AuthProfile>('auth/signup', value)));
    this.error.set('');
  }
  async logout() {
    await firstValueFrom(this.api.post('auth/logout', {}));
    this.clear();
  }
  clear() {
    this.profile.set(null);
  }
  async updateCompany(value: Partial<AuthCompany>) {
    const company = await firstValueFrom(this.api.patch<AuthCompany>('companies/current', value));
    this.profile.update((p) => (p ? { ...p, company } : p));
  }
}
