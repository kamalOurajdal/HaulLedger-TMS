import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { IFTAJurisdictionSummary } from '../../domain/models/models';
import { money } from '../../domain/utils/money';
@Injectable({ providedIn: 'root' })
export class IftaService {
  private data = inject(WorkspaceState);
  summaries(): IFTAJurisdictionSummary[] {
    return this.data.iftaQuarters().flatMap((q) => {
      const mileage = this.data.jurisdictionMiles().filter((m) => m.quarterId === q.id);
      const fuel = this.data
        .fuels()
        .filter(
          (f) =>
            f.fuelType !== 'DEF' &&
            Number(f.date.slice(0, 4)) === q.year &&
            Math.ceil(Number(f.date.slice(5, 7)) / 3) === q.quarter,
        );
      const states = [
        ...new Set([...mileage.map((m) => m.jurisdiction), ...fuel.map((f) => f.state)]),
      ].filter(Boolean);
      return states.map((jurisdiction) => {
        const miles = mileage
          .filter((m) => m.jurisdiction === jurisdiction)
          .reduce((n, m) => n + m.miles, 0);
        return {
          quarterId: q.id,
          jurisdiction,
          totalMiles: miles,
          taxableMiles: miles,
          fuelGallonsPurchased: money(
            fuel.filter((f) => f.state === jurisdiction).reduce((n, f) => n + f.gallons, 0),
          ),
          taxPaid: 0,
          estimatedTaxDue: 0,
          credit: 0,
        };
      });
    });
  }
}
