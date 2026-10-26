import { customersFormSections } from '../../features/customers/customers.form-fields';
import { documentsFormSections } from '../../features/documents/documents.form-fields';
import { loadsFormSections } from '../../features/loads/loads.form-fields';
import { paymentsFormSections } from '../../features/payments/payments.form-fields';
import { perDiemsFormSections } from '../../features/per-diems/per-diems.form-fields';
import { trailersFormSections } from '../../features/trailers/trailers.form-fields';
import { trucksFormSections } from '../../features/trucks/trucks.form-fields';
import { vendorsFormSections } from '../../features/vendors/vendors.form-fields';
import { RecordRelations } from '../utils/record-relations';
import { FormSection } from './form-fields';
const sections: Record<string, (data: RecordRelations) => FormSection[]> = {
  'Add Truck': trucksFormSections,
  'Edit Truck': trucksFormSections,
  'Add Trailer': trailersFormSections,
  'Edit Trailer': trailersFormSections,
  'Add Customer': customersFormSections,
  'Edit Customer': customersFormSections,
  'Add Vendor': vendorsFormSections,
  'Edit Vendor': vendorsFormSections,
  'Record Payment': paymentsFormSections,
  'Add Per Diem': perDiemsFormSections,
  'Assign Existing Load': loadsFormSections,
  'Upload Document': documentsFormSections,
};
export function actionSections(type: string, data: RecordRelations) {
  return sections[type]?.(data) ?? [];
}
