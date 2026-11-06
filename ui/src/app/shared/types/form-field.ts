export enum FieldType {
  Text = 'text',
  Number = 'number',
  Email = 'email',
  Date = 'date',
  Datetime = 'datetime',
  Textarea = 'textarea',
  Select = 'select',
  Toggle = 'toggle',
}

export interface Field {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: string[];
  value?: string | number | boolean;
}
