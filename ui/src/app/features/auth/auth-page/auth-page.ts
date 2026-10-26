import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { safeReturnUrl } from '../../../core/auth/auth-guards';
import { AuthStore } from '../../../core/auth/auth-store';
@Component({
  selector: 'app-auth-page',
  host: { class: 'block min-h-dvh' },
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, CheckboxModule],
  templateUrl: './auth-page.html',
})
export class AuthPage {
  readonly auth = inject(AuthStore);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  signup = this.route.snapshot.routeConfig?.path === 'signup';
  busy = signal(false);
  error = signal('');
  reveal = signal(false);
  form = this.fb.nonNullable.group({
    companyName: ['', this.signup ? [Validators.required, Validators.maxLength(150)] : []],
    firstName: ['', this.signup ? Validators.required : []],
    lastName: ['', this.signup ? Validators.required : []],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(128)]],
    confirmPassword: [''],
    termsAccepted: [false, this.signup ? Validators.requiredTrue : []],
    rememberMe: [false],
  });
  invalid(name: keyof typeof this.form.controls) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }
  async submit() {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    this.error.set('');
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (this.signup && v.password !== v.confirmPassword) {
      this.error.set('The passwords do not match.');
      return;
    }
    this.busy.set(true);
    try {
      if (this.signup)
        await this.auth.signup({
          companyName: v.companyName,
          firstName: v.firstName,
          lastName: v.lastName,
          email: v.email.trim(),
          password: v.password,
          termsAccepted: v.termsAccepted,
        });
      else
        await this.auth.signin({
          email: v.email.trim(),
          password: v.password,
          rememberMe: v.rememberMe,
        });
      await this.router.navigateByUrl(
        this.signup || !this.auth.company()?.onboardingCompletedAt
          ? '/onboarding'
          : safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')),
      );
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
