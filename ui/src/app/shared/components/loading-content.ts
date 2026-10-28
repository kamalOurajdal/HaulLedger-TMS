import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';

/** The content establishes the dimensions; the skeleton fills exactly that space. */
@Component({
  selector: 'app-loading-content',
  imports: [SkeletonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-grid min-w-0 max-w-full align-top' },
  template: `
    <div
      class="min-w-0 [&_>_.p-button]:align-top"
      [class.invisible]="loading()"
      [attr.aria-hidden]="loading() ? 'true' : null"
      [attr.inert]="loading() ? '' : null"
    >
      <ng-content />
    </div>
    @if (loading()) {
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <p-skeleton class="block" width="100%" height="100%" [borderRadius]="radius()" />
      </div>
    }
  `,
})
export class LoadingContent {
  loading = input(false);
  radius = input('var(--p-skeleton-border-radius)');
}
