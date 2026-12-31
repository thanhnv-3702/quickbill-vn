import { describe, expect, it } from 'vitest';
import { calculateInvoiceTotals, vndToVietnameseWords } from '../money';
import type { InvoiceRecord } from '../../types/invoice';

type InvoiceCalcInput = Pick<
  InvoiceRecord,
  'items' | 'discountType' | 'discountValue' | 'taxPercent' | 'shippingFee' | 'paidAmount'
>;

function makeInput(overrides: Partial<InvoiceCalcInput> = {}): InvoiceCalcInput {
  return {
    items: [
      { id: '1', name: 'Sản phẩm A', unit: 'Cái', quantity: 2, unitPrice: 500000 },
      { id: '2', name: 'Sản phẩm B', unit: 'Hộp', quantity: 1, unitPrice: 250000 },
    ],
    discountType: 'fixed',
    discountValue: 0,
    taxPercent: 0,
    shippingFee: 0,
    paidAmount: 0,
    ...overrides,
  };
}

describe('calculateInvoiceTotals', () => {
  it('calculates subtotal and fixed discount correctly', () => {
    const totals = calculateInvoiceTotals(
      makeInput({
        discountType: 'fixed',
        discountValue: 150000,
      }),
    );

    expect(totals).toEqual({
      subtotal: 1250000,
      discountAmount: 150000,
      taxableAmount: 1100000,
      taxAmount: 0,
      shippingFee: 0,
      grandTotal: 1100000,
      paidAmount: 0,
      remainingDue: 1100000,
    });
  });

  it('calculates percent discount and clamps percent above 100%', () => {
    const normal = calculateInvoiceTotals(
      makeInput({
        discountType: 'percent',
        discountValue: 10,
      }),
    );
    expect(normal.subtotal).toBe(1250000);
    expect(normal.discountAmount).toBe(125000);
    expect(normal.taxableAmount).toBe(1125000);
    expect(normal.grandTotal).toBe(1125000);

    const over100 = calculateInvoiceTotals(
      makeInput({
        discountType: 'percent',
        discountValue: 150,
      }),
    );
    expect(over100.discountAmount).toBe(1250000);
    expect(over100.taxableAmount).toBe(0);
    expect(over100.grandTotal).toBe(0);
  });

  it('caps fixed discount at subtotal so taxableAmount is never negative', () => {
    const totals = calculateInvoiceTotals(
      makeInput({
        discountType: 'fixed',
        discountValue: 5000000,
      }),
    );

    expect(totals.subtotal).toBe(1250000);
    expect(totals.discountAmount).toBe(1250000);
    expect(totals.taxableAmount).toBe(0);
    expect(totals.grandTotal).toBe(0);
  });

  it('applies VAT on taxableAmount and adds shippingFee afterward', () => {
    const totals = calculateInvoiceTotals(
      makeInput({
        discountType: 'fixed',
        discountValue: 250000, // taxable = 1,000,000
        taxPercent: 8, // tax = 80,000
        shippingFee: 35000,
      }),
    );

    expect(totals.subtotal).toBe(1250000);
    expect(totals.discountAmount).toBe(250000);
    expect(totals.taxableAmount).toBe(1000000);
    expect(totals.taxAmount).toBe(80000);
    expect(totals.shippingFee).toBe(35000);
    expect(totals.grandTotal).toBe(1115000);
    expect(totals.remainingDue).toBe(1115000);
  });

  it('subtracts deposit/paidAmount and clamps remainingDue at 0', () => {
    const partial = calculateInvoiceTotals(
      makeInput({
        taxPercent: 10, // 125,000 -> grandTotal = 1,375,000
        shippingFee: 25000, // grandTotal = 1,400,000
        paidAmount: 500000,
      }),
    );

    expect(partial.grandTotal).toBe(1400000);
    expect(partial.paidAmount).toBe(500000);
    expect(partial.remainingDue).toBe(900000);

    const overpaid = calculateInvoiceTotals(
      makeInput({
        paidAmount: 9999999,
      }),
    );

    expect(overpaid.grandTotal).toBe(1250000);
    expect(overpaid.paidAmount).toBe(9999999);
    expect(overpaid.remainingDue).toBe(0);
  });

  it('safely handles negative and non-finite inputs', () => {
    const totals = calculateInvoiceTotals({
      items: [
        { id: '1', name: 'Bad qty', unit: 'Cái', quantity: -3, unitPrice: 100000 },
        { id: '2', name: 'NaN price', unit: 'Cái', quantity: 2, unitPrice: Number.NaN },
      ],
      discountType: 'fixed',
      discountValue: -5000,
      taxPercent: -10,
      shippingFee: Number.POSITIVE_INFINITY,
      paidAmount: -100,
    });

    expect(totals).toEqual({
      subtotal: 0,
      discountAmount: 0,
      taxableAmount: 0,
      taxAmount: 0,
      shippingFee: 0,
      grandTotal: 0,
      paidAmount: 0,
      remainingDue: 0,
    });
  });
});

describe('vndToVietnameseWords', () => {
  it('converts standard VND amounts into formal Vietnamese words', () => {
    expect(vndToVietnameseWords(0)).toBe('Không đồng');
    expect(vndToVietnameseWords(15000)).toBe('Mười lăm nghìn đồng');
    expect(vndToVietnameseWords(105000)).toBe('Một trăm linh năm nghìn đồng');
    expect(vndToVietnameseWords(1250000)).toBe('Một triệu hai trăm năm mươi nghìn đồng');
    expect(vndToVietnameseWords(21000000)).toBe('Hai mươi mốt triệu đồng');
    expect(vndToVietnameseWords(1000000000)).toBe('Một tỷ đồng');
  });

  it('handles linh, mốt, and lăm rules across lower groups', () => {
    expect(vndToVietnameseWords(1005000)).toBe('Một triệu không trăm linh năm nghìn đồng');
    expect(vndToVietnameseWords(21025)).toBe('Hai mươi mốt nghìn không trăm hai mươi lăm đồng');
    expect(vndToVietnameseWords(101)).toBe('Một trăm linh một đồng');
    expect(vndToVietnameseWords(21)).toBe('Hai mươi mốt đồng');
    expect(vndToVietnameseWords(25)).toBe('Hai mươi lăm đồng');
  });
});
