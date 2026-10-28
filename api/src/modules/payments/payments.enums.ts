// Reuse the database enums so API validation and persisted values stay aligned.
export { PaymentMethod } from '../../generated/prisma/enums.js';

export enum PaymentStatus {
  COMPLETED = 'COMPLETED',
  REVERSED = 'REVERSED',
}
