import { effectiveInvoiceStatus } from './invoice-status.js';
describe('invoice aging', () => {
  it('keeps the due date current until the next UTC day', () => {
    const now = new Date('2026-10-23T15:30:00Z');
    expect(effectiveInvoiceStatus('SENT', new Date('2026-10-23'), now)).toBe(
      'DUE_SOON',
    );
    expect(effectiveInvoiceStatus('SENT', new Date('2026-10-22'), now)).toBe(
      'OVERDUE',
    );
    expect(
      effectiveInvoiceStatus('PARTIALLY_PAID', new Date('2026-10-22'), now),
    ).toBe('PARTIALLY_PAID');
  });
});
