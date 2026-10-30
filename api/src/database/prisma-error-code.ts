// Prisma's public error identifiers are distinct from application error codes.
export enum PrismaErrorCode {
  UNIQUE_CONSTRAINT = 'P2002',
  FOREIGN_KEY_CONSTRAINT = 'P2003',
  RECORD_NOT_FOUND = 'P2025',
  TRANSACTION_CONFLICT = 'P2034',
}
