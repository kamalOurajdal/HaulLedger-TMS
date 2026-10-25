import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Component, inject, signal } from '@angular/core';
import { OnboardingService } from '../../core/services/onboarding.service';
import { compact, decimalString } from '../../data-access/http/dto-mappers';
@Component({
  selector: 'app-onboarding',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, InputTextModule],
  templateUrl: './onboarding.html',
})
export class Onboarding {
  service = inject(OnboardingService);
  router = inject(Router);
  steps = [
    'Your company',
    'Your first truck',
    'Your first driver',
    'Operating assumptions',
    'Ready for the road',
  ];
  step = this.service.auth.company()?.onboardingStep ?? 0;
  company = this.service.auth.company()?.name ?? '';
  dot = this.service.auth.company()?.dotNumber ?? '';
  mc = this.service.auth.company()?.mcNumber ?? '';
  truck = '';
  make = '';
  model = '';
  year = new Date().getFullYear();
  odometer = 0;
  firstName = '';
  lastName = '';
  email = '';
  phone = '';
  payRate = 0.65;
  operatingCost = Number(this.service.auth.company()?.operatingCostPerMile ?? 0);
  target = Number(this.service.auth.company()?.targetProfitPerMile ?? 1);
  busy = signal(false);
  error = signal('');
  async next(skip = false) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      let value: Record<string, unknown> = {};
      if (this.step === 0) {
        if (!this.company.trim()) throw Error('Enter your company name.');
        value = {
          company: compact({ name: this.company.trim(), dotNumber: this.dot, mcNumber: this.mc }),
        };
      }
      if (this.step === 1) {
        if (!skip && !this.truck.trim())
          throw Error('Enter the truck unit number or skip this step.');
        value = skip
          ? { skip: true }
          : {
              truck: compact({
                unitNumber: this.truck.trim(),
                make: this.make,
                model: this.model,
                year: this.year,
                odometer: decimalString(this.odometer),
              }),
            };
      }
      if (this.step === 2) {
        if (!skip && (!this.firstName.trim() || !this.lastName.trim()))
          throw Error('Enter the driver’s first and last name or skip this step.');
        value = skip
          ? { skip: true }
          : {
              driver: compact({
                firstName: this.firstName.trim(),
                lastName: this.lastName.trim(),
                email: this.email,
                phone: this.phone,
                defaultPayMethod: 'PER_MILE',
                defaultPayRate: decimalString(this.payRate, 4),
              }),
            };
      }
      if (this.step === 3)
        value = {
          company: {
            operatingCostPerMile: decimalString(this.operatingCost, 4),
            targetProfitPerMile: decimalString(this.target, 4),
          },
        };
      await this.service.save(this.step, value);
      this.step = this.service.auth.company()?.onboardingStep ?? this.step + 1;
      if (this.step === 5) await this.router.navigate(['/dashboard']);
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
