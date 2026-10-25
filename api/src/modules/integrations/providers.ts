/** Providers receive tenant context from application services, never from untrusted webhook payloads. */
export interface IntegrationContext {
  companyId: string;
  requestId: string;
}
export interface RouteResult {
  legs: { fromStopId: string; toStopId: string; miles: string }[];
  providerReference?: string;
}
export abstract class RoutingProvider {
  abstract calculateRoute(
    context: IntegrationContext,
    stops: { id: string; location: string }[],
  ): Promise<RouteResult>;
}
export abstract class TelematicsProvider {
  abstract getMileage(
    context: IntegrationContext,
    truckId: string,
    from: Date,
    to: Date,
  ): Promise<{ jurisdiction: string; miles: string; observedAt: Date }[]>;
}
export abstract class FuelCardProvider {
  abstract getTransactions(
    context: IntegrationContext,
    cursor?: string,
  ): Promise<{
    transactions: {
      externalId: string;
      truckId: string;
      date: Date;
      gallons: string;
      amount: string;
    }[];
    nextCursor?: string;
  }>;
}
export abstract class ObjectStorageProvider {
  abstract createUpload(
    context: IntegrationContext,
    file: { fileName: string; mimeType: string; size: number },
  ): Promise<{ storageKey: string; url: string; expiresAt: Date }>;
  abstract createDownload(
    context: IntegrationContext,
    storageKey: string,
  ): Promise<{ url: string; expiresAt: Date }>;
}
export abstract class DocumentExtractionProvider {
  abstract extract(
    context: IntegrationContext,
    documentId: string,
  ): Promise<{ field: string; value: string; confidence: string }[]>;
}
export abstract class NotificationProvider {
  abstract send(
    context: IntegrationContext,
    notification: {
      recipientUserId: string;
      template: string;
      variables: Record<string, string>;
    },
  ): Promise<void>;
}
export abstract class AccountingProvider {
  abstract exportInvoice(
    context: IntegrationContext,
    invoiceId: string,
  ): Promise<{ externalId: string }>;
}
