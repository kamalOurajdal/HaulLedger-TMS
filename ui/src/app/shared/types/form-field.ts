export interface Field {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  value?: string | number | boolean;
}
