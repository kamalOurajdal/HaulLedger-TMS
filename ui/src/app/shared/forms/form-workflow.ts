import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { DynamicDialogRef } from 'primeng/dynamicdialog';
import { firstValueFrom, isObservable } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { FormSection } from './form-fields';
/** One form owns all sections, so moving between steps never discards input. */
@Injectable()
export class FormWorkflow {
  step = signal(0);
  private readonly errorState = signal('');
  private readonly savingState = signal(false);
  get error() {
    return this.errorState();
  }
  set error(value: string) {
    this.errorState.set(value);
  }
  get saving() {
    return this.savingState();
  }
  set saving(value: boolean) {
    this.savingState.set(value);
  }

  private readonly actions = inject(ActionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ref = inject(DynamicDialogRef, { optional: true });
  private readonly auth = inject(AuthStore);
  private readonly companyId = this.auth.company()?.id;
  private readonly closeRef = this.ref?.close.bind(this.ref);
  form!: FormGroup;
  sections!: FormSection[];

  init(form: FormGroup, sections: FormSection[]) {
    this.form = form;
    this.sections = sections;
    if (this.ref) {
      const ref = this.ref;
      const previousClose = ref.close.bind(ref);
      const wrapped = () => this.close();
      ref.close = wrapped;
      const unregister = this.actions.registerDialog(
        ref,
        () => form.dirty,
        () => previousClose(),
      );
      const closed = ref.onClose.subscribe(unregister);
      this.destroyRef.onDestroy(() => {
        closed.unsubscribe();
        unregister();
        if (ref.close === wrapped) ref.close = previousClose;
      });
    }
  }

  close() {
    if (this.saving) return;
    if (this.form?.dirty)
      this.actions.confirm('Discard unsaved changes?', () => {
        if (!this.destroyRef.destroyed) this.closeRef?.();
      });
    else this.closeRef?.();
  }

  finish(message: string) {
    if (this.destroyRef.destroyed || this.companyId !== this.auth.company()?.id) return;
    this.form.markAsPristine();
    this.closeRef?.();
    this.actions.finish(message);
  }

  private sectionKeys(section: FormSection): string[] {
    return [
      ...new Set([...section.fields.map((field) => field.key), ...(section.extraControls ?? [])]),
    ];
  }

  validStep(index: number): boolean {
    const section = this.sections[index];

    if (!section) return true;

    return this.sectionKeys(section).every((key) => !this.form.get(key)?.invalid);
  }

  go(index: number) {
    if (this.saving || !Number.isInteger(index) || index < 0 || index > this.sections.length)
      return;
    this.error = '';
    if (index > this.step()) {
      // Clicking a later tab must validate every section it skips.
      for (let i = 0; i < index; i++) {
        const section = this.sections[i];

        this.sectionKeys(section).forEach((key) => this.form.get(key)?.markAllAsTouched());

        if (!this.validStep(i)) {
          this.step.set(i);
          this.error = `Check the highlighted fields in ${section.label} to continue.`;
          return;
        }
      }
    }
    this.step.set(index);
  }

  async submit(work: () => unknown | Promise<unknown>, message: string) {
    if (this.saving) return;
    this.form.markAllAsTouched();
    this.error = '';
    if (this.form.invalid) {
      this.step.set(
        Math.max(
          0,
          this.sections.findIndex((_, i) => !this.validStep(i)),
        ),
      );
      this.error = 'Check the highlighted fields.';
      return;
    }
    this.saving = true;
    try {
      const result = work();
      if (isObservable(result)) await firstValueFrom(result);
      else await result;
      if (this.destroyRef?.destroyed) return;
      this.finish(message);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.error =
        error instanceof Error ? error.message : 'Unable to save. Check the details and try again.';
      this.actions.notify(this.error, 'Could not save', 'error');
    } finally {
      this.saving = false;
    }
  }

  display(key: string, fields: FormSection[] = this.sections): string {
    const value = this.form.get(key)?.value,
      field = fields.flatMap((s) => s.fields).find((f) => f.key === key);
    return (
      field?.options?.find((o) => o.value === value)?.label ??
      (value === true ? 'Yes' : value === false ? 'No' : String(value ?? '—'))
    );
  }
}
