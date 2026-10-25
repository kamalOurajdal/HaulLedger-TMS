import { PerDiemStore } from '../../features/per-diems/per-diem.store';
import { Injectable, inject } from '@angular/core';
import { WorkspaceService } from './workspace.service';
import { Customer, TrailerStatus } from '../../domain/models/models';
export type ActionValues = Record<string, string | number | boolean | Date | null>;
@Injectable({ providedIn: 'root' })
export class ActionCommandService {
  private data = inject(WorkspaceService);
  private perDiems = inject(PerDiemStore);
  async execute(type: string, values: ActionValues, context: string, file: string) {
    const s = (key: string) => String(values[key] ?? ''),
      n = (key: string) => Number(values[key] || 0);
    const optionalNumber = (key: string) =>
      values[key] === '' || values[key] == null ? undefined : n(key);
    const date = (key: string) => {
      const value = values[key];
      if (!(value instanceof Date)) return s(key);
      // Date pickers represent a local calendar day, not a telemetry timestamp.
      return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-');
    };
    switch (type) {
      case 'Add Truck':
      case 'Edit Truck': {
        const truck = {
          name: s('name'),
          model: s('model'),
          make: s('make'),
          year: optionalNumber('year'),
          vin: s('vin'),
          plateNumber: s('plateNumber'),
          state: s('state'),
          odometer: optionalNumber('odometer'),
          status: s('status') || 'AVAILABLE',
          registrationExpiration: date('registrationExpiration'),
          inspectionExpiration: date('inspectionExpiration'),
          insuranceExpiration: date('insuranceExpiration'),
        };
        if (type === 'Edit Truck') {
          if (!context) throw Error('Choose a truck to edit.');
          await this.data.saveTruck(context, truck);
          break;
        }
        await this.data.addTruck({
          id: this.data.id('truck'),
          companyId: this.data.company().id,
          ...truck,
        });
        break;
      }
      case 'Add Trailer':
      case 'Edit Trailer': {
        const trailer = {
          unitNumber: s('unitNumber'),
          type: s('type'),
          vin: s('vin'),
          year: optionalNumber('year'),
          make: s('make'),
          model: s('model'),
          plateNumber: s('plateNumber'),
          status: (s('status') || 'AVAILABLE') as TrailerStatus,
          registrationExpiration: date('registrationExpiration'),
          inspectionExpiration: date('inspectionExpiration'),
        };
        if (type === 'Edit Trailer') {
          if (!context) throw Error('Choose a trailer to edit.');
          await this.data.saveTrailer(context, trailer);
          break;
        }
        await this.data.addTrailer({
          id: this.data.id('trailer'),
          companyId: this.data.company().id,
          ...trailer,
        });
        break;
      }
      case 'Add Customer':
        await this.data.addCustomer({
          id: this.data.id('customer'),
          companyId: this.data.company().id,
          name: s('name'),
          type: s('type') as Customer['type'],
          mcNumber: s('mcNumber'),
          dotNumber: s('dotNumber'),
          contactName: s('contactName'),
          phone: s('phone'),
          email: s('email'),
          billingAddress: s('billingAddress'),
          paymentTermsDays: n('paymentTermsDays'),
          creditLimit: n('creditLimit'),
          status: (s('status') || 'Active') as Customer['status'],
          notes: s('notes'),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        break;
      case 'Add Vendor':
        await this.data.addVendor({
          id: this.data.id('vendor'),
          companyId: this.data.company().id,
          name: s('name'),
          type: s('type'),
          phone: s('phone'),
          email: s('email'),
          address: s('address'),
          notes: s('notes'),
          status: 'Active',
        });
        break;
      case 'Record Payment':
        if (
          !(await this.data.recordPayment(
            s('invoiceId'),
            n('amount'),
            s('method'),
            n('fee'),
            s('reference'),
          ))
        )
          throw Error(
            'Enter a positive payment up to the remaining balance. Fees cannot exceed the payment.',
          );
        break;
      case 'Add Per Diem':
        await this.perDiems.create({ driverId: s('driverId'), tripId: s('tripId') || undefined, date: date('date'), baseRate: s('rate'), percentage: s('percentage'), notes: s('notes') });
        break;
      case 'Assign Existing Load':
        await this.data.dispatchLoadToTrip(s('loadId'), context);
        break;
      case 'Upload Document':
        if (!file) throw Error('Choose a document.');
        await this.data.addDocument({
          id: this.data.id('document'),
          companyId: this.data.company().id,
          name: file,
          type: s('type'),
          date: new Date().toISOString().slice(0, 10),
          load: s('loadId'),
          loadId: s('loadId') || undefined,
          tripId: s('tripId') || undefined,
          truckId: s('truckId') || undefined,
          truck: s('truckId'),
          amount: 0,
          status: 'Needs Review',
          vendor: 'Local upload',
        });
        break;
      default:
        throw Error('This workflow is not available.');
    }
  }
}
