import { DestroyRef, Directive, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { ActionsService } from '../../core/services/actions.service';
import { FormSection } from './form-fields';
import { FormWorkflow } from './form-workflow';

/** Dialog forms define their fields and saveRecord; this class owns the save workflow. */
@Directive()
export abstract class ActionForm {
  readonly actions = inject(ActionsService);
  protected readonly destroyRef = inject(DestroyRef);
  abstract readonly form: FormGroup;
  abstract readonly sections: FormSection[];
  private workflow?: FormWorkflow;

  constructor() {
    this.actions.dirtyCheck = () => this.form.dirty;
  }

  get wizard(): FormWorkflow {
    // Child field initializers must finish before we read their form and sections.
    return (this.workflow ??= new FormWorkflow(this.form, this.sections, this.actions));
  }

  protected get successMessage(): string {
    return `${this.actions.title()} saved.`;
  }

  protected canSave(): boolean {
    return true;
  }

  protected abstract saveRecord(): unknown;

  save() {
    if (!this.canSave()) return;
    return this.wizard.submit(() => this.saveRecord(), this.successMessage);
  }

  protected execute<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
  }
}
