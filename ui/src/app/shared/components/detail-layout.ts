import { Directive } from '@angular/core';

/** Detail-only layout primitives. Resource templates retain their semantic markup and order. */
@Directive({
  selector: '[appDetailPage]',
  host: {
    class:
      'block min-w-0 max-w-full [&_.p-tabs]:min-w-0 [&_.p-tabs]:bg-transparent [&_.p-tablist]:rounded-t-xl [&_.p-tablist-tab-list]:px-2 [&_.p-tabpanels]:p-0 [&_.p-tabpanels]:pt-5 [&_.p-tabpanel]:min-w-0 [&_.numeric]:text-right [&_.numeric]:tabular-nums [&_app-data-table]:block [&_app-data-table]:min-w-0 [&_app-related-panel]:block [&_app-related-panel]:min-w-0',
  },
})
export class DetailPage {}

@Directive({
  selector: '[appDetailSection]',
  host: {
    class:
      'block min-w-0 rounded-xl border border-(--border) bg-(--surface) p-5 shadow-(--shadow) sm:p-6 [&_>_p]:mt-3 [&_>_p]:text-sm [&_>_p]:leading-relaxed [&_>_p]:wrap-anywhere',
  },
})
export class DetailSection {}

/** Stacked labels for descriptive fields; templates can choose the column count. */
@Directive({
  selector: 'dl[appDetailFields]',
  host: {
    class:
      'm-0 mt-4 grid items-start gap-x-6 gap-y-5 text-sm [&_>_div]:min-w-0 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-(--muted) [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-(--heading) [&_dd]:wrap-anywhere [&_a]:text-(--accent) [&_a:hover]:underline',
  },
})
export class DetailFields {}

/** Compact label/value rows for financial summaries. */
@Directive({
  selector: 'dl[appDetailList]',
  host: {
    class:
      'm-0 mt-3 divide-y divide-(--border) text-sm [&_>_div]:grid [&_>_div]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [&_>_div]:items-start [&_>_div]:gap-4 [&_>_div]:py-3 [&_dt]:text-(--muted) [&_dd]:m-0 [&_dd]:text-right [&_dd]:font-medium [&_dd]:tabular-nums [&_dd]:wrap-anywhere [&_a]:text-(--accent) [&_a:hover]:underline [&_.total]:font-semibold [&_.total_dd]:text-(--accent)',
  },
})
export class DetailList {}

export const DETAIL_LAYOUT = [DetailPage, DetailSection, DetailFields, DetailList];
