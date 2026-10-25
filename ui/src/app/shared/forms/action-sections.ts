import { WorkspaceService } from '../../core/services/workspace.service';
import { FormField, FormSection, options } from './form-fields';
import {
  ASSET_STATUSES,
  CUSTOMER_TYPES,
  DOCUMENT_TYPES,
  ENTITY_STATUSES,
  EQUIPMENT_TYPES,
  PAYMENT_METHODS,
  VENDOR_TYPES,
} from '../../core/config/domain-options';
export function actionSections(type: string, data: WorkspaceService): FormSection[] {
  const field = (
    key: string,
    label: string,
    type: FormField['type'] = 'text',
    required = false,
  ): FormField => ({ key, label, type, required });
  const select = (
    key: string,
    label: string,
    values: { id: string; name: string }[],
    required = false,
  ): FormField => ({
    ...field(key, label, 'select', required),
    options: values.map((v) => ({ value: v.id, label: v.name })),
  });
  const truck = select('truckId', 'Truck', data.trucks()),
    trip = select(
      'tripId',
      'Trip',
      data.trips().map((t) => ({ id: t.id, name: t.tripNumber })),
    ),
    driver = select(
      'driverId',
      'Driver',
      data.drivers().map((d) => ({ id: d.id, name: d.fullName })),
      true,
    );
  switch (type) {
    case 'Edit Truck':
    case 'Add Truck':
      return [
        {
          label: 'Vehicle',
          fields: [
            field('name', 'Unit Number', 'text', true),
            field('vin', 'VIN'),
            { ...field('year', 'Year', 'number'), min: 1900, max: 2200 },
            field('make', 'Make'),
            field('model', 'Model'),
            field('plateNumber', 'License Plate'),
            field('state', 'Plate State'),
            {
              ...field('status', 'Status', 'select', true),
              options: options([...ASSET_STATUSES]),
            },
            { ...field('odometer', 'Current Odometer', 'number'), min: 0 },
          ],
        },
        {
          label: 'Compliance',
          fields: [
            field('registrationExpiration', 'Registration Expiration', 'date'),
            field('inspectionExpiration', 'Inspection Expiration', 'date'),
            field('insuranceExpiration', 'Insurance Expiration', 'date'),
          ],
        },
      ];
    case 'Edit Trailer':
    case 'Add Trailer':
      return [
        {
          label: 'Trailer',
          fields: [
            field('unitNumber', 'Unit #', 'text', true),
            {
              ...field('type', 'Type', 'select', true),
              options: options([...EQUIPMENT_TYPES]),
            },
            field('vin', 'VIN'),
            field('year', 'Year', 'number'),
            field('make', 'Make'),
            field('model', 'Model'),
            field('plateNumber', 'Plate'),
            {
              ...field('status', 'Status', 'select'),
              options: options([...ASSET_STATUSES]),
            },
          ],
        },
        {
          label: 'Compliance',
          fields: [
            field('registrationExpiration', 'Registration expiration', 'date'),
            field('inspectionExpiration', 'Inspection expiration', 'date'),
          ],
        },
      ];
    case 'Add Customer':
      return [
        {
          label: 'General',
          fields: [
            field('name', 'Customer name', 'text', true),
            {
              ...field('type', 'Type', 'select', true),
              options: options([...CUSTOMER_TYPES]),
            },
            field('mcNumber', 'MC number'),
            field('dotNumber', 'DOT number'),
          ],
        },
        {
          label: 'Contact & Billing',
          fields: [
            field('contactName', 'Contact name'),
            field('phone', 'Phone'),
            field('email', 'Billing email', 'email'),
            field('billingAddress', 'Billing address'),
          ],
        },
        {
          label: 'Terms',
          fields: [
            field('paymentTermsDays', 'Payment terms (days)', 'number', true),
            field('creditLimit', 'Credit limit ($)', 'number'),
            { ...field('status', 'Status', 'select'), options: options([...ENTITY_STATUSES]) },
            field('notes', 'Notes', 'textarea'),
          ],
        },
      ];
    case 'Add Vendor':
      return [
        {
          label: 'Vendor',
          fields: [
            field('name', 'Vendor name', 'text', true),
            {
              ...field('type', 'Classification', 'select', true),
              options: options([...VENDOR_TYPES]),
            },
            field('phone', 'Phone'),
            field('email', 'Email', 'email'),
            field('address', 'Address'),
            field('notes', 'Notes', 'textarea'),
          ],
        },
      ];
    case 'Record Payment':
      return [
        {
          label: 'Payment',
          fields: [
            select(
              'invoiceId',
              'Invoice',
              data
                .invoices()
                .filter(
                  (i) => i.status !== 'DRAFT' && i.status !== 'VOID' && data.balance(i.id) > 0,
                )
                .map((i) => ({
                  id: i.id,
                  name: `${i.invoiceNumber} · $${data.balance(i.id).toFixed(2)} remaining`,
                })),
              true,
            ),
            field('amount', 'Amount ($)', 'number', true),
            {
              ...field('method', 'Method', 'select', true),
              options: options([...PAYMENT_METHODS]),
            },
            field('fee', 'Factoring fee ($)', 'number'),
            field('reference', 'Reference #'),
          ],
        },
      ];
    case 'Add Per Diem':
      return [{ label: 'Manual allowance', fields: [driver, { ...trip, required: false }, field('date', 'Date', 'date', true), { ...field('rate', 'Base rate ($)', 'number', true), min: 0.01 }, { ...field('percentage', 'Percentage', 'number', true), min: 0.01, max: 100 }, field('notes', 'Notes / reason', 'textarea')] }];
    case 'Assign Existing Load':
      return [
        {
          label: 'Load',
          fields: [
            select(
              'loadId',
              'Available load',
              data
                .loads()
                .filter((l) => !data.activeTripLoad(l.id) && l.status === 'AVAILABLE')
                .map((l) => ({ id: l.id, name: l.loadNumber })),
              true,
            ),
          ],
        },
      ];
    case 'Upload Document':
      return [
        {
          label: 'Document',
          fields: [
            {
              ...field('type', 'Document type', 'select', true),
              options: options([...DOCUMENT_TYPES]),
            },
            trip,
            select(
              'loadId',
              'Load',
              data.loads().map((l) => ({ id: l.id, name: l.loadNumber })),
            ),
            truck,
          ],
        },
      ];
    default:
      return [];
  }
}
