import { Injectable, inject } from '@angular/core';
import { ActionsService } from '../../core/services/actions.service';

@Injectable({ providedIn: 'root' })
export class DocumentActionsService {
  private readonly actions = inject(ActionsService);

  upload() {
    if (this.actions.preparing()) return;
    this.actions.notify(
      'File storage is not configured. Existing document metadata is available in Documents.',
      'Uploads unavailable',
      'info',
    );
  }
}
