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
  paid: { label: 'ĐÃ THANH TOÁN', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  partial: { label: 'ĐÃ ĐẶT CỌC', className: 'bg-amber-50 text-amber-800 border-amber-300' },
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
  const hasCustomerSig = Boolean(invoice.customerSignatureDataUrl);
  const showShopSig = isPro && Boolean(shop.signatureDataUrl);
  const showSignatureArea = Boolean(invoice.showSignatureBlock) || hasCustomerSig || showShopSig;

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
        className="print-only-area mx-auto w-full max-w-[380px] rounded-xl border border-slate-200/90 bg-white p-5 font-mono text-xs text-slate-900 shadow-sm"
      >
        <div className="border-b border-dashed border-slate-300 pb-3.5 text-center">
          {showLogo && (
            <img
              src={shop.logoDataUrl}
              alt="Logo"
              className="mx-auto mb-2.5 h-12 w-auto max-w-[140px] object-contain"
            />
          )}
          <div className="text-base font-extrabold uppercase tracking-tight text-slate-950">
            {shop.name || 'TÊN CỬA HÀNG'}
          </div>
          {shop.tagline && <div className="mt-0.5 text-[10px] text-slate-500">{shop.tagline}</div>}
          {shop.address && <div className="mt-1 text-[11px] leading-snug text-slate-600">{shop.address}</div>}
          <div className="mt-0.5 flex flex-wrap justify-center gap-x-2.5 text-[11px] text-slate-600">
            {shop.phone && <span>ĐT: {shop.phone}</span>}
            {shop.taxCode && <span>MST: {shop.taxCode}</span>}
          </div>
        </div>

        <div className="border-b border-dashed border-slate-300 py-3 text-center">
          <div className="text-sm font-extrabold tracking-wide text-slate-950">{docTitle.vi}</div>
          <div className="mt-1 inline-flex">
            <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wide ${statusBadge.className}`}>
              {statusBadge.label}
            </span>
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-slate-600">
            <span>
              Số: <strong className="text-slate-900">{invoice.code}</strong>
            </span>
            <span>Ngày: {formatDateVi(invoice.issueDate)}</span>
          </div>
          {invoice.customer.name && (
            <div className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-left text-[11px] leading-snug">
              <div>
                Khách: <span className="font-bold text-slate-900">{invoice.customer.name}</span>
                {invoice.customer.phone ? ` (${invoice.customer.phone})` : ''}
              </div>
              {invoice.customer.address && (
                <div className="mt-0.5 text-[10px] text-slate-500">Đ/c: {invoice.customer.address}</div>
              )}
            </div>
          )}
        </div>

        <div className="border-b border-dashed border-slate-300 py-2.5">
          <div className="mb-1.5 flex justify-between border-b border-dotted border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Mặt hàng</span>
            <span>Thành tiền</span>
          </div>
          <div className="space-y-2">
            {invoice.items.map((item, idx) => (
              <div key={item.id}>
                <div className="font-bold text-slate-900">
                  {idx + 1}. {item.name || 'Sản phẩm'}
                </div>
                <div className="mt-0.5 flex justify-between text-[11px] text-slate-600">
                  <span className="tabular-nums">
                    {item.quantity} {item.unit || 'cái'} × {formatNumber(item.unitPrice)}
                  </span>
                  <span className="font-bold text-slate-950 tabular-nums">
                    {formatNumber(Math.round(item.quantity * item.unitPrice))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-[11px] tabular-nums">
          <div className="flex justify-between text-slate-600">
            <span>Tạm tính:</span>
            <span className="font-medium text-slate-900">{formatVnd(totals.subtotal)}</span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>
                Giảm giá{invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}:
              </span>
              <span>-{formatVnd(totals.discountAmount)}</span>
            </div>
          )}
          {totals.taxAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>VAT ({invoice.taxPercent}%):</span>
              <span className="text-slate-900">{formatVnd(totals.taxAmount)}</span>
            </div>
          )}
          {totals.shippingFee > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Phí giao hàng:</span>
              <span className="text-slate-900">{formatVnd(totals.shippingFee)}</span>
            </div>
          )}
          <div className="mt-1.5 flex items-baseline justify-between rounded-lg bg-slate-100 px-2.5 py-2 text-sm font-extrabold text-slate-950">
            <span>TỔNG CỘNG:</span>
            <span>{formatVnd(totals.grandTotal)}</span>
          </div>
          {totals.paidAmount > 0 && (
            <div className="space-y-0.5 pt-1">
              <div className="flex justify-between text-emerald-700">
                <span>Đã thanh toán:</span>
                <span className="font-semibold">-{formatVnd(totals.paidAmount)}</span>
              </div>
              <div className="flex justify-between text-xs font-extrabold text-slate-950">
                <span>Còn phải thu:</span>
                <span>{formatVnd(totals.remainingDue)}</span>
              </div>
            </div>
          )}
        </div>

        {invoice.showVietQr && qrDataUrl && (
          <div className="py-3.5 text-center">
            <div className="text-[11px] font-extrabold tracking-wide text-slate-900">
              VIETQR THANH TOÁN NHANH
            </div>
            <div className="mb-2 mt-0.5 text-[10px] font-medium text-emerald-700">
              Quét QR — Tự động điền đúng số tiền
            </div>
            <img
              src={qrDataUrl}
              alt="Mã VietQR thanh toán"
              className="mx-auto h-40 w-40 rounded-lg border border-slate-200 bg-white p-1.5 shadow-2xs"
            />
            <div className="mt-2 text-[11px] font-bold text-slate-900">
              {bankMeta?.shortName || shop.bank.bankShortName} • {shop.bank.accountNumber}
            </div>
            <div className="text-[11px] uppercase text-slate-600">{shop.bank.accountName}</div>
            {invoice.qrMemo && (
              <div className="mt-0.5 text-[10px] text-slate-500">ND: {invoice.qrMemo}</div>
            )}
          </div>
        )}

        {invoice.note && (
          <div className="border-t border-dashed border-slate-300 py-2.5 text-center text-[11px] leading-relaxed text-slate-600">
            {invoice.note}
          </div>
        )}

        {showSignatureArea && (
          <div className="border-t border-dashed border-slate-300 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Xác nhận nghiệm thu / Khách hàng ký
            </div>
            {hasCustomerSig ? (
              <img
                src={invoice.customerSignatureDataUrl}
                alt="Chữ ký khách hàng"
                className="mx-auto my-1 h-12 w-auto max-w-[150px] object-contain"
              />
            ) : (
              <div className="my-2 h-14 rounded border border-dashed border-slate-200" />
            )}
            {invoice.customer.name && (
              <div className="text-[11px] font-semibold text-slate-800">{invoice.customer.name}</div>
            )}
          </div>
        )}

        <div className="mt-1 border-t border-dashed border-slate-200 pt-2.5 text-center text-[10px] text-slate-400">
          *** Cảm ơn quý khách &amp; Hẹn gặp lại! ***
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
      className={`print-only-area mx-auto w-full max-w-[740px] overflow-hidden rounded-2xl bg-white text-slate-900 ${
        isCorporate
          ? 'border-2 border-slate-800 shadow-sm'
          : isModern
            ? 'border border-emerald-100 shadow-md'
            : 'border border-slate-200 border-t-4 border-t-emerald-600 shadow-sm'
      }`}
    >
      {/* HEADER */}
      <div
        className={
          isModern
            ? 'bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 px-6 py-6 text-white sm:px-8 sm:py-7'
            : isCorporate
              ? 'border-b-2 border-slate-800 bg-slate-50/90 px-6 py-6 sm:px-8 sm:py-7'
              : 'border-b border-slate-200/90 bg-white px-6 py-6 sm:px-8 sm:py-7'
        }
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5">
            {showLogo && (
              <img
                src={shop.logoDataUrl}
                alt="Logo"
                className={`h-14 w-14 shrink-0 rounded-xl object-contain p-1.5 ${
                  isModern
                    ? 'bg-white shadow-sm'
                    : isCorporate
                      ? 'border border-slate-300 bg-white'
                      : 'border border-slate-200 bg-white shadow-2xs'
                }`}
              />
            )}
            <div className="min-w-0">
              <h2
                className={`text-lg font-extrabold tracking-tight sm:text-xl ${
                  isModern ? 'text-white' : 'text-slate-950'
                }`}
              >
                {shop.name || 'TÊN CỬA HÀNG / CÔNG TY'}
              </h2>
              {shop.tagline && (
                <p
                  className={`mt-0.5 text-xs font-medium ${
                    isModern ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  {shop.tagline}
                </p>
              )}
              <div
                className={`mt-2 space-y-0.5 text-xs leading-relaxed ${
                  isModern ? 'text-emerald-50/95' : 'text-slate-600'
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
                isModern ? 'text-white' : isCorporate ? 'text-slate-900' : 'text-emerald-700'
              }`}
            >
              {docTitle.vi}
            </div>
            <div
              className={`mt-0.5 text-[11px] font-semibold tracking-widest ${
                isModern ? 'text-emerald-100/95' : 'text-slate-400'
              }`}
            >
              {docTitle.sub} • #{invoice.code}
            </div>
            <div className="mt-2.5 inline-flex">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${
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
        <div
          className={`mb-6 grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-2 ${
            isCorporate
              ? 'border-slate-300 bg-slate-50/70'
              : isModern
                ? 'border-emerald-100 bg-emerald-50/35'
                : 'border-slate-200/80 bg-slate-50/75'
          }`}
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Khách hàng
            </div>
            <div className="mt-1 text-sm font-bold text-slate-950">
              {invoice.customer.name || 'Khách lẻ'}
            </div>
            <div className="mt-0.5 space-y-0.5 text-xs text-slate-600">
              {invoice.customer.phone && <div>SĐT: {invoice.customer.phone}</div>}
              {invoice.customer.address && <div>Đ/c: {invoice.customer.address}</div>}
              {invoice.customer.taxCode && <div>MST: {invoice.customer.taxCode}</div>}
            </div>
          </div>

          <div className="flex flex-col justify-center space-y-1.5 text-xs sm:text-right">
            <div>
              <span className="text-slate-500">Số phiếu: </span>
              <span className="font-bold text-slate-950 tabular-nums">{invoice.code}</span>
            </div>
            <div>
              <span className="text-slate-500">Ngày lập: </span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {formatDateVi(invoice.issueDate)}
              </span>
            </div>
            {invoice.dueDate && (
              <div>
                <span className="text-slate-500">
                  {invoice.docType === 'quote' ? 'Hiệu lực đến: ' : 'Hạn thanh toán: '}
                </span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {formatDateVi(invoice.dueDate)}
                </span>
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
                    ? 'bg-emerald-50/90 text-emerald-950'
                    : isCorporate
                      ? 'border-y-2 border-slate-800 bg-slate-100 text-slate-950'
                      : 'border-y border-slate-200 bg-slate-50/90 text-slate-600'
                }
              >
                <th className="w-10 px-2.5 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider">
                  #
                </th>
                <th className="px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-wider">
                  Nội dung / Sản phẩm
                </th>
                <th className="w-16 px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider">
                  ĐVT
                </th>
                <th className="w-16 px-2 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider">
                  SL
                </th>
                <th className="w-28 px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider">
                  Đơn giá
                </th>
                <th className="w-32 px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider">
                  Thành tiền
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, idx) => {
                const lineTotal = Math.round(item.quantity * item.unitPrice);
                return (
                  <tr
                    key={item.id}
                    className={isCorporate && idx % 2 === 1 ? 'bg-slate-50/50' : undefined}
                  >
                    <td className="px-2.5 py-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="px-2.5 py-3 font-medium text-slate-900">
                      {item.name || 'Sản phẩm / Dịch vụ'}
                    </td>
                    <td className="px-2 py-3 text-center text-slate-600">{item.unit || '-'}</td>
                    <td className="px-2 py-3 text-right font-medium text-slate-800 tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-2.5 py-3 text-right text-slate-600 tabular-nums">
                      {formatNumber(item.unitPrice)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-semibold text-slate-950 tabular-nums">
                      {formatNumber(lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Split: VietQR + Totals */}
        <div
          className={`mt-6 grid grid-cols-1 gap-6 border-t pt-6 sm:grid-cols-12 ${
            isCorporate ? 'border-slate-300' : 'border-slate-200'
          }`}
        >
          {/* Left: VietQR + Note */}
          <div className="sm:col-span-6">
            {invoice.showVietQr && qrDataUrl ? (
              <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200/90 bg-emerald-50/50 p-3.5">
                <img
                  src={qrDataUrl}
                  alt="Mã VietQR thanh toán"
                  className="h-28 w-28 shrink-0 rounded-lg border border-emerald-200 bg-white p-1 shadow-2xs"
                />
                <div className="min-w-0 text-xs">
                  <div className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                    VIETQR 24/7
                  </div>
                  <div className="mt-1 text-[10px] font-medium text-emerald-800">
                    Quét QR — Tự động điền đúng số tiền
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
              <div className="mt-3 rounded-lg bg-slate-50/80 px-3 py-2 text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">Ghi chú: </span>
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
                className={`mt-1 flex items-baseline justify-between rounded-xl px-4 py-3 ${
                  isModern
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                    : isCorporate
                      ? 'border border-slate-800 bg-slate-900 text-white'
                      : 'border border-emerald-200 bg-emerald-50/90 text-emerald-950'
                }`}
              >
                <span className="text-xs font-bold uppercase tracking-wider">Tổng thanh toán</span>
                <span className="text-lg font-extrabold tracking-tight">
                  {formatVnd(totals.grandTotal)}
                </span>
              </div>

              {totals.paidAmount > 0 && (
                <div className="space-y-1.5 border-t border-slate-100 pt-2 text-xs">
                  <div className="flex justify-between text-emerald-700">
                    <span>Đã thanh toán / Đặt cọc</span>
                    <span className="font-semibold">-{formatVnd(totals.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-950">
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

        {/* Dual Signature Block */}
        {(isCorporate || showSignatureArea) && (
          <div className="mt-8 grid grid-cols-2 gap-6 border-t border-slate-200/80 pt-6 text-center text-xs">
            <div>
              <div className="font-bold uppercase tracking-wide text-slate-800">
                Khách hàng / Nghiệm thu
              </div>
              <div className="mt-0.5 text-[11px] italic text-slate-400">
                {hasCustomerSig ? '(Đã ký xác nhận)' : '(Ký, ghi rõ họ tên)'}
              </div>
              {hasCustomerSig ? (
                <img
                  src={invoice.customerSignatureDataUrl}
                  alt="Chữ ký khách hàng"
                  className="mx-auto my-1 h-14 w-auto max-w-[160px] object-contain"
                />
              ) : (
                <div className="h-16" />
              )}
              {invoice.customer.name && (
                <div className="font-semibold text-slate-800">{invoice.customer.name}</div>
              )}
            </div>
            <div>
              <div className="font-bold uppercase tracking-wide text-slate-800">
                Người lập / Đại diện
              </div>
              <div className="mt-0.5 text-[11px] italic text-slate-400">
                {showShopSig ? '(Đã ký xác nhận)' : '(Ký, ghi rõ họ tên)'}
              </div>
              {showShopSig ? (
                <img
                  src={shop.signatureDataUrl}
                  alt="Chữ ký"
                  className="mx-auto my-1 h-14 w-auto max-w-[160px] object-contain"
                />
              ) : (
                <div className="h-16" />
              )}
              {shop.signerName && (
                <div className="font-semibold text-slate-800">{shop.signerName}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Viral Free Footer Watermark (Automatically removed for Pro users) */}
      {!isPro && (
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/90 px-6 py-2.5 text-[11px] text-slate-500 sm:px-8">
          <span>
            Tạo miễn phí trong 30 giây bằng{' '}
            <strong className="text-emerald-700">{OWNER_CONFIG.appName}</strong>
          </span>
          <span className="font-medium text-slate-400">{OWNER_CONFIG.appDomain}</span>
        </div>
      )}
    </div>
  );
};
