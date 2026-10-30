import { inject, Injectable, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { firstValueFrom, isObservable, Subject } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class ActionsService {
  readonly saved = new Subject<void>();
  preparing = signal(false);
  private messages = inject(MessageService);
  private confirmations = inject(ConfirmationService);
  visible = signal(false);
  title = signal('');
  context = '';
  /** Legacy inbox suggested fields are review hints, never silently committed. */
  values: Record<string, string | number | boolean> = {};
  afterSave: (() => unknown | Promise<unknown>) | null = null;
  dirtyCheck: (() => boolean) | null = null;
  notify(detail: string, summary = 'Saved', severity = 'success') {
    this.messages.add({ severity, summary, detail, life: 4000 });
  }
  mutating = signal(false);
  async run(action: () => unknown | Promise<unknown>) {
    if (this.mutating()) return;
    this.mutating.set(true);
    try {
      const result = action();
      if (isObservable(result)) await firstValueFrom(result);
      else await result;
    } catch (error) {
      this.notify((error as Error).message, 'Could not save', 'error');
    } finally {
      this.mutating.set(false);
    }
  }
  confirm(message: string, accept: () => unknown | Promise<unknown>) {
    this.confirmations.confirm({
      header: 'Confirm action',
      message,
      icon: 'pi pi-exclamation-circle',
      acceptLabel: 'Confirm',
      acceptButtonProps: 'danger',
      rejectButtonProps: {
        label: 'Cancel',
        severity: 'secondary',
        outlined: true,
      },
      rejectLabel: 'Cancel',
      accept: () => this.run(accept),
    });
  }
  async open(
    type: string,
    context = '',
    initialValues: Record<string, string | number | boolean> = {},
  ) {
    if (this.preparing()) return;
    if (type === 'Upload Document') {
      this.notify(
        'File storage is not configured. Existing document metadata is available in Documents.',
        'Uploads unavailable',
        'info',
      );
      return;
    }
    this.afterSave = null;
    this.dirtyCheck = null;
    this.values = initialValues;
    this.title.set(type === 'Assign to Trip' ? 'Dispatch Load' : type);
    this.context = context;
    this.visible.set(true);
  }
  close() {
    if (this.dirtyCheck?.())
      this.confirm('Discard unsaved changes?', () => {
        this.visible.set(false);
        this.dirtyCheck = null;
      });
    else this.visible.set(false);
  }
  async finish(message: string) {
    this.dirtyCheck = null;
    const afterSave = this.afterSave;
    this.afterSave = null;
    this.visible.set(false);
    this.notify(message);
    this.saved.next();
    try {
      await afterSave?.();
    } catch (error) {
      this.notify(
        'The record was saved, but the follow-up failed: ' + (error as Error).message,
        'Follow-up incomplete',
        'warn',
      );
    }
  }
  export(name: string) {
    this.notify(name + ' export is not available yet.', 'Export unavailable', 'info');
  }
}
