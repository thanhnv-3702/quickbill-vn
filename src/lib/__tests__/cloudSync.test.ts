import { describe, expect, it } from 'vitest';
import type { InvoiceRecord, SavedProduct } from '../../types/invoice';
import {
  getInvoiceMonthKey,
  groupInvoicesByMonth,
  mergeCatalogById,
  mergeInvoicesById,
  stripUndefinedDeep,
} from '../cloudSync';

function makeInvoice(overrides: Partial<InvoiceRecord>): InvoiceRecord {
  return {
    id: 'inv_1',
    code: 'HD-270101-01',
    docType: 'invoice',
    template: 'classic',
    issueDate: '2027-01-10',
    dueDate: '2027-01-13',
    status: 'unpaid',
    customer: { name: 'Khách A', phone: '0900000001', address: '' },
    items: [{ id: 'i1', name: 'Dịch vụ 1', unit: 'Lần', quantity: 1, unitPrice: 100000 }],
    discountType: 'fixed',
    discountValue: 0,
    taxPercent: 0,
    shippingFee: 0,
    paidAmount: 0,
    note: '',
    qrMemo: '',
    showVietQr: true,
    createdAt: '2027-01-10T08:00:00.000Z',
    updatedAt: '2027-01-10T08:00:00.000Z',
    ...overrides,
  };
}

describe('cloudSync utilities', () => {
  it('CS-01: extracts valid YYYY-MM month key and groups invoices accurately', () => {
    const invJan1 = makeInvoice({ id: 'a', issueDate: '2027-01-05' });
    const invJan2 = makeInvoice({ id: 'b', issueDate: '2027-01-22' });
    const invDec = makeInvoice({ id: 'c', issueDate: '2026-12-31' });
    const invBadDate = makeInvoice({
      id: 'd',
      issueDate: '',
      createdAt: '2026-11-15T10:00:00.000Z',
    });

    expect(getInvoiceMonthKey(invJan1)).toBe('2027-01');
    expect(getInvoiceMonthKey(invBadDate)).toBe('2026-11');

    const grouped = groupInvoicesByMonth([invJan1, invJan2, invDec, invBadDate]);
    expect(Object.keys(grouped).sort()).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(grouped['2027-01'].map((i) => i.id)).toEqual(['a', 'b']);
    expect(grouped['2026-12'].map((i) => i.id)).toEqual(['c']);
    expect(grouped['2026-11'].map((i) => i.id)).toEqual(['d']);
  });

  it('CS-02: merges local and remote invoices by id preferring newer updatedAt with zero data loss', () => {
    const local = [
      makeInvoice({ id: '1', note: 'Local newer', updatedAt: '2027-01-02T10:00:00.000Z' }),
      makeInvoice({ id: '2', note: 'Local older', updatedAt: '2027-01-01T08:00:00.000Z' }),
      makeInvoice({ id: '3', note: 'Local only', updatedAt: '2027-01-03T08:00:00.000Z' }),
    ];
    const remote = [
      makeInvoice({ id: '1', note: 'Remote older', updatedAt: '2027-01-01T10:00:00.000Z' }),
      makeInvoice({ id: '2', note: 'Remote newer', updatedAt: '2027-01-02T12:00:00.000Z' }),
      makeInvoice({ id: '4', note: 'Remote only', updatedAt: '2027-01-04T08:00:00.000Z' }),
    ];

    const merged = mergeInvoicesById(local, remote);
    expect(merged).toHaveLength(4);
    const byId = Object.fromEntries(merged.map((i) => [i.id, i.note]));
    expect(byId['1']).toBe('Local newer');
    expect(byId['2']).toBe('Remote newer');
    expect(byId['3']).toBe('Local only');
    expect(byId['4']).toBe('Remote only');
    // Sorted newest first
    expect(merged[0].id).toBe('4');
  });

  it('CS-03: deduplicates catalog items by id preferring local updates', () => {
    const local: SavedProduct[] = [
      { id: 'p1', name: 'Local edited', unit: 'Lần', unitPrice: 250000 },
      { id: 'p2', name: 'Local only', unit: 'Cái', unitPrice: 100000 },
    ];
    const remote: SavedProduct[] = [
      { id: 'p1', name: 'Remote old', unit: 'Lần', unitPrice: 200000 },
      { id: 'p3', name: 'Remote only', unit: 'Bộ', unitPrice: 500000 },
    ];

    const merged = mergeCatalogById(local, remote);
    expect(merged).toHaveLength(3);
    expect(merged.find((p) => p.id === 'p1')?.unitPrice).toBe(250000);
    expect(merged.find((p) => p.id === 'p2')?.name).toBe('Local only');
    expect(merged.find((p) => p.id === 'p3')?.name).toBe('Remote only');
  });

  it('strips undefined nested fields cleanly for Firestore serialization', () => {
    const dirty = {
      a: 1,
      b: undefined,
      nested: { ok: 'yes', drop: undefined },
      arr: [{ x: 1, y: undefined }],
    };
    expect(stripUndefinedDeep(dirty)).toEqual({
      a: 1,
      nested: { ok: 'yes' },
      arr: [{ x: 1 }],
    });
  });
});
