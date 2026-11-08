import { FieldType } from '../types/form-field';
import type { FormField } from './form-fields';

export const field = (
  key: string,
  label: string,
  type: FieldType = FieldType.Text,
  required = false,
): FormField => ({ key, label, type, required });

export const select = (
  key: string,
  label: string,
  options: { value: string; label: string }[],
  required = false,
): FormField => ({
  ...field(key, label, FieldType.Select, required),
  options,
});
