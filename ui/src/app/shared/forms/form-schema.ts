import type { Page } from '../../data-access/http/api-client';
import { FieldType } from '../types/form-field';
import { recordLabel } from '../utils/record-label';
import type { FormField, FormOption, FormOptionPage } from './form-fields';

export const recordOption = (record: { id: string }): FormOption => ({
  value: record.id,
  label: recordLabel(record),
});

export const recordOptionsPage = <T extends { id: string }>(page: Page<T>): FormOptionPage => ({
  options: page.data.map(recordOption),
  hasMore: page.meta.page < page.meta.totalPages,
});

export const optionRecords = <T extends { id: string }>(previous: T[], page: Page<T>): T[] =>
  page.meta.page === 1
    ? page.data
    : [...new Map([...previous, ...page.data].map((record) => [record.id, record])).values()];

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
