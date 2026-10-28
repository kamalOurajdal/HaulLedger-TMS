import type { Role } from './auth.enums.js';
export interface Actor {
  id: string;
  companyId: string;
  role: Role;
}
