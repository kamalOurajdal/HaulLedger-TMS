// Reuse the database enums so API validation and persisted values stay aligned.
export { LoadStatus, LoadStopType } from '../../generated/prisma/enums.js';

export enum Loadscope {
  AVAILABLE = 'available',
  HISTORICAL_ASSIGNABLE = 'historical-assignable',
  INVOICE_ELIGIBLE = 'invoice-eligible',
}
