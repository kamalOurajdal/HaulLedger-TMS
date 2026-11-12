import { provideFormDialog } from '../../testing/form-dialog';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActionsService } from '../../core/services/actions.service';
import { FormWorkflow } from './form-workflow';

function setup() {
  const form = new FormGroup({
    customer: new FormControl('Acme', Validators.required),
    stops: new FormArray([new FormControl('', Validators.required)]),
  });
  const finish = vi.fn().mockResolvedValue(undefined);
  const notify = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      ...provideFormDialog(false),
      FormWorkflow,
      { provide: ActionsService, useValue: { finish, notify } },
    ],
  });
  const workflow = TestBed.inject(FormWorkflow);
  workflow.init(form, [
    { label: 'Details', fields: [{ key: 'customer', label: 'Customer' }] },
    { label: 'Stops', fields: [], extraControls: ['stops'] },
  ]);
  return { form, workflow, finish, notify };
}

describe('Form step navigation', () => {
  it('opens and identifies an invalid skipped step when Review is clicked', () => {
    const { form, workflow } = setup();
    workflow.go(2);
    expect(workflow.step()).toBe(1);
    expect(form.controls.stops.at(0).touched).toBe(true);
    expect(workflow.error).toContain('Stops');
    form.controls.stops.at(0).setValue('Denver');
    workflow.go(2);
    expect(workflow.step()).toBe(2);
    expect(workflow.error).toBe('');
  });

  it('allows going back without discarding edits and ignores invalid step numbers', () => {
    const { form, workflow } = setup();
    workflow.go(1);
    workflow.go(0);
    workflow.go(-1);
    workflow.go(4);
    expect(workflow.step()).toBe(0);
    expect(form.controls.customer.value).toBe('Acme');
  });

  it('takes an invalid submission to its field instead of saving', async () => {
    const { workflow, finish } = setup();
    const save = vi.fn();
    await workflow.submit(save, 'Saved');
    expect(save).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
    expect(workflow.step()).toBe(1);
  });

  it('keeps the current step and blocks duplicate submissions while saving', async () => {
    const { form, workflow, finish } = setup();
    form.controls.stops.at(0).setValue('Denver');
    workflow.go(2);
    let complete!: () => void;
    const pending = new Promise<void>((resolve) => {
      complete = resolve;
    });
    const save = vi.fn(() => pending);
    const submission = workflow.submit(save, 'Saved');
    workflow.go(0);
    await workflow.submit(save, 'Saved');
    expect(workflow.step()).toBe(2);
    expect(save).toHaveBeenCalledTimes(1);
    complete();
    await submission;
    expect(finish).toHaveBeenCalledOnce();
    expect(workflow.saving).toBe(false);
  });
});

it('notifies on save failure, stops saving, and permits retry', async () => {
  const { form, workflow, finish, notify } = setup();
  form.controls.stops.at(0).setValue('Denver');
  form.markAsDirty();
  await workflow.submit(() => Promise.reject(new Error('Save unavailable')), 'Saved');
  expect(notify).toHaveBeenCalledWith('Save unavailable', 'Could not save', 'error');
  expect(workflow.error).toBe('Save unavailable');
  expect(workflow.saving).toBe(false);
  expect(form.dirty).toBe(true);
  expect(finish).not.toHaveBeenCalled();
  await workflow.submit(() => Promise.resolve(), 'Saved');
  expect(finish).toHaveBeenCalledOnce();
});
