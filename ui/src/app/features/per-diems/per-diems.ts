import { Component } from '@angular/core';
import { SHARED } from '../../shared/components/ui';
import { PerDiemPanel } from './per-diem-panel/per-diem-panel';
@Component({
  selector: 'app-per-diems',
  imports: [...SHARED, PerDiemPanel],
  templateUrl: './per-diems.html',
})
export class PerDiems {}
