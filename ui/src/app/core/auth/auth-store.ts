import { Injectable, inject, signal, computed, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ApiClient } from '../../data-access/http/api-client';
export interface AuthUser {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  active: boolean;
}
export interface AuthCompany {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  dotNumber?: string;
  mcNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  onboardingStep: number;
  onboardingCompletedAt?: string;
  operatingCostPerMile: string;
  targetProfitPerMile: string;
  defaultAllocationMethod: string;
  defaultReimbursementPercent: string;
  defaultDeductionPercent: string;
  complianceWarningDays: number;
}
export interface AuthProfile {
  user: AuthUser;
  company: AuthCompany;
}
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
    this.profile.set(await this.api.read<AuthProfile>('auth/me'));
  }
  async signin(value: { email: string; password: string; rememberMe: boolean }) {
    this.profile.set(await this.api.command<AuthProfile>('POST', 'auth/signin', value));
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
    this.profile.set(await this.api.command<AuthProfile>('POST', 'auth/signup', value));
    this.error.set('');
  }
  async logout() {
    await this.api.command('POST', 'auth/logout', {});
    this.clear();
  }
  clear() {
    this.profile.set(null);
  }
  async updateCompany(value: Partial<AuthCompany>) {
    const company = await this.api.command<AuthCompany>('PATCH', 'companies/current', value);
    this.profile.update((p) => (p ? { ...p, company } : p));
  }
}
