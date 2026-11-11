import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthStore } from '../../core/auth/auth-store';
import { HasAccessPipe } from './has-access.pipe';

describe('HasAccessPipe', () => {
  it('allows unrestricted actions and checks the current user role', () => {
    const user = signal<{ role: string } | null>(null);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { user, hasAccess: AuthStore.prototype.hasAccess } },
      ],
    });
    const pipe = TestBed.runInInjectionContext(() => new HasAccessPipe());
    expect(pipe.transform()).toBe(true);
    expect(pipe.transform([])).toBe(true);
    expect(pipe.transform(['ADMIN'])).toBe(false);
    user.set({ role: 'ACCOUNTANT' });
    expect(pipe.transform(['OWNER', 'ACCOUNTANT'])).toBe(true);
    expect(pipe.transform(['DISPATCHER'])).toBe(false);
    user.set(null);
    expect(pipe.transform(['ACCOUNTANT'])).toBe(false);
  });
});
