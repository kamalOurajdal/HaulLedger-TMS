import { CompanyPerDiemPolicyForm } from '../per-diems/policy-forms';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { AuthUser } from '../../core/auth/auth-store';
import { ALLOCATION_OPTIONS } from '../../core/config/domain-metadata';
import { ExpenseCategories } from './expense-categories';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { Component, inject, signal } from '@angular/core';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { DOCUMENT } from '@angular/common';
import { SHARED } from '../../shared/components/ui';
import { ActionsService } from '../../core/services/actions.service';
import { WorkspaceService } from '../../core/services/workspace.service';
@Component({
  selector: 'app-settings',
  imports: [
    CompanyPerDiemPolicyForm,
    ExpenseCategories,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
    ToggleSwitchModule,
  ],
  templateUrl: './settings.html',
})
export class Settings {
  a = inject(ActionsService);
  data = inject(WorkspaceService);
  section = 'Company';
  profitability = { ...this.data.profitabilitySettings() };
  allocationOptions = ALLOCATION_OPTIONS.filter((o) => !['MANUAL', 'NONE'].includes(o.value));
  async saveProfitability() {
    await this.persist(
      () => this.data.setProfitabilitySettings(this.profitability),
      'Profitability settings saved.',
    );
  }
  distance = 'Miles';
  currency = 'USD';
  fuel = 'Gallons';
  inviteEmail = '';
  sections = [
    { name: 'Expense Categories', icon: 'pi-tags' },
    { name: 'Company', icon: 'pi-building' },
    { name: 'Preferences', icon: 'pi-sliders-h' },
    { name: 'Per Diem', icon: 'pi-wallet' },
    { name: 'Driver Defaults', icon: 'pi-id-card' },
    { name: 'Profitability', icon: 'pi-calculator' },
    { name: 'IFTA Preferences', icon: 'pi-flag' },
    { name: 'Team', icon: 'pi-users' },
  ];
  companyFields = [
    { key: 'name', label: 'Company name' },
    { key: 'usdot', label: 'USDOT' },
    { key: 'mc', label: 'MC number' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'address', label: 'Business address' },
  ];
  busy = signal(false);
  error = signal('');
  company: Record<string, string> = {
    name: this.data.company().name ?? '',
    usdot: this.data.company().dotNumber ?? '',
    mc: this.data.company().mcNumber ?? '',
    phone: this.data.company().phone ?? '',
    email: this.data.company().email ?? '',
    address: this.data.company().address ?? '',
  };

  private api = inject(ApiClient);
  team = signal<AuthUser[]>([]);
  teamLoading = signal(false);
  async selectSection(name: string) {
    this.section = name;
    if (name !== 'Team') return;
    this.teamLoading.set(true);
    this.error.set('');
    try {
      this.team.set((await this.api.read<Page<AuthUser>>('users', { pageSize: 100 })).data);
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.teamLoading.set(false);
    }
  }
  private async persist(action: () => Promise<unknown>, message: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
      this.a.notify(message);
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async save() {
    if (this.busy()) return;
    if (!this.company['name'].trim()) {
      this.error.set('Enter your company name.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.data.auth.updateCompany({
        name: this.company['name'],
        dotNumber: this.company['usdot'],
        mcNumber: this.company['mc'],
        phone: this.company['phone'],
        email: this.company['email'] || undefined,
        address: this.company['address'],
      });
      this.a.notify('Company details saved.');
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  driverDefaultsForm = { ...this.data.driverDefaults() };
  async saveDriverDefaults() {
    const defaults = this.driverDefaultsForm;
    if (
      defaults.defaultReimbursementPercent < 0 ||
      defaults.defaultDeductionPercent < 0 ||
      defaults.complianceWarningDays < 1
    ) {
      this.a.notify('Driver defaults must be positive.', 'Check your defaults', 'warn');
      return;
    }
    await this.persist(
      () => this.data.setDriverDefaults({ ...defaults }),
      'Driver defaults saved.',
    );
  }
}
