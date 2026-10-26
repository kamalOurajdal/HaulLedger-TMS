import type { FormField } from './form-fields';
export const field = (
  key: string,
  label: string,
  type: FormField['type'] = 'text',
  required = false,
): FormField => ({ key, label, type, required });
export const select = (
  key: string,
  label: string,
  values: { id: string; name: string }[],
  required = false,
): FormField => ({
  ...field(key, label, 'select', required),
  options: values.map((value) => ({ value: value.id, label: value.name })),
});
