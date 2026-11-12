import { provideFormDialog } from '../../testing/form-dialog';
import { ExpensesActions } from './expenses-actions';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { ExpensesTable } from './expenses-table';

const emptyPage = { data: [], meta: { page: 1, pageSize: 10, total: 30, totalPages: 3 } };
describe('expense list and detail sort requests', () => {
  let get: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    get = vi.fn((path: string) =>
      of(
        path.endsWith('/load-1')
          ? { data: { id: 'load-1', companyId: 'company-1' } }
          : path.endsWith('/stats')
            ? {}
            : emptyPage,
      ),
    );
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        ExpensesActions,

        { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
        { provide: ActionsService, useValue: { saved: new Subject<void>() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: 'load-1' })),
            queryParamMap: new BehaviorSubject(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('resets to page one on sort and retains sorting on later pages without refetching statistics', async () => {
    const screen = TestBed.runInInjectionContext(() => new ExpensesTable());
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    screen.pageChanges.next({ page: 3, pageSize: 10 });
    screen.resourceFilters.apply({ filters: [], sortBy: 'amount', sortOrder: 'asc' });
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    expect(get).toHaveBeenLastCalledWith(
      'expenses',
      expect.objectContaining({ page: 1, sortBy: 'amount', sortOrder: 'asc' }),
    );
    screen.pageChanges.next({ page: 2, pageSize: 10 });
    expect(get).toHaveBeenLastCalledWith(
      'expenses',
      expect.objectContaining({ page: 2, sortBy: 'amount', sortOrder: 'asc' }),
    );
    expect(get.mock.calls.filter(([path]) => path.endsWith('/stats'))).toHaveLength(0);
  });
});
