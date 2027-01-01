import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  ExternalLink,
  PackagePlus,
  PenTool,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  DocumentType,
  InvoiceItem,
  InvoiceRecord,
  InvoiceTemplateId,
  PaymentStatus,
  SavedCustomer,
  SavedProduct,
} from '../types/invoice';
import { formatVnd } from '../lib/money';
import { SignaturePad } from './SignaturePad';

interface InvoiceEditorProps {
  invoice: InvoiceRecord;
  isPro: boolean;
  products: SavedProduct[];
  customers: SavedCustomer[];
  onChange: (next: InvoiceRecord) => void;
  onOpenUpgrade: (reason?: string) => void;
  onOpenCatalog: (section: 'products' | 'customers') => void;
  onQuickSaveProduct: (item: InvoiceItem) => void;
  onQuickSaveCustomer: () => void;
  onConvertQuoteToInvoice?: () => void;
}

const TEMPLATES: Array<{ id: InvoiceTemplateId; label: string; pro: boolean }> = [
  { id: 'classic', label: 'Cơ bản', pro: false },
  { id: 'modern', label: 'Hiện đại', pro: true },
  { id: 'corporate', label: 'Doanh nghiệp', pro: true },
  { id: 'receipt', label: 'Bill in nhiệt K80', pro: true },
];

const QUICK_NOTE_CHIPS: ReadonlyArray<{ text: string; group?: 'warranty' }> = [
  { text: 'Bảo hành 3 tháng', group: 'warranty' },
  { text: 'Bảo hành 6 tháng', group: 'warranty' },
  { text: 'Cọc 50% trước thi công' },
  { text: 'Thanh toán ngay sau nghiệm thu' },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removePhraseFromNote(note: string, phrase: string): string {
  const re = new RegExp(escapeRegExp(phrase), 'gi');
  return note
    .replace(re, '')
    .replace(/\s*\.\s*\./g, '.')
    .replace(/^\s*[.,;!]+\s*/g, '')
    .replace(/\s*[.,;!]+\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const InvoiceEditor: React.FC<InvoiceEditorProps> = ({
  invoice,
  isPro,
  products,
  customers,
  onChange,
  onOpenUpgrade,
  onOpenCatalog,
  onQuickSaveProduct,
  onQuickSaveCustomer,
  onConvertQuoteToInvoice,
}) => {
  const [showSignPad, setShowSignPad] = useState(false);

  const updateField = <K extends keyof InvoiceRecord>(key: K, value: InvoiceRecord[K]) => {
    onChange({
      ...invoice,
      [key]: value,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateCustomer = (patch: Partial<InvoiceRecord['customer']>) => {
    updateField('customer', { ...invoice.customer, ...patch });
  };

  const updateItem = (id: string, patch: Partial<InvoiceItem>) => {
    updateField(
      'items',
      invoice.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addItem = () => {
    const nextItem: InvoiceItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      unit: 'Cái',
      quantity: 1,
      unitPrice: 0,
    };
    updateField('items', [...invoice.items, nextItem]);
  };

  const addProductFromCatalog = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const nextItem: InvoiceItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: product.name,
      unit: product.unit,
      quantity: 1,
      unitPrice: product.unitPrice,
    };

    // If the invoice only has a single blank placeholder row, replace it cleanly
    if (
      invoice.items.length === 1 &&
      invoice.items[0].name.trim() === '' &&
      invoice.items[0].unitPrice === 0
    ) {
      updateField('items', [nextItem]);
    } else {
      updateField('items', [...invoice.items, nextItem]);
    }
  };

  const removeItem = (id: string) => {
    if (invoice.items.length <= 1) return;
    updateField(
      'items',
      invoice.items.filter((item) => item.id !== id),
    );
  };

  const selectTemplate = (tpl: { id: InvoiceTemplateId; pro: boolean; label: string }) => {
    if (tpl.pro && !isPro) {
      onOpenUpgrade(`Mẫu "${tpl.label}" thuộc gói Pro. Nâng cấp 1 lần để mở khóa tất cả 4 mẫu chuyên nghiệp!`);
      return;
    }
    updateField('template', tpl.id);
  };

  const toggleQuickNote = (chip: { text: string; group?: 'warranty' }) => {
    const current = invoice.note.trim();
    const isIncluded = current.toLowerCase().includes(chip.text.toLowerCase());

    if (isIncluded) {
      updateField('note', removePhraseFromNote(current, chip.text));
      return;
    }

    let next = current;
    if (chip.group) {
      for (const other of QUICK_NOTE_CHIPS) {
        if (other.group === chip.group && other.text !== chip.text) {
          next = removePhraseFromNote(next, other.text);
        }
      }
    }

    const separator = next ? (/[.;!\n]$/.test(next) ? ' ' : '. ') : '';
    updateField('note', `${next}${separator}${chip.text}`);
  };

  return (
    <div className="space-y-5">
      {/* Document Type & Template */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">1. Loại phiếu & Giao diện</h3>
          {!isPro && (
            <button
              type="button"
              onClick={() => onOpenUpgrade()}
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
            >
              <Crown className="h-3 w-3" />
              Mở khóa Pro
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'invoice', label: 'Hóa đơn' },
              { id: 'quote', label: 'Báo giá' },
              { id: 'receipt', label: 'Biên lai' },
            ] as Array<{ id: DocumentType; label: string }>
          ).map((type) => (
            <button
              key={type.id}
              type="button"
              onClick={() => updateField('docType', type.id)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                invoice.docType === type.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>

        {invoice.docType === 'quote' && onConvertQuoteToInvoice && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2">
            <span className="text-xs font-medium text-emerald-900">Khách đã đồng ý báo giá?</span>
            <button
              type="button"
              onClick={onConvertQuoteToInvoice}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
            >
              Chốt đơn → Tạo Hóa đơn
            </button>
          </div>
        )}

        <div className="mt-3">
          <label className="mb-1.5 block text-xs font-medium text-slate-500">Mẫu thiết kế</label>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((tpl) => {
              const active = (isPro ? invoice.template : 'classic') === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectTemplate(tpl)}
                  className={`relative flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{tpl.label}</span>
                  {tpl.pro && !isPro && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-600">Mã phiếu</label>
            <input
              type="text"
              value={invoice.code}
              onChange={(e) => {
                const nextCode = e.target.value;
                onChange({
                  ...invoice,
                  code: nextCode,
                  updatedAt: new Date().toISOString(),
                });
              }}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-2.5 py-2 text-xs sm:text-sm font-semibold focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-600">Trạng thái</label>
            <select
              value={invoice.status}
              onChange={(e) => updateField('status', e.target.value as PaymentStatus)}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-xs font-medium focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="unpaid">Chưa thanh toán</option>
              <option value="partial">Đã đặt cọc</option>
              <option value="paid">Đã thanh toán</option>
              <option value="draft">Bản nháp</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-600">Ngày lập</label>
            <input
              type="date"
              value={invoice.issueDate}
              onChange={(e) => updateField('issueDate', e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-xs sm:text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {invoice.docType === 'quote' ? 'Hiệu lực đến' : 'Hạn thanh toán'}
            </label>
            <input
              type="date"
              value={invoice.dueDate}
              onChange={(e) => updateField('dueDate', e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-xs sm:text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>
      </section>

      {/* Customer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">2. Thông tin khách hàng</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {customers.length > 0 ? (
              <div className="flex max-w-full min-w-0 items-center gap-1">
                <UserPlus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <select
                  aria-label="Chọn khách hàng đã lưu"
                  value=""
                  onChange={(e) => {
                    const chosen = customers.find((c) => c.id === e.target.value);
                    if (chosen) {
                      updateCustomer({
                        id: chosen.id,
                        name: chosen.name,
                        phone: chosen.phone,
                        address: chosen.address,
                        taxCode: chosen.taxCode,
                      });
                    }
                  }}
                  className="max-w-[190px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none sm:max-w-[230px]"
                >
                  <option value="">+ Chọn từ Danh bạ ({customers.length})</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenCatalog('customers')}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
              >
                <ExternalLink className="h-3 w-3" />
                Quản lý danh bạ
              </button>
            )}
            {invoice.customer.name.trim() && (
              <button
                type="button"
                onClick={onQuickSaveCustomer}
                title="Lưu khách hàng này vào Danh mục để lần sau chọn nhanh"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <BookmarkPlus className="h-3 w-3" />
                Lưu khách này
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Tên khách hàng</label>
            <input
              type="text"
              placeholder="Nhập tên khách hàng hoặc công ty"
              value={invoice.customer.name}
              onChange={(e) => updateCustomer({ name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Số điện thoại</label>
            <input
              type="tel"
              placeholder="Nhập số điện thoại"
              value={invoice.customer.phone}
              onChange={(e) => updateCustomer({ phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Địa chỉ</label>
            <input
              type="text"
              placeholder="Nhập địa chỉ"
              value={invoice.customer.address}
              onChange={(e) => updateCustomer({ address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Mã số thuế (tùy chọn)</label>
            <input
              type="text"
              placeholder="Nhập mã số thuế"
              value={invoice.customer.taxCode ?? ''}
              onChange={(e) => updateCustomer({ taxCode: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>
      </section>

      {/* Line Items */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">3. Danh sách sản phẩm / dịch vụ</h3>
          {products.length > 0 ? (
            <div className="flex max-w-full min-w-0 items-center gap-1.5">
              <PackagePlus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <select
                aria-label="Thêm nhanh từ danh mục sản phẩm"
                value=""
                onChange={(e) => {
                  if (e.target.value) addProductFromCatalog(e.target.value);
                }}
                className="max-w-[210px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none sm:max-w-[250px]"
              >
                <option value="">+ Chọn từ Danh mục ({products.length})</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatVnd(p.unitPrice)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenCatalog('products')}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Danh mục đang trống — Tạo sản phẩm
            </button>
          )}
        </div>

        <div className="space-y-3">
          {invoice.items.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition hover:border-slate-300"
            >
              <div className="flex items-start gap-2">
                <span className="mt-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  placeholder="Tên sản phẩm / hạng mục công việc"
                  value={item.name}
                  onChange={(e) => updateItem(item.id, { name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium focus:border-emerald-500 focus:outline-none"
                />
                {item.name.trim() && (
                  <button
                    type="button"
                    onClick={() => onQuickSaveProduct(item)}
                    title="Lưu món này vào Danh mục để lần sau chọn nhanh"
                    className="mt-1 rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  disabled={invoice.items.length <= 1}
                  title="Xóa dòng"
                  className="mt-1 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 pl-7">
                <div>
                  <label className="mb-0.5 block text-[11px] text-slate-500">ĐVT</label>
                  <input
                    type="text"
                    value={item.unit}
                    onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] text-slate-500">Số lượng</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={item.quantity === 0 ? '' : item.quantity}
                    onChange={(e) =>
                      updateItem(item.id, { quantity: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] text-slate-500">Đơn giá (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    placeholder="0"
                    value={item.unitPrice === 0 ? '' : item.unitPrice}
                    onChange={(e) =>
                      updateItem(item.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addItem}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/50 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50"
        >
          <Plus className="h-4 w-4" />
          Thêm dòng sản phẩm / dịch vụ
        </button>
      </section>

      {/* Discount, Tax, Ship, VietQR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">4. Giảm giá, VAT & Thanh toán VietQR</h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Giảm giá</label>
            <div className="flex overflow-hidden rounded-xl border border-slate-200">
              <input
                type="number"
                min={0}
                placeholder="0"
                value={invoice.discountValue === 0 ? '' : invoice.discountValue}
                onChange={(e) => updateField('discountValue', Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 text-sm tabular-nums focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  updateField('discountType', invoice.discountType === 'fixed' ? 'percent' : 'fixed')
                }
                className="shrink-0 bg-slate-100 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                {invoice.discountType === 'fixed' ? 'VNĐ' : '%'}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Thuế VAT (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="0"
              value={invoice.taxPercent === 0 ? '' : invoice.taxPercent}
              onChange={(e) => updateField('taxPercent', Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Phí ship / phụ thu</label>
            <input
              type="number"
              min={0}
              step={1000}
              placeholder="0"
              value={invoice.shippingFee === 0 ? '' : invoice.shippingFee}
              onChange={(e) => updateField('shippingFee', Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Khách đã cọc (VNĐ)</label>
            <input
              type="number"
              min={0}
              step={10000}
              placeholder="0"
              value={invoice.paidAmount === 0 ? '' : invoice.paidAmount}
              onChange={(e) => updateField('paidAmount', Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <QrCode className="h-4 w-4 text-emerald-600" />
              Nhúng mã VietQR tự động điền sẵn số tiền
            </span>
            <input
              type="checkbox"
              checked={invoice.showVietQr}
              onChange={(e) => updateField('showVietQr', e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
          {invoice.showVietQr && (
            <div className="mt-2.5">
              <label className="mb-1 block text-[11px] font-medium text-emerald-800">
                Nội dung chuyển khoản (hiện sẵn khi khách quét mã QR)
              </label>
              <input
                type="text"
                value={invoice.qrMemo}
                onChange={(e) => updateField('qrMemo', e.target.value)}
                placeholder="Nhập nội dung chuyển khoản (tùy chọn)"
                className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-slate-600">Ghi chú cuối phiếu</label>
          <textarea
            rows={2}
            value={invoice.note}
            onChange={(e) => updateField('note', e.target.value)}
            placeholder="Nhập ghi chú (tùy chọn)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_NOTE_CHIPS.map((chip) => {
              const included = invoice.note.toLowerCase().includes(chip.text.toLowerCase());
              return (
                <button
                  key={chip.text}
                  type="button"
                  aria-pressed={included}
                  onClick={() => toggleQuickNote(chip)}
                  title={included ? 'Bấm để bỏ chọn' : 'Bấm để thêm vào ghi chú'}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    included
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700'
                  }`}
                >
                  {included ? <Check className="h-3 w-3 shrink-0" /> : <Plus className="h-3 w-3 shrink-0" />}
                  <span>{chip.text}</span>
                </button>
              );
            })}
          </div>
        </div>

        {!isPro && (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs text-white">
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Xóa chữ quảng cáo cuối phiếu &amp; gắn logo cửa hàng của bạn
            </span>
            <button
              type="button"
              onClick={() => onOpenUpgrade('Xóa chữ quảng cáo cuối phiếu & gắn logo cửa hàng với gói Pro!')}
              className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 font-bold text-slate-950 hover:bg-amber-300"
            >
              Lên Pro
            </button>
          </div>
        )}
      </section>

      {/* Section 5: Signature Block (Blank for print OR optional hand-drawn on screen) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">5. Khu vực chữ ký &amp; nghiệm thu</h3>
            {invoice.customerSignatureDataUrl && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                <Check className="h-2.5 w-2.5" />
                Đã ký tay
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowSignPad((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
          >
            <PenTool className="h-3.5 w-3.5 text-emerald-600" />
            <span>{showSignPad ? 'Đóng bảng ký tay' : 'Ký tay ngay trên màn hình'}</span>
            {showSignPad ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition hover:border-emerald-300">
          <span className="text-xs font-semibold text-slate-800">
            Hiện khung chữ ký trống trên phiếu{' '}
            <span className="font-normal text-slate-500">(in ra cho khách ký bút sau)</span>
          </span>
          <input
            type="checkbox"
            checked={Boolean(invoice.showSignatureBlock || invoice.customerSignatureDataUrl)}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                ...invoice,
                showSignatureBlock: checked,
                customerSignatureDataUrl: checked ? invoice.customerSignatureDataUrl : '',
                updatedAt: new Date().toISOString(),
              });
            }}
            className="h-4 w-4 shrink-0 accent-emerald-600"
          />
        </label>

        {invoice.customerSignatureDataUrl && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3 py-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                <img
                  src={invoice.customerSignatureDataUrl}
                  alt="Chữ ký khách hàng"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="min-w-0 text-xs">
                <div className="font-semibold text-slate-800">Đã ký tay trên màn hình</div>
                <div className="truncate text-[11px] text-slate-500">
                  Bấm xóa nếu muốn để khung trống in ra ký giấy
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateField('customerSignatureDataUrl', '')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa chữ ký</span>
            </button>
          </div>
        )}

        {showSignPad && (
          <div className="mt-3">
            <SignaturePad
              label="Khách hàng ký trực tiếp (tùy chọn)"
              hint="Chỉ dùng khi gặp trực tiếp muốn khách ký ngón tay trên màn hình"
              initialDataUrl={invoice.customerSignatureDataUrl}
              onSave={(url) => {
                onChange({
                  ...invoice,
                  showSignatureBlock: true,
                  customerSignatureDataUrl: url,
                  updatedAt: new Date().toISOString(),
                });
                setShowSignPad(false);
              }}
              onClear={() => updateField('customerSignatureDataUrl', '')}
            />
          </div>
        )}
      </section>
    </div>
  );
};
