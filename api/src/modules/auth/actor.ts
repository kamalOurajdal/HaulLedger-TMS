import type { Role } from '../../generated/prisma/enums.js';
export interface Actor {
  id: string;
  companyId: string;
  role: Role;
}
