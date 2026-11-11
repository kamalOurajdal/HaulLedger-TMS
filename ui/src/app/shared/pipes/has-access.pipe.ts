import { Pipe, PipeTransform, inject } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';

// Re-evaluate when the signed-in user changes, even if the roles array is unchanged.
@Pipe({ name: 'hasAccess', standalone: true, pure: false })
export class HasAccessPipe implements PipeTransform {
  private readonly auth = inject(AuthStore);

  transform(allowedRoles?: string[]): boolean {
    return this.auth.hasAccess(allowedRoles);
  }
}
