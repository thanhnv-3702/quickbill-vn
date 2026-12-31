import React, { useEffect, useState } from 'react';
import { OWNER_CONFIG } from '../config/owner';
import { findBankByBin } from '../data/banks';
import { calculateInvoiceTotals, formatNumber, formatVnd, vndToVietnameseWords } from '../lib/money';
import { renderVietQrDataUrl } from '../lib/vietqr';
import type { InvoiceRecord, ShopProfile } from '../types/invoice';

interface InvoicePreviewProps {
  invoice: InvoiceRecord;
  shop: ShopProfile;
  isPro: boolean;
  previewRef: React.RefObject<HTMLDivElement | null>;
}

const DOC_TITLES: Record<InvoiceRecord['docType'], { vi: string; sub: string }> = {
  invoice: { vi: 'HÓA ĐƠN BÁN LẺ', sub: 'INVOICE' },
  quote: { vi: 'BẢNG BÁO GIÁ', sub: 'QUOTATION' },
  receipt: { vi: 'BIÊN LAI THANH TOÁN', sub: 'RECEIPT' },
};

const STATUS_BADGES: Record<InvoiceRecord['status'], { label: string; className: string }> = {
  paid: { label: 'ĐÃ THANH TOÁN', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  partial: { label: 'ĐÃ ĐẶT CỌC', className: 'bg-amber-100 text-amber-800 border-amber-300' },
  unpaid: { label: 'CHƯA THANH TOÁN', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  draft: { label: 'BẢN NHÁP', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};

function formatDateVi(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const InvoicePreview: React.FC<InvoicePreviewProps> = ({
  invoice,
  shop,
  isPro,
  previewRef,
}) => {
  const totals = calculateInvoiceTotals(invoice);
  const qrAmount = invoice.status === 'paid' ? 0 : totals.remainingDue;
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const bankMeta = findBankByBin(shop.bank.bankBin);
  const effectiveTemplate = isPro ? invoice.template : 'classic';
  const showLogo = isPro && Boolean(shop.logoDataUrl);
  const showSignature = isPro && Boolean(shop.signatureDataUrl);

  useEffect(() => {
    let active = true;
    if (!invoice.showVietQr || !shop.bank.bankBin || !shop.bank.accountNumber) {
      setQrDataUrl('');
      return;
    }

    renderVietQrDataUrl(
      {
        bankBin: shop.bank.bankBin,
        accountNumber: shop.bank.accountNumber,
        amount: qrAmount,
        memo: invoice.qrMemo || `TT ${invoice.code}`,
      },
      260,
    )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [
    invoice.showVietQr,
    shop.bank.bankBin,
    shop.bank.accountNumber,
    qrAmount,
    invoice.qrMemo,
    invoice.code,
  ]);

  const docTitle = DOC_TITLES[invoice.docType];
  const statusBadge = STATUS_BADGES[invoice.status];

  // TEMPLATE 4: Thermal POS Receipt (K80) — Pro
  if (effectiveTemplate === 'receipt') {
    return (
      <div
        ref={previewRef}
        className="print-only-area mx-auto w-full max-w-[380px] rounded-xl border border-slate-200 bg-white p-5 font-mono text-xs text-slate-900 shadow-sm"
      >
        <div className="border-b border-dashed border-slate-300 pb-3 text-center">
          {showLogo && (
            <img
              src={shop.logoDataUrl}
              alt="Logo"
              className="mx-auto mb-2 h-12 w-auto max-w-[140px] object-contain"
            />
          )}
          <div className="text-base font-bold uppercase tracking-tight">{shop.name || 'TÊN CỬA HÀNG'}</div>
          {shop.address && <div className="mt-0.5 text-[11px] text-slate-600">{shop.address}</div>}
          {shop.phone && <div className="text-[11px] text-slate-600">ĐT: {shop.phone}</div>}
        </div>

        <div className="border-b border-dashed border-slate-300 py-3 text-center">
          <div className="text-sm font-bold">{docTitle.vi}</div>
          <div className="mt-1 inline-flex">
            <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusBadge.className}`}>
              {statusBadge.label}
            </span>
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-600">
            <span>Số: {invoice.code}</span>
            <span>Ngày: {formatDateVi(invoice.issueDate)}</span>
          </div>
          {invoice.customer.name && (
            <div className="mt-1 text-left text-[11px]">
              Khách: <span className="font-semibold">{invoice.customer.name}</span>
              {invoice.customer.phone ? ` (${invoice.customer.phone})` : ''}
            </div>
          )}
        </div>

        <div className="border-b border-dashed border-slate-300 py-2">
          <div className="mb-1 flex justify-between text-[10px] font-bold uppercase text-slate-500">
            <span>Mặt hàng</span>
            <span>Thành tiền</span>
          </div>
          <div className="space-y-2">
            {invoice.items.map((item, idx) => (
              <div key={item.id}>
                <div className="font-semibold">
                  {idx + 1}. {item.name || 'Sản phẩm'}
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>
                    {item.quantity} {item.unit || 'cái'} x {formatNumber(item.unitPrice)}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatNumber(Math.round(item.quantity * item.unitPrice))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1 border-b border-dashed border-slate-300 py-2.5 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span>Tạm tính:</span>
            <span>{formatVnd(totals.subtotal)}</span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>Giảm giá:</span>
              <span>-{formatVnd(totals.discountAmount)}</span>
            </div>
          )}
          {totals.taxAmount > 0 && (
            <div className="flex justify-between">
              <span>VAT ({invoice.taxPercent}%):</span>
              <span>{formatVnd(totals.taxAmount)}</span>
            </div>
          )}
          {totals.shippingFee > 0 && (
            <div className="flex justify-between">
              <span>Phí giao hàng:</span>
              <span>{formatVnd(totals.shippingFee)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1 text-sm font-bold">
            <span>TỔNG CỘNG:</span>
            <span>{formatVnd(totals.grandTotal)}</span>
          </div>
          {totals.paidAmount > 0 && (
            <>
              <div className="flex justify-between text-emerald-700">
                <span>Đã thanh toán:</span>
                <span>{formatVnd(totals.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Còn phải thu:</span>
                <span>{formatVnd(totals.remainingDue)}</span>
              </div>
            </>
          )}
        </div>

        {invoice.showVietQr && qrDataUrl && (
          <div className="py-3 text-center">
            <div className="mb-1 text-[11px] font-bold">QUÉT VIETQR THANH TOÁN NHANH</div>
            <img src={qrDataUrl} alt="VietQR" className="mx-auto h-40 w-40 rounded border border-slate-200 p-1" />
            <div className="mt-1.5 text-[11px] font-semibold">
              {bankMeta?.shortName || shop.bank.bankShortName} • {shop.bank.accountNumber}
            </div>
            <div className="text-[11px] uppercase text-slate-600">{shop.bank.accountName}</div>
            {invoice.qrMemo && (
              <div className="mt-0.5 text-[10px] text-slate-500">ND: {invoice.qrMemo}</div>
            )}
          </div>
        )}

        {invoice.note && (
          <div className="border-t border-dashed border-slate-300 pt-2.5 text-center text-[11px] text-slate-600">
            {invoice.note}
          </div>
        )}

        <div className="mt-3 text-center text-[10px] text-slate-400">
          *** Cảm ơn quý khách & Hẹn gặp lại! ***
        </div>
      </div>
    );
  }

  // TEMPLATES 1, 2, 3 (Classic, Modern, Corporate)
  const isModern = effectiveTemplate === 'modern';
  const isCorporate = effectiveTemplate === 'corporate';

  return (
    <div
      ref={previewRef}
      className={`print-only-area mx-auto w-full max-w-[740px] overflow-hidden rounded-2xl bg-white text-slate-900 shadow-sm ${
        isCorporate ? 'border-2 border-slate-800' : 'border border-slate-200'
      }`}
    >
      {/* HEADER */}
      <div
        className={
          isModern
            ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 px-6 py-6 text-white sm:px-8'
            : isCorporate
              ? 'border-b-2 border-slate-800 bg-slate-50 px-6 py-6 sm:px-8'
              : 'border-b border-slate-200 px-6 py-6 sm:px-8'
        }
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5">
            {showLogo && (
              <img
                src={shop.logoDataUrl}
                alt="Logo"
                className={`h-14 w-14 shrink-0 rounded-xl object-contain p-1 ${
                  isModern ? 'bg-white' : 'border border-slate-200 bg-white'
                }`}
              />
            )}
            <div>
              <h2
                className={`text-lg font-extrabold tracking-tight sm:text-xl ${
                  isModern ? 'text-white' : 'text-slate-900'
                }`}
              >
                {shop.name || 'TÊN CỬA HÀNG / CÔNG TY'}
              </h2>
              {shop.tagline && (
                <p className={`text-xs ${isModern ? 'text-emerald-100' : 'text-slate-500'}`}>
                  {shop.tagline}
                </p>
              )}
              <div
                className={`mt-2 space-y-0.5 text-xs ${
                  isModern ? 'text-emerald-50/90' : 'text-slate-600'
                }`}
              >
                {shop.address && <div>Đ/c: {shop.address}</div>}
                <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                  {shop.phone && <span>ĐT: {shop.phone}</span>}
                  {shop.email && <span>Email: {shop.email}</span>}
                  {shop.taxCode && <span>MST: {shop.taxCode}</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 sm:text-right">
            <div
              className={`text-xl font-black tracking-tight sm:text-2xl ${
                isModern ? 'text-white' : 'text-emerald-700'
              }`}
            >
              {docTitle.vi}
            </div>
            <div
              className={`text-[11px] font-semibold tracking-widest ${
                isModern ? 'text-emerald-100' : 'text-slate-400'
              }`}
            >
              {docTitle.sub} • #{invoice.code}
            </div>
            <div className="mt-2 inline-flex">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${
                  isModern ? 'border-white/40 bg-white/15 text-white' : statusBadge.className
                }`}
              >
                {statusBadge.label}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BODY */}
      <div className="p-6 sm:p-8">
        {/* Customer & Dates */}
        <div className="mb-6 grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Khách hàng
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {invoice.customer.name || 'Khách lẻ'}
            </div>
            {invoice.customer.phone && (
              <div className="text-xs text-slate-600">SĐT: {invoice.customer.phone}</div>
            )}
            {invoice.customer.address && (
              <div className="text-xs text-slate-600">Đ/c: {invoice.customer.address}</div>
            )}
            {invoice.customer.taxCode && (
              <div className="text-xs text-slate-600">MST: {invoice.customer.taxCode}</div>
            )}
          </div>

          <div className="space-y-1 text-xs sm:text-right">
            <div>
              <span className="text-slate-500">Số phiếu: </span>
              <span className="font-bold text-slate-900">{invoice.code}</span>
            </div>
            <div>
              <span className="text-slate-500">Ngày lập: </span>
              <span className="font-semibold text-slate-800">{formatDateVi(invoice.issueDate)}</span>
            </div>
            {invoice.dueDate && (
              <div>
                <span className="text-slate-500">
                  {invoice.docType === 'quote' ? 'Hiệu lực đến: ' : 'Hạn thanh toán: '}
                </span>
                <span className="font-semibold text-slate-800">{formatDateVi(invoice.dueDate)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr
                className={
                  isModern
                    ? 'bg-emerald-50 text-emerald-900'
                    : isCorporate
                      ? 'border-y-2 border-slate-800 bg-slate-100 text-slate-900'
                      : 'border-y border-slate-200 bg-slate-50 text-slate-600'
                }
              >
                <th className="w-10 px-2.5 py-2.5 text-center font-bold">#</th>
                <th className="px-2.5 py-2.5 font-bold">Nội dung / Sản phẩm</th>
                <th className="w-16 px-2 py-2.5 text-center font-bold">ĐVT</th>
                <th className="w-16 px-2 py-2.5 text-right font-bold">SL</th>
                <th className="w-28 px-2.5 py-2.5 text-right font-bold">Đơn giá</th>
                <th className="w-32 px-2.5 py-2.5 text-right font-bold">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, idx) => {
                const lineTotal = Math.round(item.quantity * item.unitPrice);
                return (
                  <tr key={item.id}>
                    <td className="px-2.5 py-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="px-2.5 py-3 font-medium text-slate-900">
                      {item.name || 'Sản phẩm / Dịch vụ'}
                    </td>
                    <td className="px-2 py-3 text-center text-slate-600">{item.unit || '-'}</td>
                    <td className="px-2 py-3 text-right font-medium tabular-nums">{item.quantity}</td>
                    <td className="px-2.5 py-3 text-right text-slate-600 tabular-nums">
                      {formatNumber(item.unitPrice)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatNumber(lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Split: VietQR + Totals */}
        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-12">
          {/* Left: VietQR + Note */}
          <div className="sm:col-span-6">
            {invoice.showVietQr && qrDataUrl ? (
              <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <img
                  src={qrDataUrl}
                  alt="Mã VietQR thanh toán"
                  className="h-28 w-28 shrink-0 rounded-lg border border-emerald-200 bg-white p-1"
                />
                <div className="min-w-0 text-xs">
                  <div className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    VIETQR 24/7
                  </div>
                  <div className="mt-1.5 font-bold text-slate-900">
                    {bankMeta?.shortName || shop.bank.bankShortName}
                  </div>
                  <div className="font-mono text-sm font-bold tracking-wide text-emerald-800">
                    {shop.bank.accountNumber}
                  </div>
                  <div className="truncate font-semibold uppercase text-slate-700">
                    {shop.bank.accountName}
                  </div>
                  {invoice.qrMemo && (
                    <div className="mt-1 truncate text-[11px] text-slate-500">
                      ND: <span className="font-medium text-slate-700">{invoice.qrMemo}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {invoice.note && (
              <div className="mt-3 text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-700">Ghi chú: </span>
                {invoice.note}
              </div>
            )}
          </div>

          {/* Right: Summary */}
          <div className="sm:col-span-6">
            <div className="space-y-2 text-xs sm:text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính</span>
                <span className="font-medium text-slate-900">{formatVnd(totals.subtotal)}</span>
              </div>

              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>
                    Giảm giá
                    {invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}
                  </span>
                  <span className="font-medium">-{formatVnd(totals.discountAmount)}</span>
                </div>
              )}

              {totals.taxAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Thuế VAT ({invoice.taxPercent}%)</span>
                  <span className="font-medium text-slate-900">{formatVnd(totals.taxAmount)}</span>
                </div>
              )}

              {totals.shippingFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Phí vận chuyển</span>
                  <span className="font-medium text-slate-900">{formatVnd(totals.shippingFee)}</span>
                </div>
              )}

              <div
                className={`flex items-baseline justify-between rounded-xl px-3.5 py-2.5 ${
                  isModern
                    ? 'bg-emerald-600 text-white'
                    : 'border border-emerald-200 bg-emerald-50 text-emerald-950'
                }`}
              >
                <span className="text-xs font-bold uppercase tracking-wide">Tổng thanh toán</span>
                <span className="text-lg font-extrabold">{formatVnd(totals.grandTotal)}</span>
              </div>

              {totals.paidAmount > 0 && (
                <div className="space-y-1 pt-1 text-xs">
                  <div className="flex justify-between text-emerald-700">
                    <span>Đã thanh toán / Đặt cọc</span>
                    <span className="font-semibold">-{formatVnd(totals.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>Còn phải thanh toán</span>
                    <span>{formatVnd(totals.remainingDue)}</span>
                  </div>
                </div>
              )}

              <div className="pt-1 text-right text-[11px] italic text-slate-500">
                Bằng chữ: {vndToVietnameseWords(totals.grandTotal)}
              </div>
            </div>
          </div>
        </div>

        {/* Corporate / Signature block */}
        {(isCorporate || showSignature) && (
          <div className="mt-8 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 text-center text-xs">
            <div>
              <div className="font-bold uppercase text-slate-700">Khách hàng</div>
              <div className="text-[11px] italic text-slate-400">(Ký, ghi rõ họ tên)</div>
            </div>
            <div>
              <div className="font-bold uppercase text-slate-700">Người lập phiếu</div>
              {showSignature ? (
                <img
                  src={shop.signatureDataUrl}
                  alt="Chữ ký"
                  className="mx-auto my-1 h-14 w-auto max-w-[160px] object-contain"
                />
              ) : (
                <div className="h-12" />
              )}
              {shop.signerName && <div className="font-semibold text-slate-800">{shop.signerName}</div>}
            </div>
          </div>
        )}
      </div>

      {/* Viral Free Footer Watermark (Automatically removed for Pro users) */}
      {!isPro && (
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-2.5 text-[11px] text-slate-500 sm:px-8">
          <span>
            Tạo miễn phí trong 30 giây bằng <strong className="text-emerald-700">{OWNER_CONFIG.appName}</strong>
          </span>
          <span className="font-medium text-slate-400">{OWNER_CONFIG.appDomain}</span>
        </div>
      )}
    </div>
  );
};
