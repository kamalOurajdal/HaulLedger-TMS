import type { Company } from '../settings/settings.models';

export const UserRole = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  DISPATCHER: 'DISPATCHER',
  ACCOUNTANT: 'ACCOUNTANT',
  DRIVER: 'DRIVER',
  VIEWER: 'VIEWER',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Public user returned by the authentication API. */
export interface User {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  active: boolean;
}
export interface AuthProfile {
  user: User;
  company: Company;
}
