import type { InvoiceRecord } from '../types/invoice';

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  shippingFee: number;
  grandTotal: number;
  paidAmount: number;
  remainingDue: number;
}

export function calculateInvoiceTotals(
  invoice: Pick<
    InvoiceRecord,
    'items' | 'discountType' | 'discountValue' | 'taxPercent' | 'shippingFee' | 'paidAmount'
  >,
): InvoiceTotals {
  const subtotal = invoice.items.reduce((sum, item) => {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
    const price = Number.isFinite(item.unitPrice) ? Math.max(0, item.unitPrice) : 0;
    return sum + Math.round(qty * price);
  }, 0);

  const rawDiscount = Number.isFinite(invoice.discountValue) ? Math.max(0, invoice.discountValue) : 0;
  const discountAmount =
    invoice.discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, rawDiscount)) / 100)
      : Math.min(subtotal, Math.round(rawDiscount));

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxPercent = Number.isFinite(invoice.taxPercent) ? Math.max(0, invoice.taxPercent) : 0;
  const taxAmount = Math.round((taxableAmount * taxPercent) / 100);
  const shippingFee = Number.isFinite(invoice.shippingFee) ? Math.max(0, Math.round(invoice.shippingFee)) : 0;
  const grandTotal = taxableAmount + taxAmount + shippingFee;
  const paidAmount = Number.isFinite(invoice.paidAmount) ? Math.max(0, Math.round(invoice.paidAmount)) : 0;
  const remainingDue = Math.max(0, grandTotal - paidAmount);

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    shippingFee,
    grandTotal,
    paidAmount,
    remainingDue,
  };
}

export interface HistoryKpiSummary {
  /** Tổng tiền thực thu từ các Hóa đơn / Biên lai đã thu hoặc tiền cọc */
  collected: number;
  /** Tổng tiền đang chờ thu (CHỈ tính Hóa đơn & Biên lai, KHÔNG tính Báo giá chưa chốt) */
  pending: number;
  /** Tổng giá trị các Bảng Báo Giá đang gửi */
  quoteTotal: number;
  /** Số lượng Bảng Báo Giá */
  quoteCount: number;
  /** Số phiếu đã hoàn tất thanh toán */
  paidCount: number;
  /** Tổng số phiếu lưu trong lịch sử */
  totalCount: number;
}

export function calculateHistoryKpis(invoices: InvoiceRecord[]): HistoryKpiSummary {
  let collected = 0;
  let pending = 0;
  let quoteTotal = 0;
  let quoteCount = 0;
  let paidCount = 0;

  for (const inv of invoices) {
    const totals = calculateInvoiceTotals(inv);

    if (inv.docType === 'quote') {
      quoteCount += 1;
      quoteTotal += totals.grandTotal;
      continue;
    }

    if (inv.status === 'paid') {
      collected += totals.grandTotal;
      paidCount += 1;
    } else if (inv.status === 'partial' || inv.status === 'unpaid') {
      const paidPart = Math.min(totals.grandTotal, totals.paidAmount);
      collected += paidPart;
      pending += Math.max(0, totals.grandTotal - paidPart);
    }
  }

  return {
    collected,
    pending,
    quoteTotal,
    quoteCount,
    paidCount,
    totalCount: invoices.length,
  };
}

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('vi-VN').format(safe)} đ`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('vi-VN').format(safe);
}

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ'];

function readThreeDigits(num: number, full: boolean): string {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const ones = num % 10;
  const parts: string[] = [];

  if (hundreds > 0 || full) {
    parts.push(`${DIGITS[hundreds]} trăm`);
  }

  if (tens === 0) {
    if (ones > 0 && (hundreds > 0 || full)) {
      parts.push('linh');
    }
  } else if (tens === 1) {
    parts.push('mười');
  } else {
    parts.push(`${DIGITS[tens]} mươi`);
  }

  if (ones > 0) {
    if (ones === 1 && tens >= 2) {
      parts.push('mốt');
    } else if (ones === 5 && tens >= 1) {
      parts.push('lăm');
    } else {
      parts.push(DIGITS[ones]);
    }
  }

  return parts.join(' ');
}

/**
 * Convert a VND integer amount into standard Vietnamese words for formal invoices/quotes.
 */
export function vndToVietnameseWords(amount: number): string {
  const rounded = Math.round(Math.abs(Number.isFinite(amount) ? amount : 0));
  if (rounded === 0) return 'Không đồng';

  const groups: number[] = [];
  let n = rounded;
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const isNotHighest = i < groups.length - 1;
    const chunk = readThreeDigits(g, isNotHighest);
    const scale = SCALES[i] ?? '';
    parts.push(scale ? `${chunk} ${scale}` : chunk);
  }

  const sentence = `${parts.join(' ')} đồng`.replace(/\s+/g, ' ').trim();
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
