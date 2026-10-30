import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { DataTable } from './data-table';

describe('list loading presentation', () => {
  it('keeps table headers and filters visible, hides stale rows, and shows empty state only after success', async () => {
    TestBed.configureTestingModule({
      imports: [DataTable],
      providers: [
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        ConfirmationService,
        MessageService,
      ],
    });
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('loading', true);
    fixture.componentRef.setInput('serverSorted', true);
    fixture.componentRef.setInput('columns', [{ field: 'referenceNumber', label: 'Reference' }]);
    fixture.componentRef.setInput('rows', [{ referenceNumber: 'stale-value' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Reference');
    expect(fixture.nativeElement.querySelector('app-resource-filters')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('p-skeleton')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('stale-value');
    expect(fixture.nativeElement.querySelector('app-empty')).toBeNull();
    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('p-skeleton')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-empty')).not.toBeNull();
  });
});
