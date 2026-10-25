import { Component } from '@angular/core';
import { SHARED } from '../../shared/components/ui';
import { PerDiemPanel } from '../per-diems/per-diem-panel';
@Component({ selector: 'app-per-diems', imports: [...SHARED, PerDiemPanel], templateUrl: './per-diems.html' })
export class PerDiems {}
