import { AppRessource } from '../config/domain-options';

export const DISPATCH_ROLES = ['OWNER', 'ADMIN', 'DISPATCHER'];
export const ACCOUNTING_ROLES = ['OWNER', 'ADMIN', 'ACCOUNTANT'];
export const DOCUMENT_ROLES = ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'];

export function managementRoles(resource: AppRessource): string[] {
  if (
    [
      AppRessource.LOADS,
      AppRessource.TRIPS,
      AppRessource.TRUCKS,
      AppRessource.TRAILERS,
      AppRessource.DRIVERS,
      AppRessource.CUSTOMERS,
    ].includes(resource)
  )
    return DISPATCH_ROLES;
  if ([AppRessource.DOCUMENTS, AppRessource.INBOX].includes(resource)) return DOCUMENT_ROLES;
  return ACCOUNTING_ROLES;
}
