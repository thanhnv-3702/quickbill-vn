import { describe, expect, it } from 'vitest';
import { exportInvoicesCsv } from '../storage';
import type { InvoiceRecord } from '../../types/invoice';

function createTestInvoice(overrides: Partial<InvoiceRecord> = {}): InvoiceRecord {
  return {
    id: 'inv_1',
    code: 'HD-260301-01',
    docType: 'invoice',
    template: 'classic',
    issueDate: '2026-03-01',
    dueDate: '2026-03-04',
    status: 'partial',
    customer: {
      name: 'Nguyễn Văn A',
      phone: '0909123456',
      address: '123 Lê Lợi, Q.1',
    },
    items: [
      { id: 'i1', name: 'Thiết kế logo', unit: 'Gói', quantity: 1, unitPrice: 1000000 },
      { id: 'i2', name: 'In ấn', unit: 'Bộ', quantity: 2, unitPrice: 150000 },
    ],
    discountType: 'fixed',
    discountValue: 100000, // subtotal 1,300,000 -> taxable 1,200,000
    taxPercent: 10, // tax 120,000
    shippingFee: 30000, // grandTotal 1,350,000
    paidAmount: 500000, // remainingDue 850,000
    note: '',
    qrMemo: 'TT HD-260301-01',
    showVietQr: true,
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('exportInvoicesCsv', () => {
  it('starts with UTF-8 BOM and outputs Vietnamese headers and calculated totals', () => {
    const invoice = createTestInvoice();
    const quote = createTestInvoice({
      id: 'inv_2',
      code: 'BG-260302-01',
      docType: 'quote',
      status: 'draft',
      items: [{ id: 'i1', name: 'Tư vấn', unit: 'Giờ', quantity: 2, unitPrice: 500000 }],
      discountType: 'percent',
      discountValue: 20, // subtotal 1,000,000, discount 200,000, taxable 800,000
      taxPercent: 0,
      shippingFee: 0,
      paidAmount: 0,
    });
    const receipt = createTestInvoice({
      id: 'inv_3',
      code: 'BL-260303-01',
      docType: 'receipt',
      status: 'paid',
      items: [{ id: 'i1', name: 'Thu hộ', unit: 'Lần', quantity: 1, unitPrice: 200000 }],
      discountValue: 0,
      taxPercent: 0,
      shippingFee: 0,
      paidAmount: 200000,
    });

    const csv = exportInvoicesCsv([invoice, quote, receipt]);

    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      'Mã phiếu,Loại,Ngày lập,Khách hàng,SĐT,Trạng thái,Tạm tính,Giảm giá,VAT,Phí ship,Tổng cộng,Đã thanh toán,Còn lại',
    );
    expect(lines[1]).toBe(
      'HD-260301-01,Hóa đơn,2026-03-01,Nguyễn Văn A,0909123456,partial,1300000,100000,120000,30000,1350000,500000,850000',
    );
    expect(lines[2]).toBe(
      'BG-260302-01,Báo giá,2026-03-01,Nguyễn Văn A,0909123456,draft,1000000,200000,0,0,800000,0,800000',
    );
    expect(lines[3]).toBe(
      'BL-260303-01,Biên lai,2026-03-01,Nguyễn Văn A,0909123456,paid,200000,0,0,0,200000,200000,0',
    );
  });

  it('properly escapes commas, double quotes, and newlines in customer names', () => {
    const withComma = createTestInvoice({
      code: 'HD-COMMA',
      customer: {
        name: 'Công ty TNHH A, B và C',
        phone: '0911222333',
        address: 'Hà Nội',
      },
    });
    const withQuotes = createTestInvoice({
      code: 'HD-QUOTE',
      customer: {
        name: 'Quán "Phở Ngon", Quận 1',
        phone: '0922333444',
        address: 'TP. HCM',
      },
    });
    const withNewline = createTestInvoice({
      code: 'HD-NL',
      customer: {
        name: 'Anh Hùng\nChi nhánh 2',
        phone: '0933444555',
        address: 'Đà Nẵng',
      },
    });

    const csv = exportInvoicesCsv([withComma, withQuotes, withNewline]);

    expect(csv).toContain('HD-COMMA,Hóa đơn,2026-03-01,"Công ty TNHH A, B và C",0911222333,');
    expect(csv).toContain(
      'HD-QUOTE,Hóa đơn,2026-03-01,"Quán ""Phở Ngon"", Quận 1",0922333444,',
    );
    expect(csv).toContain('HD-NL,Hóa đơn,2026-03-01,"Anh Hùng\nChi nhánh 2",0933444555,');
  });

  it('handles an empty invoice list with BOM and header row only', () => {
    const csv = exportInvoicesCsv([]);
    expect(csv).toBe(
      '\uFEFFMã phiếu,Loại,Ngày lập,Khách hàng,SĐT,Trạng thái,Tạm tính,Giảm giá,VAT,Phí ship,Tổng cộng,Đã thanh toán,Còn lại\n',
    );
  });
});
