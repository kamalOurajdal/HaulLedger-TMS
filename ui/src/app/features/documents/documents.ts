import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { DocumentsService } from './documents.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { DocumentsTable } from './documents-table';
@Component({
  selector: 'app-documents',
  imports: [
    DocumentsTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectButtonModule,
    SelectModule,
    ...SHARED,

    DrawerModule,
  ],
  templateUrl: './documents.html',
})
export class Documents extends ResourceStatisticsBase<
  ObservableValue<ReturnType<DocumentsService['stats']>>
> {
  constructor() {
    super(AppRessource.DOCUMENTS, inject(DocumentsService), false);
  }
  mode = 'List';
}
