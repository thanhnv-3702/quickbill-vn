import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  FileText,
  FolderOpen,
  Receipt,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react';
import { OWNER_CONFIG } from '../config/owner';
import type { DocumentType, InvoiceRecord, PaymentStatus } from '../types/invoice';
import { calculateHistoryKpis, calculateInvoiceTotals, formatVnd } from '../lib/money';
import { exportInvoicesCsv } from '../lib/storage';
import { triggerTextDownload } from '../lib/exportInvoice';

export interface HistoryTabProps {
  invoices: InvoiceRecord[];
  isPro: boolean;
  onOpenInvoice: (inv: InvoiceRecord) => void;
  onDuplicateInvoice: (inv: InvoiceRecord) => void;
  onConvertQuoteToInvoice?: (inv: InvoiceRecord) => void;
  onToggleStatus: (id: string, status: PaymentStatus) => void;
  onDeleteInvoice: (id: string) => void;
  onOpenUpgrade: (reason?: string) => void;
}

type StatusFilter = 'all' | 'unpaid' | 'partial' | 'paid' | 'draft';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'unpaid', label: 'Chưa thanh toán' },
  { value: 'partial', label: 'Đã đặt cọc' },
  { value: 'paid', label: 'Đã thanh toán' },
  { value: 'draft', label: 'Bản nháp' },
];

const DOC_TYPE_LABELS: Record<DocumentType, string> = {
  invoice: 'Hóa đơn',
  quote: 'Báo giá',
  receipt: 'Biên lai',
};

const STATUS_META: Record<PaymentStatus, { label: string; className: string }> = {
  paid: {
    label: 'Đã thanh toán',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
  },
  partial: {
    label: 'Đã đặt cọc',
    className: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
  },
  unpaid: {
    label: 'Chưa thanh toán',
    className: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
  },
  draft: {
    label: 'Nháp',
    className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-300',
  },
};

function formatDateVi(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMonthVi(ym: string): string {
  const [year, month] = ym.split('-');
  if (!year || !month) return ym;
  return `Tháng ${month}/${year}`;
}

export function HistoryTab({
  invoices,
  isPro,
  onOpenInvoice,
  onDuplicateInvoice,
  onConvertQuoteToInvoice,
  onToggleStatus,
  onDeleteInvoice,
  onOpenUpgrade,
}: HistoryTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const kpis = useMemo(() => calculateHistoryKpis(invoices), [invoices]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const inv of invoices) {
      const ym = inv.issueDate?.slice(0, 7);
      if (ym && /^\d{4}-\d{2}$/.test(ym)) {
        months.add(ym);
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) {
        return false;
      }
      if (monthFilter !== 'all' && !inv.issueDate.startsWith(monthFilter)) {
        return false;
      }
      if (!q) return true;
      const code = inv.code.toLowerCase();
      const customerName = inv.customer.name.toLowerCase();
      const customerPhone = inv.customer.phone.toLowerCase();
      return code.includes(q) || customerName.includes(q) || customerPhone.includes(q);
    });
  }, [invoices, searchQuery, statusFilter, monthFilter]);

  const handleExportCsv = () => {
    if (!isPro) {
      onOpenUpgrade('Xuất sổ doanh thu ra file Excel là tính năng dành riêng cho gói Pro.');
      return;
    }
    const target = filteredInvoices.length > 0 ? filteredInvoices : invoices;
    const csvContent = exportInvoicesCsv(target);
    const today = new Date().toISOString().slice(0, 10);
    triggerTextDownload(csvContent, `quickbill-doanh-thu-${today}.csv`, 'text/csv;charset=utf-8;');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Tổng doanh thu đã thu</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-600">
            {formatVnd(kpis.collected)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.paidCount} phiếu đã hoàn tất thanh toán
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Đang chờ thu</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {formatVnd(kpis.pending)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Chỉ tính Hóa đơn &amp; Biên lai chưa thu
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Báo giá đang gửi</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <FileText className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {formatVnd(kpis.quoteTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.quoteCount} bảng báo giá ước tính
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Tổng số phiếu</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Receipt className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {isPro ? kpis.totalCount : `${kpis.totalCount}/${OWNER_CONFIG.freeLimits.maxSavedInvoices}`}
          </p>
          {isPro ? (
            <p className="mt-1 text-xs font-medium text-emerald-700">
              Kho lưu trữ dung lượng lớn · Không giới hạn
            </p>
          ) : (
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade(
                  `Bản miễn phí lưu tối đa ${OWNER_CONFIG.freeLimits.maxSavedInvoices} phiếu. Nâng cấp Pro để mở khóa kho lưu trữ dung lượng lớn không giới hạn!`,
                )
              }
              className="mt-1 text-left text-xs text-slate-500 underline-offset-2 hover:text-emerald-700 hover:underline"
            >
              Miễn phí tối đa {OWNER_CONFIG.freeLimits.maxSavedInvoices} phiếu · Lên Pro không giới hạn
            </button>
          )}
        </div>
      </div>

      {/* Toolbar: Search, Month Filter, Status Pills, Export CSV */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã phiếu, tên khách hàng hoặc SĐT..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
              />
            </div>

            <div className="relative sm:w-52">
              <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                aria-label="Lọc theo tháng"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
              >
                <option value="all">Tất cả các tháng</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthVi(ym)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((filter) => {
                const active = statusFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setStatusFilter(filter.value)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isPro && invoices.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>Xuất file Excel</span>
              {!isPro && <Crown className="h-3.5 w-3.5 text-amber-300" />}
            </button>
          </div>
        </div>
      </div>

      {/* Invoice List */}
      {filteredInvoices.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            {invoices.length === 0 ? 'Chưa có hóa đơn nào được lưu' : 'Không tìm thấy phiếu phù hợp'}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {invoices.length === 0
              ? 'Hãy tạo và lưu hóa đơn đầu tiên ở mục Tạo hóa đơn để theo dõi doanh thu tại đây.'
              : 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái thanh toán.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInvoices.map((inv) => {
            const totals = calculateInvoiceTotals(inv);
            const statusMeta = STATUS_META[inv.status];
            const isPaid = inv.status === 'paid';
            const isConfirmingDelete = confirmDeleteId === inv.id;

            return (
              <div
                key={inv.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Info */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">{inv.code}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {DOC_TYPE_LABELS[inv.docType]}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="text-xs text-slate-400">
                        • Ngày lập: {formatDateVi(inv.issueDate)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      <span className="font-semibold text-slate-800">
                        {inv.customer.name || 'Khách lẻ'}
                      </span>
                      {inv.customer.phone && (
                        <span className="text-slate-500">{inv.customer.phone}</span>
                      )}
                      <span className="text-xs text-slate-400">
                        ({inv.items.length} hạng mục)
                      </span>
                    </div>
                  </div>

                  {/* Middle: Amount */}
                  <div className="flex items-baseline justify-between border-t border-slate-100 pt-3 lg:block lg:border-t-0 lg:pt-0 lg:text-right">
                    <span className="text-xs font-medium text-slate-500 lg:hidden">Tổng cộng</span>
                    <div>
                      <p className="text-lg font-bold text-slate-900">
                        {formatVnd(totals.grandTotal)}
                      </p>
                      {inv.status === 'partial' && totals.remainingDue > 0 && (
                        <p className="text-xs font-medium text-amber-600">
                          Còn lại: {formatVnd(totals.remainingDue)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(inv)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Mở sửa</span>
                    </button>

                    {inv.docType === 'quote' && onConvertQuoteToInvoice && (
                      <button
                        type="button"
                        onClick={() => onConvertQuoteToInvoice(inv)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        <span>Tạo Hóa đơn</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDuplicateInvoice(inv)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Nhân bản</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleStatus(inv.id, isPaid ? 'unpaid' : 'paid')}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        isPaid
                          ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 hover:bg-emerald-100'
                      }`}
                    >
                      {isPaid ? (
                        <>
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>Chưa thu</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Đánh dấu đã thu</span>
                        </>
                      )}
                    </button>

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-2 py-1 ring-1 ring-rose-200">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteInvoice(inv.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inv.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                        title="Xóa phiếu"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only">Xóa</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
