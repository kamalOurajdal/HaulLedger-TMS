import { Observable, takeUntil, skip, map } from "rxjs";
import { Page } from "../../data-access/http/api-client";
import { FormSection } from "../../shared/forms/form-fields";
import { recordOptionsPage, recordOption } from "../../shared/forms/form-schema";
import { FieldType } from "../../shared/types/form-field";
import { DriversService } from "../drivers/drivers.service";
import { TrailersService } from "../trailers/trailers.service";
import { TrucksService } from "../trucks/trucks.service";
import { inject } from "@angular/core";

export function tripFormSections(): FormSection[] {
    const trucksService = inject(TrucksService);
    const driversService = inject(DriversService);
    const trailersService = inject(TrailersService);
    const choices = <T extends { id: string }>(
      request: Observable<Page<T>>,
    ) =>
      request.pipe(
        map(recordOptionsPage),
      );
  
    return [
      {
        label: 'Details',
        fields: [
          {
            key: 'truckId',
            label: 'Truck',
            type: FieldType.Select,
            required: true,
            loadOption: (id) =>
              trucksService.get(id).pipe(map(recordOption)),
            loadOptions: (search, page, pageSize) =>
              choices(
                trucksService.list({ search, page, pageSize }),
              ),
          },
          {
            key: 'driverId',
            label: 'Driver',
            type: FieldType.Select,
            required: true,
            loadOption: (id) =>
              driversService.get(id).pipe(map(recordOption)),
            loadOptions: (search, page, pageSize) =>
              choices(
                driversService.list({ search, page, pageSize }),
              ),
          },
          {
            key: 'trailerId',
            label: 'Trailer',
            type: FieldType.Select,
            loadOption: (id) =>
              trailersService.get(id).pipe(map(recordOption)),
            loadOptions: (search, page, pageSize) =>
              choices(
                trailersService.list({ search, page, pageSize }),
              ),
          },
          {
            key: 'startDate',
            label: 'Planned start date',
            type: FieldType.Datetime,
          },
          {
            key: 'notes',
            label: 'Notes',
            type: FieldType.Textarea,
          },
        ],
      },
    ];
  }