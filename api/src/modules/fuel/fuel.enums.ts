// Reuse the database enums so API validation and persisted values stay aligned.
export { FuelType } from '../../generated/prisma/enums.js';

export enum FuelStatus {
  RECORDED = 'RECORDED',
  VOID = 'VOID',
}
