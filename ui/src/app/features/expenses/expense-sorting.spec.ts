import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { Expenses } from './expenses';
import { LoadDetail } from '../loads/load-details/load-detail';

const emptyPage = { data: [], meta: { page: 1, pageSize: 10, total: 30, totalPages: 3 } };
describe('expense list and detail sort requests', () => {
  let get: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    get = vi.fn((path: string) =>
      of(
        path.endsWith('/load-1')
          ? { data: { id: 'load-1', companyId: 'company-1' }, financials: {} }
          : path.endsWith('/stats')
            ? {}
            : emptyPage,
      ),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
        { provide: ActionsService, useValue: { saved: new Subject<void>() } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: 'load-1' })) },
        },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('resets to page one on sort and retains sorting on later pages without refetching statistics', async () => {
    const screen = TestBed.runInInjectionContext(() => new Expenses());
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    screen.pageChanges.next({ page: 3, pageSize: 10 });
    screen.sort.set({ sortBy: 'amount', sortOrder: 'asc' });
    TestBed.tick();
    expect(get).toHaveBeenLastCalledWith(
      'workspace/expenses',
      expect.objectContaining({ page: 1, sortBy: 'amount', sortOrder: 'asc' }),
    );
    screen.pageChanges.next({ page: 2, pageSize: 10 });
    expect(get).toHaveBeenLastCalledWith(
      'workspace/expenses',
      expect.objectContaining({ page: 2, sortBy: 'amount', sortOrder: 'asc' }),
    );
    expect(get.mock.calls.filter(([path]) => path.endsWith('/stats'))).toHaveLength(1);
  });

  it('sorts related expenses remotely and maps their relation objects to labels', () => {
    get.mockImplementation((path: string) =>
      of(
        path.endsWith('/load-1')
          ? { data: { id: 'load-1', companyId: 'company-1' }, financials: {} }
          : {
              ...emptyPage,
              data: [
                {
                  id: 'expense-1',
                  loadId: 'load-1',
                  category: { name: 'Tolls' },
                  vendor: { name: 'Tollway' },
                  load: { loadNumber: 'L-101' },
                },
              ],
            },
      ),
    );
    const screen = TestBed.runInInjectionContext(() => new LoadDetail());
    TestBed.tick();
    screen.selectedTab.set('Expenses');
    TestBed.tick();
    expect(screen.expenses()[0]).toMatchObject({
      description: 'Tolls',
      category: 'Tolls',
      vendor: 'Tollway',
      load: 'L-101',
      status: 'RECORDED',
    });
    screen.expensesPageChanges.next(3);
    screen.expensesSort.set({ sortBy: 'vendor', sortOrder: 'desc' });
    TestBed.tick();
    expect(get).toHaveBeenLastCalledWith(
      'workspace/expenses',
      expect.objectContaining({ loadId: 'load-1', page: 1, sortBy: 'vendor', sortOrder: 'desc' }),
    );
    screen.expensesPageChanges.next(2);
    expect(get).toHaveBeenLastCalledWith(
      'workspace/expenses',
      expect.objectContaining({ page: 2, sortBy: 'vendor' }),
    );
    screen.selectedTab.set('Overview');
    TestBed.tick();
    screen.selectedTab.set('Expenses');
    TestBed.tick();
    expect(screen.expensesSort()).toEqual({ sortBy: 'vendor', sortOrder: 'desc' });
  });
});
