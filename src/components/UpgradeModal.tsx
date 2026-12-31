import { type FormEvent, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { OWNER_CONFIG } from '../config/owner';
import { verifyLicenseKey } from '../lib/license';
import { formatVnd } from '../lib/money';
import { renderVietQrDataUrl } from '../lib/vietqr';
import type { ActiveLicense, ProLicensePayload } from '../types/invoice';

export interface UpgradeModalProps {
  isOpen: boolean;
  reason?: string;
  activeLicense: ActiveLicense | null;
  onClose: () => void;
  onActivateLicense: (license: ActiveLicense) => void;
  onDeactivateLicense: () => void;
}

const UPGRADE_MEMO = 'NANG CAP QUICKBILL PRO';

const PRO_FEATURES: { label: string; free: string; pro: string }[] = [
  { label: 'Xóa watermark "QuickBill VN"', free: 'Có watermark', pro: 'Sạch đẹp 100%' },
  { label: 'Gắn Logo & Chữ ký số shop', free: 'Không hỗ trợ', pro: 'Hỗ trợ đầy đủ' },
  { label: 'Mẫu hóa đơn (gồm Bill K80)', free: 'Mẫu cơ bản', pro: 'Đủ 4 mẫu cao cấp' },
  { label: 'Danh mục Sản phẩm & Khách hàng', free: `Tối đa ${OWNER_CONFIG.freeLimits.maxSavedProducts} mục`, pro: 'Không giới hạn' },
  { label: 'Xuất báo cáo doanh thu CSV/Excel', free: 'Khóa', pro: 'Xuất không giới hạn' },
];

const PLAN_LABELS: Record<ProLicensePayload['plan'], string> = {
  lifetime: 'Gói Trọn Đời (Lifetime)',
  yearly: 'Gói Theo Năm',
  monthly: 'Gói Theo Tháng',
};

export function UpgradeModal({
  isOpen,
  reason,
  activeLicense,
  onClose,
  onActivateLicense,
  onDeactivateLicense,
}: UpgradeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [licenseInput, setLicenseInput] = useState('');
  const [activationError, setActivationError] = useState('');
  const [activationSuccess, setActivationSuccess] = useState('');
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const isPaymentConfigured = Boolean(
    OWNER_CONFIG.payment.bankBin && OWNER_CONFIG.payment.accountNumber,
  );

  useEffect(() => {
    if (!isOpen || activeLicense || !isPaymentConfigured) return;
    let cancelled = false;
    void renderVietQrDataUrl(
      {
        bankBin: OWNER_CONFIG.payment.bankBin,
        accountNumber: OWNER_CONFIG.payment.accountNumber,
        amount: OWNER_CONFIG.pricing.lifetimeSale,
        memo: UPGRADE_MEMO,
      },
      240,
    ).then((url) => {
      if (!cancelled) {
        setQrDataUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeLicense, isPaymentConfigured]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {
      // Ignore clipboard permission errors silently
    }
  };

  const handleActivateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActivationError('');
    setActivationSuccess('');

    const trimmed = licenseInput.trim();
    if (!trimmed) {
      setActivationError('Vui lòng dán mã bản quyền (bắt đầu bằng QB1.) vào ô bên trên.');
      return;
    }

    const result = verifyLicenseKey(trimmed);
    if (!result.valid || !result.payload) {
      setActivationError(result.reason ?? 'Mã bản quyền không hợp lệ.');
      return;
    }

    const activated: ActiveLicense = {
      key: trimmed,
      payload: result.payload,
      activatedAt: new Date().toISOString(),
    };
    setActivationSuccess(`Kích hoạt Pro thành công cho ${result.payload.customer}!`);
    setLicenseInput('');
    onActivateLicense(activated);
  };

  const discountPercent = Math.round(
    (1 - OWNER_CONFIG.pricing.lifetimeSale / OWNER_CONFIG.pricing.lifetimeOriginal) * 100,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>

        {activeLicense ? (
          /* Active Pro Member State */
          <div className="p-6 sm:p-8">
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-600 to-emerald-700 p-6 text-white shadow-sm">
              <div className="flex items-center gap-2 text-emerald-100">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-bold tracking-wider uppercase">
                  Thành viên QuickBill Pro
                </span>
              </div>
              <h2 className="mt-2 text-2xl font-bold">{activeLicense.payload.customer}</h2>
              <p className="mt-1 text-sm text-emerald-100">
                {PLAN_LABELS[activeLicense.payload.plan]}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl bg-white/10 p-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="block text-emerald-200">Mã bản quyền</span>
                  <span className="mt-0.5 block font-mono font-semibold text-white">
                    {activeLicense.payload.id}
                  </span>
                </div>
                <div>
                  <span className="block text-emerald-200">Thời hạn sử dụng</span>
                  <span className="mt-0.5 block font-semibold text-white">
                    {activeLicense.payload.expiresAt ?? 'Trọn đời'}
                  </span>
                </div>
                <div>
                  <span className="block text-emerald-200">Ngày cấp</span>
                  <span className="mt-0.5 block font-semibold text-white">
                    {activeLicense.payload.issuedAt}
                  </span>
                </div>
              </div>
            </div>

            {activationSuccess && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{activationSuccess}</span>
              </div>
            )}

            <div className="mt-6">
              <h3 className="text-sm font-bold text-slate-900">
                Tất cả quyền lợi Pro đang được mở khóa:
              </h3>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PRO_FEATURES.map((feat) => (
                  <li
                    key={feat.label}
                    className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feat.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              {confirmDeactivate ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">Chắc chắn gỡ mã trên máy này?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeactivate(false);
                      onDeactivateLicense();
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Xác nhận gỡ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(false)}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeactivate(true)}
                  className="text-xs font-medium text-slate-400 underline-offset-2 transition hover:text-rose-600 hover:underline"
                >
                  Gỡ mã bản quyền trên máy này
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          /* Persuasive Upgrade View */
          <div className="p-6 sm:p-8">
            {/* Header */}
            <div className="pr-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20">
                <Crown className="h-3.5 w-3.5 text-emerald-600" />
                <span>{OWNER_CONFIG.appName} Pro</span>
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
                Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Thanh toán 1 lần duy nhất, kích hoạt offline tức thì trên máy của bạn.
              </p>
            </div>

            {/* Reason Banner */}
            {reason && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{reason}</span>
              </div>
            )}

            {/* Main 2-column Grid */}
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Comparison + Pricing */}
              <div className="space-y-4 lg:col-span-7">
                {/* Pricing Highlight Box */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-800">
                      {OWNER_CONFIG.pricing.lifetimeLabel}
                    </span>
                    {discountPercent > 0 && (
                      <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                        Tiết kiệm {discountPercent}%
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold text-slate-900">
                      {formatVnd(OWNER_CONFIG.pricing.lifetimeSale)}
                    </span>
                    <span className="text-sm font-medium text-slate-400 line-through">
                      {formatVnd(OWNER_CONFIG.pricing.lifetimeOriginal)}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">/ trọn đời</span>
                  </div>
                </div>

                {/* Comparison Checklist */}
                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <div className="grid grid-cols-12 bg-slate-50 px-3.5 py-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    <div className="col-span-5">Tính năng</div>
                    <div className="col-span-3 text-center">Miễn phí</div>
                    <div className="col-span-4 text-center text-emerald-700">Bản Pro</div>
                  </div>
                  <div className="divide-y divide-slate-100 bg-white">
                    {PRO_FEATURES.map((item) => (
                      <div
                        key={item.label}
                        className="grid grid-cols-12 items-center px-3.5 py-2.5 text-xs"
                      >
                        <div className="col-span-5 pr-2 font-medium text-slate-800">
                          {item.label}
                        </div>
                        <div className="col-span-3 text-center text-slate-400">{item.free}</div>
                        <div className="col-span-4 flex items-center justify-center gap-1 font-semibold text-emerald-700">
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.pro}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Live VietQR + Bank Details + Zalo */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
                {isPaymentConfigured ? (
                  <>
                    <div className="text-center">
                      <p className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                        Bước 1: Quét VietQR chuyển khoản
                      </p>
                      <div className="mx-auto mt-3 flex h-44 w-44 items-center justify-center rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt="VietQR Nâng cấp QuickBill Pro"
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-slate-400">Đang tạo mã QR...</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 rounded-xl bg-white p-3 text-xs ring-1 ring-slate-200">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Ngân hàng</span>
                        <span className="font-bold text-slate-900">
                          {OWNER_CONFIG.payment.bankShortName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Số TK</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('account', OWNER_CONFIG.payment.accountNumber)}
                          className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 hover:text-emerald-600"
                        >
                          <span>{OWNER_CONFIG.payment.accountNumber}</span>
                          {copiedField === 'account' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Chủ TK</span>
                        <span className="truncate font-semibold text-slate-800">
                          {OWNER_CONFIG.payment.accountName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Số tiền</span>
                        <span className="font-bold text-emerald-600">
                          {formatVnd(OWNER_CONFIG.pricing.lifetimeSale)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <span className="shrink-0 text-slate-500">Nội dung</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('memo', UPGRADE_MEMO)}
                          className="inline-flex items-center gap-1 text-right font-mono text-[11px] font-bold text-emerald-700 hover:text-emerald-800"
                        >
                          <span>{UPGRADE_MEMO}</span>
                          {copiedField === 'memo' ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                        </button>
                      </div>
                    </div>

                    {OWNER_CONFIG.payment.zaloUrl && (
                      <a
                        href={OWNER_CONFIG.payment.zaloUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span>Gửi bill qua Zalo ({OWNER_CONFIG.payment.zaloPhone}) nhận mã ngay</span>
                      </a>
                    )}
                  </>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-4 text-center">
                    <Crown className="h-8 w-8 text-amber-500" />
                    <p className="mt-2 text-xs font-bold text-amber-900">
                      Cổng thanh toán VietQR đang chờ gắn STK
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                      Chủ sở hữu cần điền ngân hàng & số tài khoản nhận tiền thật vào{' '}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                        src/config/owner.ts
                      </code>{' '}
                      để hiển thị mã VietQR nhận tiền trực tiếp.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: License Key Activation Form */}
            <form
              onSubmit={handleActivateSubmit}
              className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Bước 2: Nhập mã bản quyền Pro (QB1....)
                </h3>
              </div>

              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <textarea
                  rows={2}
                  value={licenseInput}
                  onChange={(e) => {
                    setLicenseInput(e.target.value);
                    if (activationError) setActivationError('');
                  }}
                  placeholder="Dán mã bản quyền bắt đầu bằng QB1. tại đây..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Kích hoạt Pro</span>
                </button>
              </div>

              {activationError && (
                <p className="mt-2 text-xs font-medium text-rose-600">{activationError}</p>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
