import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { providePrimeNG } from 'primeng/config';
import { Paginator } from 'primeng/paginator';
import { AuthStore } from '../../core/auth/auth-store';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { RemotePageState } from './remote-page-state';

function setup(resource = 'trips') {
  const repository = {
    resource: signal(resource),
    detailId: signal(''),
    loading: signal(false),
    error: signal(''),
    meta: signal({ page: 1, pageSize: 25, total: 60 }),
    query: signal({ status: 'ACTIVE', page: 1, pageSize: 25 }),
    relatedPages: signal({}),
    loadPage: vi.fn(),
  };
  TestBed.configureTestingModule({
    imports: [RemotePageState],
    providers: [
      { provide: AuthStore, useValue: { company: signal(null), user: signal(null) } },
      providePrimeNG({ unstyled: true }),
      { provide: WorkspaceRepository, useValue: repository },
    ],
  });
  const fixture = TestBed.createComponent(RemotePageState);
  fixture.componentRef.setInput('part', 'pager');
  fixture.detectChanges();
  return { fixture, repository };
}

describe('List pagination', () => {
  it('lets a user reach the next page while preserving the active filters', () => {
    const { fixture, repository } = setup();
    const next = fixture.nativeElement.querySelector(
      'button[aria-label="Next Page"]',
    ) as HTMLButtonElement;
    expect(next).not.toBeNull();
    next.click();
    expect(repository.loadPage).toHaveBeenCalledWith({ status: 'ACTIVE', page: 2, pageSize: 25 });
  });

  it('does not duplicate the load table paginator or paginate dashboard summaries', () => {
    const { fixture, repository } = setup('loads');
    expect(fixture.debugElement.query(By.directive(Paginator))).toBeNull();
    repository.resource.set('dashboard');
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(Paginator))).toBeNull();
  });

  it('does not show pagination for a failed request', () => {
    const { fixture, repository } = setup();
    repository.error.set('Could not load trips');
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(Paginator))).toBeNull();
  });
});
