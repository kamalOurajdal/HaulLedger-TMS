import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RelatedPanel } from './related-panel';
@Component({
  imports: [RelatedPanel],
  template: `<h1>Parent</h1>
    <app-related-panel [loading]="loading()" [error]="error()" (pageChange)="retry($event)"
      ><ng-template>Loaded panel</ng-template></app-related-panel
    >`,
})
class Host {
  loading = signal(true);
  error = signal('');
  retry = vi.fn();
}
it('shows loading, successful empty content, and retryable errors independently of its parent', () => {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Parent');
  expect(fixture.nativeElement.querySelector('app-loading-skeleton')).not.toBeNull();
  fixture.componentInstance.loading.set(false);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Loaded panel');
  fixture.componentInstance.error.set('Failed');
  fixture.detectChanges();
  fixture.nativeElement.querySelector('button').click();
  expect(fixture.componentInstance.retry).toHaveBeenCalledWith(1);
});
