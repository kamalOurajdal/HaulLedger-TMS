import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from './auth-store';
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore),
    router = inject(Router);
  await auth.initialize();
  return (
    auth.authenticated() ||
    router.createUrlTree(['/signin'], { queryParams: { returnUrl: state.url } })
  );
};
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore),
    router = inject(Router);
  await auth.initialize();
  return (
    !auth.authenticated() ||
    router.createUrlTree([auth.company()?.onboardingCompletedAt ? '/dashboard' : '/onboarding'])
  );
};
export function safeReturnUrl(value: string | null) {
  return value?.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !/^\/(signin|signup)/.test(value)
    ? value
    : '/dashboard';
}
