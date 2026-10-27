import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { RemotePageState } from './remote-page-state';
describe('list pagination inputs', () => {
  it('emits the requested page and never reads feature data', () => {
    TestBed.configureTestingModule({ providers: [providePrimeNG({ unstyled: true })] });
    const fixture = TestBed.createComponent(RemotePageState);
    fixture.componentRef.setInput('meta', { page: 1, pageSize: 25, total: 60, totalPages: 3 });
    const next = vi.fn();
    fixture.componentInstance.pageChange.subscribe(next);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Next Page"]').click();
    expect(next).toHaveBeenCalledWith({ page: 2, pageSize: 25 });
    fixture.componentRef.setInput('error', 'Could not load records');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('p-paginator')).toBeNull();
  });
});
