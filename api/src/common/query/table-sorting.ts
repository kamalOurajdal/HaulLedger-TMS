import { BadRequestException } from '@nestjs/common';

export type Direction = 'asc' | 'desc';
/** Paths are trusted scalar columns or to-one relation columns, never callbacks. */
export type SortDefinition = { paths: readonly string[] };
export const field = (...paths: string[]): SortDefinition => ({ paths });

/** Opt in only on models that have all three columns. */
export const recordSorts = {
  createdAt: field('createdAt'),
  updatedAt: field('updatedAt'),
  id: field('id'),
};

export function tableSort(
  fields: Record<string, SortDefinition>,
  sortBy = 'createdAt',
  sortOrder: Direction = 'desc',
) {
  const definition = Object.hasOwn(fields, sortBy) ? fields[sortBy] : undefined;
  if (!definition || !['asc', 'desc'].includes(sortOrder))
    throw new BadRequestException('Unsupported sort column or direction.');
  return {
    orderBy: [
      ...definition.paths.map((path) =>
        path
          .split('.')
          .reduceRight<any>((value, key) => ({ [key]: value }), sortOrder),
      ),
      ...(definition.paths.includes('id') ? [] : [{ id: 'asc' }]),
    ],
  };
}
