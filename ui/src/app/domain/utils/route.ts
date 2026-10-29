import { LocationValue } from '../models/domain';
export const locationLabel = (location?: LocationValue | string | null): string =>
  typeof location === 'string'
    ? location
    : location
      ? [location.city, location.state].filter(Boolean).join(', ')
      : '';
export function parseLocation(value: string): LocationValue {
  const [city = '', state = ''] = value.split(',').map((part) => part.trim());
  return { city, state: state.toUpperCase() };
}
