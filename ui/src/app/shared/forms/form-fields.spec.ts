import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { FieldType } from '../types/form-field';
import { FormField, FormFields, FormOption } from './form-fields';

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

function render(field: FormField, value = '') {
  const fixture = TestBed.createComponent(TestForm);
  const host = fixture.componentInstance;
  host.fields = [field];
  host.form.controls.relatedId.setValue(value);
  fixture.detectChanges();
  return { fixture, form: host.form, component: host.component() };
}

function remoteField(overrides: Partial<FormField> = {}): FormField {
  return {
    key: 'relatedId',
    label: 'Related record',
    type: FieldType.Select,
    options: [],
    loadOptions: vi.fn(() => of([{ value: 'other', label: 'Other record' }])),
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
    form.patchValue({ relatedId: 'second' }, { emitEvent: false });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(first.observed).toBe(false);
    second.next({ value: 'second', label: 'Second record' });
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
    await vi.waitFor(() => expect(field.loadOptions).toHaveBeenCalledWith('Other'), {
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
