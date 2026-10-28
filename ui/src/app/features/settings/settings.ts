import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { filter, firstValueFrom, Observable, startWith, Subject, switchMap, take } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ALLOCATION_OPTIONS } from '../../core/config/domain-metadata';
import { ActionsService } from '../../core/services/actions.service';
import { SHARED } from '../../shared/components/ui';
import { decimalString } from '../../shared/forms/input-values';
import { requestState } from '../../shared/utils/request-state';
import { ExpenseCategories } from '../expense-categories/expense-categories';
import { CompanyPerDiemPolicyForm } from '../per-diems/policy-forms';
import { ProfitabilityService } from '../profitability/profitability.service';
import { SettingsService } from './settings.service';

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
  readonly auth = inject(AuthStore);
  readonly companyProfile = computed(() => this.auth.company());
  private readonly commandDestroy = inject(DestroyRef);
  private profitabilityService = inject(ProfitabilityService);
  a = inject(ActionsService);
  data = inject(SettingsService);
  section = 'Company';
  profitability = {
    ...{
      defaultAllocationMethod: this.auth.company()?.defaultAllocationMethod ?? 'ATTRIBUTABLE_MILES',
      targetProfitPerMile: this.auth.company()?.targetProfitPerMile ?? '1',
      operatingCostPerMile: this.auth.company()?.operatingCostPerMile ?? '0',
    },
    targetProfitPerMile: Number(
      {
        defaultAllocationMethod:
          this.auth.company()?.defaultAllocationMethod ?? 'ATTRIBUTABLE_MILES',
        targetProfitPerMile: this.auth.company()?.targetProfitPerMile ?? '1',
        operatingCostPerMile: this.auth.company()?.operatingCostPerMile ?? '0',
      }.targetProfitPerMile,
    ),
    operatingCostPerMile: Number(
      {
        defaultAllocationMethod:
          this.auth.company()?.defaultAllocationMethod ?? 'ATTRIBUTABLE_MILES',
        targetProfitPerMile: this.auth.company()?.targetProfitPerMile ?? '1',
        operatingCostPerMile: this.auth.company()?.operatingCostPerMile ?? '0',
      }.operatingCostPerMile,
    ),
  };
  allocationOptions = ALLOCATION_OPTIONS.filter((o) => !['MANUAL', 'NONE'].includes(o.value));
  async saveProfitability() {
    await this.persist(
      () =>
        this.profitabilityService.setProfitabilitySettings({
          ...this.profitability,
          targetProfitPerMile: decimalString(this.profitability.targetProfitPerMile, 4)!,
          operatingCostPerMile: decimalString(this.profitability.operatingCostPerMile, 4)!,
        }),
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
    { name: 'Team', icon: 'pi-users' },
  ];
  companyFields = [
    { key: 'name', label: 'Company name' },
    { key: 'dotNumber', label: 'USDOT' },
    { key: 'mcNumber', label: 'MC number' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'address', label: 'Business address' },
  ];
  busy = signal(false);
  refreshing = signal(false);
  error = signal('');
  async refresh() {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.error.set('');
    try {
      await this.auth.reload();
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.refreshing.set(false);
    }
  }
  company: Record<string, string> = {
    name: this.companyProfile()?.name ?? '',
    dotNumber: this.companyProfile()?.dotNumber ?? '',
    mcNumber: this.companyProfile()?.mcNumber ?? '',
    phone: this.companyProfile()?.phone ?? '',
    email: this.companyProfile()?.email ?? '',
    address: this.companyProfile()?.address ?? '',
  };

  private readonly selectedSection = signal('Company');
  private readonly selectedSection$ = toObservable(this.selectedSection);
  private readonly teamRefresh = new Subject<void>();
  private readonly teamState = toSignal(
    toObservable(this.auth.company).pipe(
      switchMap(() =>
        this.selectedSection$.pipe(
          filter((name) => name === 'Team'),
          take(1),
          switchMap(() =>
            this.teamRefresh.pipe(
              startWith(undefined),
              switchMap(() => requestState(this.data.team())),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly team = computed(() => this.teamState()?.value?.data ?? []);
  readonly teamLoading = computed(() => this.teamState()?.loading ?? true);
  readonly teamError = computed(() => this.teamState()?.error ?? '');
  selectSection(name: string) {
    this.section = name;
    this.selectedSection.set(name);
  }
  private async persist(action: () => Observable<unknown>, message: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(action().pipe(takeUntilDestroyed(this.commandDestroy)));
      await this.auth.reload();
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
      await this.auth.updateCompany({
        name: this.company['name'],
        dotNumber: this.company['dotNumber'],
        mcNumber: this.company['mcNumber'],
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
  driverDefaultsForm = {
    ...{
      defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
      defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
      complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
    },
    defaultReimbursementPercent: Number(
      {
        defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
        defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
        complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
      }.defaultReimbursementPercent,
    ),
    defaultDeductionPercent: Number(
      {
        defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
        defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
        complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
      }.defaultDeductionPercent,
    ),
  };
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
      () =>
        this.data.setDriverDefaults({
          ...defaults,
          defaultReimbursementPercent: decimalString(defaults.defaultReimbursementPercent)!,
          defaultDeductionPercent: decimalString(defaults.defaultDeductionPercent)!,
        }),
      'Driver defaults saved.',
    );
  }
}
