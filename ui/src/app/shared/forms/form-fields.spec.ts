import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Select } from 'primeng/select';
import { of, Subject, throwError } from 'rxjs';
import { FieldType } from '../types/form-field';
import { FormField, FormFields, FormOption, FormOptionPage } from './form-fields';

@Component({
  imports: [FormFields],
  changeDetection: ChangeDetectionStrategy.Default,
  template: '<app-form-fields [form]="form" [fields]="fields" />',
})
class TestForm {
  form = new FormGroup({ relatedId: new FormControl('') });
  fields: FormField[] = [];
  readonly component = viewChild.required(FormFields);
}

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [MessageService] });
});

function render(field: FormField, value = '') {
  const fixture = TestBed.createComponent(TestForm);
  const host = fixture.componentInstance;
  host.fields = [field];
  host.form.controls.relatedId.setValue(value);
  fixture.detectChanges();
  return { fixture, form: host.form, component: host.component() };
}

function optionPage(options: FormOption[] = [], hasMore = false): FormOptionPage {
  return { options, hasMore };
}

function remoteField(overrides: Partial<FormField> = {}): FormField {
  return {
    key: 'relatedId',
    label: 'Related record',
    type: FieldType.Select,
    options: [],
    loadOptions: vi.fn(() => of(optionPage([{ value: 'other', label: 'Other record' }]))),
    ...overrides,
  };
}

describe('remote form selections', () => {
  it('displays a saved record by ID without opening the dropdown or fetching a list page', () => {
    const field = remoteField({
      loadOption: vi.fn((value) => of({ value, label: 'Saved record outside first page' })),
    });
    const { fixture, form } = render(field, 'saved');
    fixture.detectChanges();

    expect(field.loadOption).toHaveBeenCalledExactlyOnceWith('saved');
    expect(field.loadOptions).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.p-select-label').textContent).toContain(
      'Saved record outside first page',
    );
    expect(form.controls.relatedId.value).toBe('saved');
    expect(form.pristine).toBe(true);
  });

  it('resolves values patched later, including silent patches, and cancels stale lookups', () => {
    const first = new Subject<FormOption>();
    const second = new Subject<FormOption>();
    const field = remoteField({
      loadOption: vi.fn((value) => (value === 'first' ? first : second)),
    });
    const { fixture, form, component } = render(field);
    expect(field.loadOption).not.toHaveBeenCalled();

    form.patchValue({ relatedId: 'first' });
    fixture.detectChanges();
    expect(first.observed).toBe(true);
    expect(component.isLoading(field)).toBe(true);
    expect(component.loadingLabel(field)).toBe('Loading selection…');
    form.patchValue({ relatedId: 'second' }, { emitEvent: false });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(first.observed).toBe(false);
    second.next({ value: 'second', label: 'Second record' });
    second.complete();
    expect(component.isLoading(field)).toBe(false);
    fixture.detectChanges();

    expect(component.selectOptions(field)).toEqual([{ value: 'second', label: 'Second record' }]);
    expect(fixture.nativeElement.querySelector('.p-select-label').textContent).toContain(
      'Second record',
    );
    fixture.destroy();
    expect(second.observed).toBe(false);
  });

  it('retains the saved option when searching returns only different records', async () => {
    const field = remoteField({
      loadOption: (value) => of({ value, label: 'Saved record' }),
    });
    const { component, form } = render(field, 'saved');
    component.search(field, 'Other');
    await vi.waitFor(() => expect(field.loadOptions).toHaveBeenCalledWith('Other', 1, 20), {
      timeout: 1500,
    });

    expect(component.selectOptions(field)).toEqual([
      { value: 'saved', label: 'Saved record' },
      { value: 'other', label: 'Other record' },
    ]);
    expect(form.controls.relatedId.value).toBe('saved');
  });

  it('merges late edit options with cached results and avoids a lookup for an existing option', () => {
    const field = remoteField({
      options: [
        { value: 'saved', label: 'Saved record' },
        { value: 'unrelated', label: 'Unrelated initial option' },
      ],
      loadOption: vi.fn(),
    });
    const { fixture, component } = render(field, 'saved');
    component.remoteOptions.set({ relatedId: [{ value: 'other', label: 'Other record' }] });
    fixture.detectChanges();

    expect(field.loadOption).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.p-select-label').textContent).toContain(
      'Saved record',
    );
    expect(component.selectOptions(field)).toHaveLength(2);
  });

  it('preserves the saved ID if its lookup fails and resolves a later selection', () => {
    const field = remoteField({
      loadOption: vi.fn((value) =>
        value === 'missing'
          ? throwError(() => new Error('Not found'))
          : of({ value, label: 'Available record' }),
      ),
    });
    const { fixture, form, component } = render(field, 'missing');
    fixture.detectChanges();
    expect(form.controls.relatedId.value).toBe('missing');
    expect(field.loadOption).toHaveBeenCalledTimes(1);

    form.patchValue({ relatedId: 'available' });
    fixture.detectChanges();
    expect(component.selectOptions(field)).toEqual([
      { value: 'available', label: 'Available record' },
    ]);
  });

  it('cancels a lookup when its field leaves the current wizard step', () => {
    const pending = new Subject<FormOption>();
    const field = remoteField({ loadOption: () => pending });
    const { fixture } = render(field, 'saved');
    expect(pending.observed).toBe(true);
    fixture.componentInstance.fields = [];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(pending.observed).toBe(false);
  });
});

describe('remote select loading feedback', () => {
  const scrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  beforeAll(() => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn((media: string) => ({
        matches: false,
        media,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    if (scrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', scrollIntoView);
    else delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('shows loading in the open dropdown, keeps the selection, and waits before showing empty results', async () => {
    const request = new Subject<FormOptionPage>();
    const field = remoteField({
      options: [{ value: 'saved', label: 'Saved record' }],
      loadOptions: vi.fn(() => request),
    });
    const { fixture, component, form } = render(field, 'saved');
    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
    select.show();
    fixture.detectChanges();
    await vi.waitFor(() => expect(field.loadOptions).toHaveBeenCalled());
    fixture.detectChanges();

    expect(component.isLoading(field)).toBe(true);
    expect(fixture.nativeElement.querySelector('p-select').getAttribute('aria-busy')).toBe('true');
    expect(document.body.querySelector('.p-select-overlay')?.textContent).toContain(
      'Loading options…',
    );
    expect(document.body.querySelector('.p-select-overlay')?.textContent).not.toContain(
      'No options available.',
    );
    expect(fixture.nativeElement.querySelector('.p-select-label').textContent).toContain(
      'Saved record',
    );
    expect(select.loading()).toBe(false);
    expect(form.controls.relatedId.enabled).toBe(true);

    request.next(optionPage([]));
    request.complete();
    fixture.detectChanges();
    expect(component.isLoading(field)).toBe(false);
    expect(document.body.querySelector('.p-select-overlay')?.textContent).not.toContain(
      'Loading options…',
    );
    expect(form.controls.relatedId.value).toBe('saved');
  });

  it('cancels stale searches immediately and keeps loading through the next debounce', async () => {
    const first = new Subject<FormOptionPage>();
    const second = new Subject<FormOptionPage>();
    const field = remoteField({
      loadOptions: vi.fn((query) => (query === 'first' ? first : second)),
    });
    const { component } = render(field);
    component.search(field, 'first');
    expect(component.isLoading(field)).toBe(true);
    expect(component.loadingLabel(field)).toBe('Searching…');
    await vi.waitFor(() => expect(first.observed).toBe(true), { timeout: 1500 });

    component.search(field, 'second');
    expect(first.observed).toBe(false);
    expect(component.isLoading(field)).toBe(true);
    await vi.waitFor(() => expect(second.observed).toBe(true), { timeout: 1500 });
    second.next(optionPage([{ value: 'second', label: 'Second record' }]));
    second.complete();
    expect(component.isLoading(field)).toBe(false);
    expect(component.selectOptions(field)).toEqual([{ value: 'second', label: 'Second record' }]);
  });

  it('keeps loading until both the saved selection and option search finish', async () => {
    const selection = new Subject<FormOption>();
    const results = new Subject<FormOptionPage>();
    const field = remoteField({ loadOption: () => selection, loadOptions: () => results });
    const { component } = render(field, 'saved');
    component.search(field, '');
    await vi.waitFor(() => expect(results.observed).toBe(true));
    results.next(optionPage([]));
    results.complete();
    expect(component.isLoading(field)).toBe(true);
    expect(component.loadingLabel(field)).toBe('Loading selection…');
    selection.next({ value: 'saved', label: 'Saved record' });
    selection.complete();
    expect(component.isLoading(field)).toBe(false);
  });

  it('clears loading after an error and allows retry without discarding cached options', async () => {
    const field = remoteField({
      options: [{ value: 'saved', label: 'Saved record' }],
      loadOptions: vi
        .fn()
        .mockReturnValueOnce(throwError(() => new Error('Offline')))
        .mockReturnValueOnce(of(optionPage([{ value: 'other', label: 'Other record' }]))),
    });
    const { component, form } = render(field, 'saved');
    const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
    component.search(field, '');
    await vi.waitFor(() =>
      expect(component.searchErrors()[field.key]).toBe('Could not load options.'),
    );
    expect(component.isLoading(field)).toBe(false);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'error',
        detail: 'Offline',
        summary: 'Could not load Related record',
      }),
    );
    expect(component.selectOptions(field)).toEqual([{ value: 'saved', label: 'Saved record' }]);

    component.search(field, '');
    expect(component.searchErrors()[field.key]).toBe('');
    await vi.waitFor(() => expect(component.isLoading(field)).toBe(false));
    expect(component.selectOptions(field)).toHaveLength(2);
    expect(form.controls.relatedId.value).toBe('saved');
  });

  it('cancels pending searches when their wizard field disappears', async () => {
    const pending = new Subject<FormOptionPage>();
    const field = remoteField({ loadOptions: () => pending });
    const { fixture, component } = render(field);
    component.search(field, '');
    await vi.waitFor(() => expect(pending.observed).toBe(true));
    fixture.componentInstance.fields = [];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(pending.observed).toBe(false);
    expect(component.isLoading(field)).toBe(false);
  });
  it('loads 20 options per page near the bottom, avoids duplicate requests, and stops at the last page', async () => {
    const second = new Subject<FormOptionPage>();
    const firstOptions = Array.from({ length: 20 }, (_, i) => ({
      value: String(i),
      label: `Record ${i}`,
    }));
    const field = remoteField({
      loadOption: (value) => of({ value, label: 'Saved record' }),
      loadOptions: vi.fn((_query, page) =>
        page === 1 ? of(optionPage(firstOptions, true)) : second,
      ),
    });
    const { fixture, component, form } = render(field, 'saved');
    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
    select.show();
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.pages()[field.key]?.page).toBe(1));
    fixture.detectChanges();
    expect(field.loadOptions).toHaveBeenCalledExactlyOnceWith('', 1, 20);
    const container = document.body.querySelector('.p-select-list-container') as HTMLElement;
    Object.defineProperties(container, {
      scrollHeight: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 200 },
    });
    container.scrollTop = 100;
    container.dispatchEvent(new Event('scroll'));
    expect(field.loadOptions).toHaveBeenCalledTimes(1);
    container.scrollTop = 580;
    container.dispatchEvent(new Event('scroll'));
    container.dispatchEvent(new Event('scroll'));
    expect(component.loadingLabel(field)).toBe('Loading more…');
    await vi.waitFor(() => expect(field.loadOptions).toHaveBeenCalledWith('', 2, 20));
    expect(field.loadOptions).toHaveBeenCalledTimes(2);
    second.next(
      optionPage([
        { value: '19', label: 'Record 19' },
        { value: '20', label: 'Record 20' },
      ]),
    );
    second.complete();
    expect(component.selectOptions(field)).toHaveLength(22);
    expect(form.controls.relatedId.value).toBe('saved');
    container.dispatchEvent(new Event('scroll'));
    expect(field.loadOptions).toHaveBeenCalledTimes(2);
  });

  it('restarts pagination and cancels an in-flight page when the search changes', async () => {
    const stale = new Subject<FormOptionPage>();
    const field = remoteField({
      loadOptions: vi.fn((query, page) =>
        query === 'new'
          ? of(optionPage([{ value: 'new', label: 'New record' }]))
          : page === 1
            ? of(optionPage([{ value: 'old', label: 'Old record' }], true))
            : stale,
      ),
    });
    const { component } = render(field);
    component.search(field, '');
    await vi.waitFor(() => expect(component.pages()[field.key]?.page).toBe(1));
    component.loadMore(field);
    await vi.waitFor(() => expect(stale.observed).toBe(true));
    component.search(field, 'new');
    expect(stale.observed).toBe(false);
    component.loadMore(field);
    await vi.waitFor(() => expect(field.loadOptions).toHaveBeenCalledWith('new', 1, 20), {
      timeout: 1500,
    });
    expect(component.selectOptions(field)).toEqual([{ value: 'new', label: 'New record' }]);
    expect(component.pages()[field.key]).toEqual({ page: 1, hasMore: false });
    expect(field.loadOptions).toHaveBeenCalledTimes(3);
  });

  it('retries the failed page without dropping loaded options or skipping a page', async () => {
    const field = remoteField({
      loadOptions: vi
        .fn()
        .mockReturnValueOnce(of(optionPage([{ value: 'first', label: 'First' }], true)))
        .mockReturnValueOnce(throwError(() => new Error('Offline')))
        .mockReturnValueOnce(of(optionPage([{ value: 'second', label: 'Second' }]))),
    });
    const { component } = render(field);
    component.search(field, '');
    await vi.waitFor(() => expect(component.pages()[field.key]?.page).toBe(1));
    component.loadMore(field);
    await vi.waitFor(() => expect(component.searchErrors()[field.key]).toBeTruthy());
    expect(component.selectOptions(field)).toEqual([{ value: 'first', label: 'First' }]);
    expect(component.pages()[field.key]?.page).toBe(1);
    component.retryOptions(field);
    await vi.waitFor(() => expect(component.pages()[field.key]?.page).toBe(2));
    expect(field.loadOptions).toHaveBeenNthCalledWith(2, '', 2, 20);
    expect(field.loadOptions).toHaveBeenNthCalledWith(3, '', 2, 20);
    expect(component.selectOptions(field)).toHaveLength(2);
  });
});
