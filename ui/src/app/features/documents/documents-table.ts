import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { combineLatest, of, switchMap } from 'rxjs';
import { AppRessource, DOCUMENT_TYPES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { requestState } from '../../shared/utils/request-state';
import { DocumentsActions } from './documents-actions';
import { documentsTableColumns } from './documents-table-columns';
import { DocumentRecord } from './documents.models';
import { DocumentsService } from './documents.service';

@Component({
  providers: [DocumentsActions],
  selector: 'app-documents-table',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
    DrawerModule,
  ],
  templateUrl: './documents-table.html',
})
export class DocumentsTable extends ResourceTableBase<DocumentRecord> {
  override readonly displayColumns = computed(
    () => documentsTableColumns[this.view()] ?? this.columns,
  );
  constructor() {
    super(AppRessource.DOCUMENTS, inject(DocumentsService));
  }

  readonly recordLabel = recordLabel;
  data = inject(DocumentsService);
  private readonly reviewState = toSignal(
    combineLatest([
      inject(ActivatedRoute).queryParamMap,
      toObservable(this.auth.company),
      toObservable(this.persistFilters),
    ]).pipe(
      switchMap(([params, company, main]) => {
        const id = params.get('documentId');
        return main && id && company ? requestState(this.data.get(id)) : of(undefined);
      }),
    ),
  );
  private readonly openRequestedDocument = effect(() => {
    const state = this.reviewState();
    this.table.query();
    this.reviewOpen = false;
    this.current = null;
    if (state?.value) this.open(state.value);
    if (state?.error) this.actionsService.notify(state.error, 'Could not open document', 'error');
  });
  mode = input('List');
  reviewOpen = false;
  current: DocumentRecord | null = null;
  editType: DocumentRecord['type'] = 'OTHER';
  types = [...DOCUMENT_TYPES];
  needsReview = computed(() => this.rows().filter((d) => d.status === 'UPLOADED').length);

  open(d: DocumentRecord) {
    this.rowActions.reviewError.set('');
    this.current = d;
    this.editType = d.type;
    this.reviewOpen = true;
  }
  async save() {
    const current = this.current;
    if (current && (await this.rowActions.reviewDocument(current, this.editType)))
      this.reviewOpen = false;
  }

  readonly commands = inject(ActionsService);

  readonly rowActions = inject(DocumentsActions);
  readonly saving = this.commands.mutating;
  readonly commandError = this.rowActions.reviewError;
  readonly documentsTableActions: TableAction<DocumentRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'Review',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.open(row),
    },
    ...this.rowActions.documentsTableActions,
  ];
}
