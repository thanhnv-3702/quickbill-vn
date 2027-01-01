import { type FormEvent, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  ListChecks,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingDown,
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
  whiteLabelDemoActive?: boolean;
  onToggleWhiteLabelDemo?: () => void;
}

type ModalTab = 'pro' | 'whitelabel';

const UPGRADE_MEMO = 'NANG CAP QUICKBILL PRO';

const PRO_FEATURES: { label: string; free: string; pro: string }[] = [
  { label: 'Xóa chữ quảng cáo cuối phiếu', free: 'Có dòng quảng cáo', pro: 'Sạch đẹp 100%' },
  { label: 'Lưu trữ lịch sử dung lượng lớn', free: `Tối đa ${OWNER_CONFIG.freeLimits.maxSavedInvoices} phiếu`, pro: 'Không giới hạn' },
  { label: 'Đồng bộ đám mây Điện thoại ↔ Máy tính', free: 'Không hỗ trợ', pro: 'Đăng nhập Google' },
  { label: 'Gắn Logo & Chữ ký cửa hàng', free: 'Không hỗ trợ', pro: 'Hỗ trợ đầy đủ' },
  { label: 'Mẫu hóa đơn (gồm Bill K80)', free: 'Mẫu cơ bản', pro: 'Đủ 4 mẫu cao cấp' },
  { label: 'Danh mục Sản phẩm & Khách hàng', free: `Tối đa ${OWNER_CONFIG.freeLimits.maxSavedProducts} mục`, pro: 'Không giới hạn' },
  { label: 'Xuất sổ doanh thu ra Excel', free: 'Khóa', pro: 'Xuất không giới hạn' },
];

const WHITE_LABEL_BENEFITS = [
  {
    icon: Lock,
    title: 'Khóa cứng STK chủ tiệm',
    description:
      'Nhân viên đi làm ngoài công trình chỉ chọn hạng mục → đưa khách quét QR → tiền về thẳng tài khoản chủ, không sửa được STK.',
  },
  {
    icon: Globe,
    title: 'Gắn Logo & Tên miền riêng',
    description:
      'VD baogia.dienlanhminhtam.vn tạo uy tín tuyệt đối với khách hàng.',
  },
  {
    icon: ListChecks,
    title: 'Nạp sẵn Bảng giá dịch vụ cố định',
    description:
      'Nhân viên mới vào làm chọn 1 chạm, không báo nhầm giá.',
  },
  {
    icon: Crown,
    title: 'Mở Pro trọn đời cho toàn đội',
    description:
      'Không dính chữ quảng cáo, đầy đủ 4 mẫu (gồm Bill in nhiệt K80) và khung ký nghiệm thu.',
  },
] as const;

const PLAN_LABELS: Record<ProLicensePayload['plan'], string> = {
  lifetime: 'Gói Trọn Đời',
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
  whiteLabelDemoActive = false,
  onToggleWhiteLabelDemo,
}: UpgradeModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('pro');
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
    if (isOpen) {
      setActiveTab('pro');
    }
  }, [isOpen]);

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
      setActivationError('Vui lòng dán mã kích hoạt vào ô bên trên.');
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

  const handleDemoToggle = () => {
    if (!onToggleWhiteLabelDemo) return;
    onToggleWhiteLabelDemo();
    onClose();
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

        {/* 2-Tab Switcher (Visible in BOTH Free & Pro states) */}
        <div className="border-b border-slate-100 bg-slate-50/80 px-6 pt-5 pb-4 pr-16 sm:px-8 sm:pr-16">
          <div
            role="tablist"
            aria-label="Chọn gói QuickBill"
            className="grid grid-cols-1 gap-1.5 rounded-2xl bg-slate-200/70 p-1 sm:grid-cols-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pro'}
              onClick={() => setActiveTab('pro')}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                activeTab === 'pro'
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Crown
                className={`h-4 w-4 shrink-0 ${
                  activeTab === 'pro' ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <span>Cá nhân Pro — 99.000đ</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'whitelabel'}
              onClick={() => setActiveTab('whitelabel')}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                activeTab === 'whitelabel'
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2
                className={`h-4 w-4 shrink-0 ${
                  activeTab === 'whitelabel' ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <span>Gói Chủ tiệm / Đội thợ</span>
            </button>
          </div>
        </div>

        {activeTab === 'whitelabel' ? (
          /* Tab 2: White-Label B2B Tab */
          <div className="p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Giải pháp chống gian lận cho Chủ tiệm</span>
                </span>
                <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
                  Bản Riêng Cho Chủ Tiệm &amp; Đội Thợ (2–10 nhân viên)
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Đóng gói ứng dụng mang thương hiệu riêng, khóa cứng STK nhận tiền về thẳng chủ tiệm.
                </p>
              </div>

              <div className="shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-left sm:text-right">
                <div className="text-[11px] font-bold tracking-wide text-emerald-800 uppercase">
                  Trọn gói setup
                </div>
                <div className="mt-0.5 text-2xl font-extrabold text-slate-900">
                  {formatVnd(OWNER_CONFIG.pricing.whiteLabelPrice)}
                </div>
                <div className="text-xs font-semibold text-emerald-700">
                  Không thu phí duy trì hàng tháng
                </div>
              </div>
            </div>

            {/* 4 Benefit Cards */}
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {WHITE_LABEL_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-emerald-200 hover:bg-emerald-50/30"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{benefit.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {benefit.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Interactive Demo & Zalo Consultation CTAs */}
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              {onToggleWhiteLabelDemo && (
                <button
                  type="button"
                  onClick={handleDemoToggle}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-xs transition ${
                    whiteLabelDemoActive
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                  }`}
                >
                  {whiteLabelDemoActive ? (
                    <EyeOff className="h-4 w-4 shrink-0" />
                  ) : (
                    <Eye className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {whiteLabelDemoActive
                      ? 'Tắt chế độ xem thử Khóa STK'
                      : 'Xem thử chế độ Khóa STK ngay'}
                  </span>
                </button>
              )}

              {OWNER_CONFIG.payment.zaloUrl && (
                <a
                  href={OWNER_CONFIG.payment.zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Đặt làm bản riêng qua Zalo ({OWNER_CONFIG.payment.zaloPhone})
                  </span>
                </a>
              )}
            </div>
          </div>
        ) : activeLicense ? (
          /* Tab 1: Active Pro Member State */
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
          /* Tab 1: Persuasive Upgrade View */
          <div className="p-6 sm:p-8">
            {/* Header */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20">
                <Crown className="h-3.5 w-3.5 text-emerald-600" />
                <span>{OWNER_CONFIG.appName} Pro</span>
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
                Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Trả 1 lần duy nhất, kích hoạt ngay lập tức và dùng mãi mãi trên máy của bạn.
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
              {/* Left Column: Pricing + 1-Year Cost Comparison + Checklist */}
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

                {/* 1-Year Cost Comparison Highlight Bar */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                    <TrendingDown className="h-3.5 w-3.5 text-emerald-600" />
                    <span>So sánh chi phí 1 năm</span>
                  </div>
                  <div className="mt-2 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2">
                      <span className="font-bold text-emerald-900">
                        QuickBill Pro: 99.000đ
                      </span>
                      <span className="font-semibold text-emerald-700">
                        trả 1 lần trọn đời, 0đ/tháng
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-500">
                      <span className="font-medium">Phần mềm bán hàng thu phí tháng:</span>
                      <span className="font-bold text-slate-600 line-through">
                        1.800.000đ – 3.600.000đ / năm
                      </span>
                    </div>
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
                      Chủ sở hữu cần điền ngân hàng &amp; số tài khoản nhận tiền thật vào{' '}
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
                  Bước 2: Nhập mã kích hoạt Pro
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
                  placeholder="Dán mã kích hoạt bạn nhận qua Zalo vào đây..."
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
