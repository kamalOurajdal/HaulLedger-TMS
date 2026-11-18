import { inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { Page } from '../../data-access/http/api-client';
import { FormOption, FormSection } from '../../shared/forms/form-fields';
import { FieldType } from '../../shared/types/form-field';
import { recordLabel } from '../../shared/utils/record-label';
import { DriversService } from '../drivers/drivers.service';
import { TrailersService } from '../trailers/trailers.service';
import { TrucksService } from '../trucks/trucks.service';
import { Trip } from './trips.models';

type AssetChoice = { id: string; status: string; currentTrip?: Trip | null };
export function tripFormSections(): FormSection[] {
  const trucks = inject(TrucksService);
  const drivers = inject(DriversService);
  const trailers = inject(TrailersService);
  const option = (record: AssetChoice): FormOption => {
    const busy = record.currentTrip;
    const status = record.status.replaceAll('_', ' ').toLowerCase();
    return {
      value: record.id,
      label: `${recordLabel(record)} — ${busy ? 'On trip ' + busy.tripNumber : status}`,
      detail: busy
        ? `${status}. Check the current trip's completion before scheduling or starting this trip.`
        : undefined,
      disabled: ['OUT_OF_SERVICE', 'MAINTENANCE', 'INACTIVE', 'ON_LEAVE'].includes(record.status),
    };
  };
  const choices = (request: Observable<Page<AssetChoice>>) =>
    request.pipe(
      map((page) => ({
        options: page.data.map(option),
        hasMore: page.meta.page < page.meta.totalPages,
      })),
    );
  return [
    {
      label: 'Trip details',
      fields: [
        {
          key: 'truckId',
          label: 'Truck',
          type: FieldType.Select,
          required: true,
          loadOption: (id) => trucks.get(id).pipe(map(option)),
          loadOptions: (search, page, pageSize) => choices(trucks.list({ search, page, pageSize })),
        },
        {
          key: 'driverId',
          label: 'Driver',
          type: FieldType.Select,
          required: true,
          loadOption: (id) => drivers.get(id).pipe(map(option)),
          loadOptions: (search, page, pageSize) =>
            choices(drivers.list({ search, page, pageSize })),
        },
        {
          key: 'trailerId',
          label: 'Trailer',
          type: FieldType.Select,
          loadOption: (id) => trailers.get(id).pipe(map(option)),
          loadOptions: (search, page, pageSize) =>
            choices(trailers.list({ search, page, pageSize })),
        },
        { key: 'status', label: 'Status', type: FieldType.Select, required: true },
        { key: 'notes', label: 'Notes', type: FieldType.Textarea },
      ],
    },
    { label: 'Execution', fields: [] },
    { label: 'Loads', fields: [], extraControls: ['loadIds', 'confirmDelivered'] },
  ];
}
