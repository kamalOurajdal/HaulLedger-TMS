import { Component, InjectionToken, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Observable, Subject } from 'rxjs';
import { ActionsService } from '../../core/services/actions.service';
import { ActionForm } from './action-form';
import { FormSection } from './form-fields';
import { RecordForm } from './record-form';

@Component({ template: '' })
class TestActionForm extends ActionForm {
  readonly form = new FormGroup({ name: new FormControl('', Validators.required) });
  readonly sections: FormSection[] = [
    { label: 'Details', fields: [{ key: 'name', label: 'Name' }] },
  ];
  readonly request = new Subject<void>();
  readonly persist = vi.fn(() => this.execute(this.request));

  protected override saveRecord() {
    return this.persist();
  }
}

const recordRequest = new InjectionToken<Observable<Record<string, unknown>>>('record request');

@Component({ template: '' })
class TestRecordForm extends RecordForm {
  readonly persist = vi.fn().mockResolvedValue(undefined);

  protected override saveRecord() {
    return this.persist(this.form.getRawValue());
  }

  constructor() {
    super([]);
    this.loadRecord(inject(recordRequest), (record) => record);
  }
}

describe('shared action form', () => {
  let actions: {
    title: ReturnType<typeof signal<string>>;
    finish: ReturnType<typeof vi.fn>;
    dirtyCheck?: () => boolean;
  };

  beforeEach(() => {
    actions = { title: signal('Add Item'), finish: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [{ provide: ActionsService, useValue: actions }],
    });
  });

  it('tracks unsaved changes before the wizard is rendered', () => {
    const form = TestBed.createComponent(TestActionForm).componentInstance;
    expect(actions.dirtyCheck?.()).toBe(false);
    form.form.markAsDirty();
    expect(actions.dirtyCheck?.()).toBe(true);
    expect(form.wizard).toBe(form.wizard);
    expect(form.wizard.form).toBe(form.form);
  });

  it('validates child controls before calling its save implementation', async () => {
    const form = TestBed.createComponent(TestActionForm).componentInstance;
    await form.save();
    expect(form.form.controls.name.touched).toBe(true);
    expect(form.persist).not.toHaveBeenCalled();
    expect(actions.finish).not.toHaveBeenCalled();
    expect(form.wizard.error).toBe('Check the highlighted fields.');
  });

  it('blocks duplicate saves and marks the form pristine after success', async () => {
    const form = TestBed.createComponent(TestActionForm).componentInstance;
    form.form.controls.name.setValue('Item');
    form.form.markAsDirty();
    const saving = form.save();
    await form.save();
    expect(form.persist).toHaveBeenCalledOnce();
    expect(form.wizard.saving).toBe(true);
    form.request.next();
    await saving;
    expect(actions.finish).toHaveBeenCalledExactlyOnceWith('Add Item saved.');
    expect(actions.dirtyCheck?.()).toBe(false);
    expect(form.wizard.saving).toBe(false);
  });

  it('keeps edits and displays a failed save without closing the dialog', async () => {
    const form = TestBed.createComponent(TestActionForm).componentInstance;
    form.form.controls.name.setValue('Item');
    form.form.markAsDirty();
    const saving = form.save();
    form.request.error(new Error('Unable to save item.'));
    await saving;
    expect(form.wizard.error).toBe('Unable to save item.');
    expect(form.form.dirty).toBe(true);
    expect(form.wizard.saving).toBe(false);
    expect(actions.finish).not.toHaveBeenCalled();
  });

  it('unsubscribes a pending save when the form is destroyed', async () => {
    const fixture = TestBed.createComponent(TestActionForm);
    const form = fixture.componentInstance;
    form.form.controls.name.setValue('Item');
    const saving = form.save();
    expect(form.request.observed).toBe(true);
    fixture.destroy();
    await saving;
    expect(form.request.observed).toBe(false);
    expect(actions.finish).not.toHaveBeenCalled();
  });

  it('blocks saves until the edit record loads and converts field values', async () => {
    const request = new Subject<Record<string, unknown>>();
    actions.title.set('Edit Truck');
    TestBed.overrideProvider(recordRequest, { useValue: request });
    const fixture = TestBed.createComponent(TestRecordForm);
    const form = fixture.componentInstance;
    expect(form.initializing()).toBe(true);
    await form.save();
    expect(form.persist).not.toHaveBeenCalled();
    request.next({
      unitNumber: 'T01',
      status: 'AVAILABLE',
      year: '2024',
      registrationExpiration: '2027-06-15T00:00:00.000Z',
    });
    fixture.detectChanges();
    expect(form.initializing()).toBe(false);
    expect(form.form.get('year')?.value).toBe(2024);
    expect(form.form.get('registrationExpiration')?.value).toEqual(new Date(2027, 5, 15));
    expect(form.form.pristine).toBe(true);
    await form.save();
    expect(form.persist).toHaveBeenCalledOnce();
    expect(actions.finish).toHaveBeenCalledWith('Edit Truck saved.');
  });

  it('blocks saves after edit-record loading fails', async () => {
    const request = new Subject<Record<string, unknown>>();
    actions.title.set('Edit Truck');
    TestBed.overrideProvider(recordRequest, { useValue: request });
    const fixture = TestBed.createComponent(TestRecordForm);
    const form = fixture.componentInstance;
    request.error(new Error('Truck unavailable.'));
    fixture.detectChanges();
    expect(form.initializing()).toBe(false);
    expect(form.initializationError()).toBe('Truck unavailable.');
    await form.save();
    expect(form.persist).not.toHaveBeenCalled();
  });
});
