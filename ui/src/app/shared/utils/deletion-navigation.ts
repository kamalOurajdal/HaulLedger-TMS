import { Router } from '@angular/router';
import { AuthStore } from '../../core/auth/auth-store';

/** Called only after a successful mutation; never redirects another record or company. */
export async function navigateAfterDeletion(
  router: Router,
  auth: AuthStore,
  companyId: string | undefined,
  path: string,
  id: string,
) {
  if (companyId === auth.company()?.id && router.url.split(/[?#]/)[0] === `/${path}/${id}`)
    await router.navigate(['/', path]);
}
