import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Crown,
  Database,
  Download,
  ImagePlus,
  Landmark,
  LogOut,
  PenTool,
  QrCode,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { OWNER_CONFIG } from '../config/owner';
import { findBankByBin } from '../data/banks';
import type { CloudUser } from '../lib/cloudSync';
import { getVaultStorageEstimate } from '../lib/idbStorage';
import { exportAllDataJson } from '../lib/storage';
import { triggerTextDownload } from '../lib/exportInvoice';
import { renderVietQrDataUrl } from '../lib/vietqr';
import type { ShopProfile } from '../types/invoice';
import { BankSelector } from './BankSelector';
import { SignaturePad } from './SignaturePad';

export interface ShopSettingsTabProps {
  shop: ShopProfile;
  isPro: boolean;
  invoiceCount?: number;
  lockBankAccount?: boolean;
  lockShopProfile?: boolean;
  cloudConfigured?: boolean;
  cloudUser?: CloudUser | null;
  cloudBusy?: boolean;
  cloudLastSyncedAt?: string | null;
  cloudStatusMessage?: { type: 'success' | 'error'; text: string } | null;
  onCloudSignIn?: () => void;
  onCloudSignOut?: () => void;
  onCloudPush?: () => void;
  onCloudPull?: () => void;
  onSaveShop: (next: ShopProfile) => void;
  onExportBackup?: () => string;
  onImportBackup: (json: string) => void;
  onOpenUpgrade: (reason?: string) => void;
}

const MAX_IMAGE_BYTES = 500 * 1024; // 500KB

function normalizeVietnameseUpper(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
}

export function ShopSettingsTab({
  shop,
  isPro,
  invoiceCount = 0,
  lockBankAccount = false,
  lockShopProfile = false,
  cloudConfigured = false,
  cloudUser = null,
  cloudBusy = false,
  cloudLastSyncedAt = null,
  cloudStatusMessage = null,
  onCloudSignIn,
  onCloudSignOut,
  onCloudPush,
  onCloudPull,
  onSaveShop,
  onExportBackup,
  onImportBackup,
  onOpenUpgrade,
}: ShopSettingsTabProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [uploadError, setUploadError] = useState('');
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<{ usedMb: number; quotaMb: number } | null>(
    null,
  );

  useEffect(() => {
    if (!isPro) return;
    let active = true;
    void getVaultStorageEstimate().then((est) => {
      if (active) setStorageEstimate(est);
    });
    return () => {
      active = false;
    };
  }, [isPro, invoiceCount]);

  useEffect(() => {
    let active = true;
    const bin = shop.bank.bankBin.trim();
    const account = shop.bank.accountNumber.trim();
    if (!bin || !account) {
      setQrPreviewUrl('');
      return;
    }

    renderVietQrDataUrl(
      {
        bankBin: bin,
        accountNumber: account,
        amount: 100000,
        memo: 'QUET THU QR',
      },
      180,
    )
      .then((url) => {
        if (active) setQrPreviewUrl(url);
      })
      .catch(() => {
        if (active) setQrPreviewUrl('');
      });

    return () => {
      active = false;
    };
  }, [shop.bank.bankBin, shop.bank.accountNumber]);

  const updateField = <K extends keyof ShopProfile>(key: K, value: ShopProfile[K]) => {
    onSaveShop({ ...shop, [key]: value });
  };

  const updateBankField = <K extends keyof ShopProfile['bank']>(
    key: K,
    value: ShopProfile['bank'][K],
  ) => {
    if (lockBankAccount) return;
    onSaveShop({
      ...shop,
      bank: {
        ...shop.bank,
        [key]: value,
      },
    });
  };

  const handleBankChange = (bin: string) => {
    if (lockBankAccount) return;
    const bank = findBankByBin(bin);
    onSaveShop({
      ...shop,
      bank: {
        ...shop.bank,
        bankBin: bin,
        bankShortName: bank?.shortName ?? shop.bank.bankShortName,
      },
    });
  };

  const handleToggleSignaturePad = () => {
    setUploadError('');
    if (!isPro) {
      onOpenUpgrade(
        'Ký tay trực tiếp hoặc gắn chữ ký số của shop lên hóa đơn là tính năng dành riêng cho gói Pro.',
      );
      return;
    }
    setShowSignaturePad((prev) => !prev);
  };

  const handleImagePickClick = (target: 'logo' | 'signature') => {
    setUploadError('');
    if (!isPro) {
      onOpenUpgrade(
        target === 'logo'
          ? 'Tải lên Logo thương hiệu của shop lên hóa đơn là tính năng dành riêng cho gói Pro.'
          : 'Tải lên Chữ ký số / Con dấu của shop lên hóa đơn là tính năng dành riêng cho gói Pro.',
      );
      return;
    }

    if (target === 'logo') {
      logoInputRef.current?.click();
    } else {
      signatureInputRef.current?.click();
    }
  };

  const handleImageFileChange = (
    e: ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'signatureDataUrl',
  ) => {
    setUploadError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Vui lòng chọn tệp hình ảnh hợp lệ.');
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError('Dung lượng ảnh vượt quá 500KB. Vui lòng chọn ảnh nhẹ hơn để lưu nhanh hơn.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField(field, reader.result);
      }
    };
    reader.onerror = () => {
      setUploadError('Không thể đọc tệp ảnh. Vui lòng thử lại.');
    };
    reader.readAsDataURL(file);
  };

  const handleExportBackup = () => {
    setBackupMessage(null);
    const json = onExportBackup ? onExportBackup() : exportAllDataJson();
    const today = new Date().toISOString().slice(0, 10);
    triggerTextDownload(json, `quickbill-backup-${today}.json`, 'application/json;charset=utf-8;');
    setBackupMessage({
      type: 'success',
      text: 'Đã tải xuống tệp sao lưu toàn bộ dữ liệu (Cửa hàng, Hóa đơn, Sản phẩm, Khách hàng).',
    });
  };

  const handleImportFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setBackupMessage(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result !== 'string') {
          throw new Error('Dữ liệu không hợp lệ');
        }
        onImportBackup(reader.result);
        setBackupMessage({
          type: 'success',
          text: 'Khôi phục dữ liệu thành công! Toàn bộ cấu hình và lịch sử hóa đơn đã được cập nhật.',
        });
      } catch {
        setBackupMessage({
          type: 'error',
          text: 'File sao lưu không hợp lệ hoặc bị lỗi. Vui lòng kiểm tra lại.',
        });
      }
    };
    reader.onerror = () => {
      setBackupMessage({
        type: 'error',
        text: 'Không thể đọc tệp sao lưu. Vui lòng thử lại.',
      });
    };
    reader.readAsText(file);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header status */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-800">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Mọi thay đổi được tự động lưu ngay trên thiết bị của bạn.</span>
        </div>
      </div>

      {/* Section 1: Shop Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Thông tin cửa hàng / Doanh nghiệp</h2>
              <p className="text-xs text-slate-500">
                Hiển thị ở phần đầu hóa đơn, báo giá và biên lai gửi khách hàng.
              </p>
            </div>
          </div>

          {lockShopProfile && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Đã khóa bởi Chủ tiệm</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên cửa hàng / Công ty
            </label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Nhập tên cửa hàng / công ty"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Khẩu hiệu / Mô tả ngắn
            </label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.tagline}
              onChange={(e) => updateField('tagline', e.target.value)}
              placeholder="Nhập mô tả ngắn / ngành nghề"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Số điện thoại / Hotline
            </label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="Nhập số điện thoại / hotline"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email liên hệ</label>
            <input
              type="email"
              disabled={lockShopProfile}
              value={shop.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="Nhập email liên hệ"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Địa chỉ</label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.address}
              onChange={(e) => updateField('address', e.target.value)}
              placeholder="Nhập địa chỉ cửa hàng"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mã số thuế (nếu có)
            </label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.taxCode}
              onChange={(e) => updateField('taxCode', e.target.value)}
              placeholder="Nhập mã số thuế"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Người lập / Đại diện ký tên
            </label>
            <input
              type="text"
              disabled={lockShopProfile}
              value={shop.signerName}
              onChange={(e) => updateField('signerName', e.target.value)}
              placeholder="Nhập tên người lập phiếu"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ghi chú mặc định cuối hóa đơn
            </label>
            <textarea
              rows={2}
              disabled={lockShopProfile}
              value={shop.defaultNote}
              onChange={(e) => updateField('defaultNote', e.target.value)}
              placeholder="Nhập ghi chú mặc định (nếu có)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>
        </div>
      </section>

      {/* Section 2: VietQR Bank Account */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Landmark className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Tài khoản ngân hàng nhận tiền (VietQR)</h2>
            <p className="text-xs text-slate-500">
              Tự động tạo mã QR chuyển khoản điền sẵn số tiền — quét được bằng mọi ứng dụng ngân hàng.
            </p>
          </div>
        </div>

        {lockBankAccount && (
          <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Đã khóa cứng bởi Chủ tiệm — Nhân viên không thể đổi số tài khoản nhận tiền
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Ngân hàng</label>
              <BankSelector
                valueBin={shop.bank.bankBin}
                disabled={lockBankAccount}
                onChange={(bank) => handleBankChange(bank.bin)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Số tài khoản</label>
              <input
                type="text"
                disabled={lockBankAccount}
                value={shop.bank.accountNumber}
                onChange={(e) => updateBankField('accountNumber', e.target.value.replace(/\s+/g, ''))}
                placeholder="Nhập số tài khoản ngân hàng"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên chủ tài khoản
                </label>
                <button
                  type="button"
                  disabled={lockBankAccount}
                  onClick={() =>
                    updateBankField('accountName', normalizeVietnameseUpper(shop.bank.accountName))
                  }
                  className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Viết HOA không dấu
                </button>
              </div>
              <input
                type="text"
                disabled={lockBankAccount}
                value={shop.bank.accountName}
                onChange={(e) => updateBankField('accountName', e.target.value.toUpperCase())}
                placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm uppercase text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          {/* Live VietQR Preview Card */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 text-center lg:col-span-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <QrCode className="h-4 w-4 text-emerald-600" />
              <span>Xem trước mã VietQR thực tế</span>
            </div>

            {qrPreviewUrl ? (
              <>
                <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
                  <img
                    src={qrPreviewUrl}
                    alt="Xem trước VietQR"
                    className="h-36 w-36 object-contain"
                  />
                </div>
                <p className="mt-2 font-mono text-xs font-bold text-slate-900">
                  {shop.bank.bankShortName || findBankByBin(shop.bank.bankBin)?.shortName} ·{' '}
                  {shop.bank.accountNumber}
                </p>
                {shop.bank.accountName && (
                  <p className="text-[11px] font-semibold uppercase text-slate-600">
                    {shop.bank.accountName}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Quét thử bằng app ngân hàng: 100.000 đ · QUET THU QR
                </p>
              </>
            ) : (
              <div className="flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-4 text-slate-400">
                <QrCode className="h-7 w-7" />
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Nhập số tài khoản để xem &amp; quét thử mã VietQR ngay
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Logo & Digital Signature (Pro gated) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ImagePlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Logo thương hiệu &amp; Chữ ký số</h2>
              <p className="text-xs text-slate-500">
                Hiển thị logo và chữ ký riêng trên từng phiếu gửi khách (ảnh dung lượng dưới 500KB).
              </p>
            </div>
          </div>
          {!isPro && (
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade('Gắn Logo & Chữ ký số của shop lên hóa đơn là tính năng gói Pro.')
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
            >
              <Crown className="h-3.5 w-3.5 text-amber-600" />
              <span>Tính năng Pro</span>
            </button>
          )}
        </div>

        <input
          ref={logoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={(e) => handleImageFileChange(e, 'logoDataUrl')}
          className="hidden"
        />
        <input
          ref={signatureInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={(e) => handleImageFileChange(e, 'signatureDataUrl')}
          className="hidden"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Logo card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Logo cửa hàng</span>
              {shop.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => updateField('logoDataUrl', '')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Gỡ ảnh</span>
                </button>
              )}
            </div>

            {shop.logoDataUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-24 w-full items-center justify-center rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={shop.logoDataUrl}
                    alt="Logo cửa hàng"
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleImagePickClick('logo')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Đổi Logo</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleImagePickClick('logo')}
                className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white text-slate-500 transition hover:border-emerald-500 hover:text-emerald-700"
              >
                <ImagePlus className="h-6 w-6" />
                <span className="text-xs font-semibold">
                  {isPro ? 'Chọn ảnh Logo (tối đa 500KB)' : 'Nâng cấp Pro để tải lên Logo'}
                </span>
              </button>
            )}
          </div>

          {/* Signature card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">Chữ ký số / Con dấu</span>
              <div className="flex items-center gap-2">
                {showSignaturePad && (
                  <button
                    type="button"
                    onClick={() => setShowSignaturePad(false)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Đóng khung ký</span>
                  </button>
                )}
                {shop.signatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateField('signatureDataUrl', '')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Gỡ ảnh</span>
                  </button>
                )}
              </div>
            </div>

            {showSignaturePad && isPro ? (
              <div className="space-y-2.5">
                <SignaturePad
                  label="Ký tay chữ ký chủ shop"
                  hint="Dùng chuột hoặc ngón tay ký vào khung bên dưới rồi bấm Lưu chữ ký"
                  initialDataUrl={shop.signatureDataUrl || undefined}
                  height={140}
                  onSave={(dataUrl) => {
                    updateField('signatureDataUrl', dataUrl);
                    setShowSignaturePad(false);
                  }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleImagePickClick('signature')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Tải ảnh lên</span>
                  </button>
                </div>
              </div>
            ) : shop.signatureDataUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-24 w-full items-center justify-center rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={shop.signatureDataUrl}
                    alt="Chữ ký số"
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSignaturePad}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>Ký tay trực tiếp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleImagePickClick('signature')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Tải ảnh lên</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-32 w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center text-slate-500">
                <PenTool className="h-6 w-6 text-slate-400" />
                <span className="text-xs font-medium text-slate-500">
                  {isPro
                    ? 'Ký tay trực tiếp hoặc chọn ảnh chữ ký sẵn có (dưới 500KB)'
                    : 'Nâng cấp Pro để ký tay hoặc tải lên Chữ ký'}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSignaturePad}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>Ký tay trực tiếp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleImagePickClick('signature')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Tải ảnh lên</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {uploadError && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
            {uploadError}
          </p>
        )}
      </section>

      {/* Section 4: Pro Cloud Sync (Google Sign-In) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Đồng bộ giữa Điện thoại &amp; Máy tính
              </h2>
              <p className="text-xs text-slate-500">
                Đăng nhập Google để sao lưu &amp; đồng bộ hóa đơn, danh mục an toàn trên nhiều thiết bị.
              </p>
            </div>
          </div>
          {!isPro && (
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade(
                  'Đăng nhập Google để đồng bộ hóa đơn & danh mục giữa điện thoại và máy tính là tính năng gói Pro.',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
            >
              <Crown className="h-3.5 w-3.5 text-amber-600" />
              <span>Tính năng Pro</span>
            </button>
          )}
        </div>

        {!isPro ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-700">
            <span>
              Đổi điện thoại hay dùng song song máy tính &amp; điện thoại không sợ mất hóa đơn hay danh bạ khách quen.
            </span>
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade(
                  'Đăng nhập Google để đồng bộ đám mây giữa Điện thoại & Máy tính là tính năng của gói Pro (99.000đ trọn đời).',
                )
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              <span>Mở khóa Đồng bộ (Pro)</span>
            </button>
          </div>
        ) : !cloudConfigured ? (
          <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/60 px-4 py-3 text-xs leading-relaxed text-sky-900">
            <p className="font-bold">Đồng bộ Google đang chờ kết nối dự án đám mây</p>
            <p className="mt-1 text-sky-800">
              Dữ liệu Pro hiện vẫn đang được lưu an toàn không giới hạn ngay trên máy bạn. Sau khi gắn cấu hình đăng nhập Google cá nhân, bạn có thể đồng bộ 1 chạm giữa điện thoại và máy tính tại đây.
            </p>
          </div>
        ) : !cloudUser ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Chưa đăng nhập tài khoản đồng bộ</p>
              <p className="mt-0.5">Chỉ tài khoản Google của bạn mới có quyền xem và khôi phục dữ liệu.</p>
            </div>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={onCloudSignIn}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-xs transition hover:border-emerald-400 hover:bg-emerald-50/40 disabled:opacity-50 sm:text-sm"
            >
              <Cloud className="h-4 w-4 text-sky-600" />
              <span>{cloudBusy ? 'Đang kết nối...' : 'Đăng nhập bằng Google'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                {cloudUser.photoURL ? (
                  <img
                    src={cloudUser.photoURL}
                    alt={cloudUser.displayName}
                    className="h-9 w-9 shrink-0 rounded-full border border-emerald-200 object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    {cloudUser.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{cloudUser.displayName}</p>
                  <p className="truncate text-xs text-slate-600">
                    {cloudUser.email}
                    {cloudLastSyncedAt ? ` · Đồng bộ lúc ${cloudLastSyncedAt}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={onCloudSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={onCloudPush}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 sm:px-4 sm:text-sm"
              >
                <CloudUpload className="h-4 w-4 shrink-0" />
                <span>{cloudBusy ? 'Đang đồng bộ...' : 'Đồng bộ lên mây'}</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={onCloudPull}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:px-4 sm:text-sm"
              >
                <CloudDownload className="h-4 w-4 shrink-0" />
                <span>Tải dữ liệu về máy</span>
              </button>
            </div>
          </div>
        )}

        {cloudStatusMessage && (
          <p
            className={`mt-3 rounded-xl px-3.5 py-2 text-xs font-medium ${
              cloudStatusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {cloudStatusMessage.text}
          </p>
        )}
      </section>

      {/* Section 5: Data Backup & Restore */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Kho lưu trữ &amp; Sao lưu dữ liệu</h2>
            <p className="text-xs text-slate-500">
              Lưu lại toàn bộ hóa đơn, danh mục và thông tin cửa hàng về máy để phòng mất dữ liệu hoặc chuyển sang máy khác.
            </p>
          </div>
        </div>

        {/* Storage Tier Status Banner */}
        {isPro ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Kho lưu trữ dung lượng lớn (Pro) đang bật</strong> — lưu không giới hạn hàng
                nghìn hóa đơn, logo &amp; chữ ký ngay trên máy.
              </span>
            </div>
            {storageEstimate && storageEstimate.quotaMb > 0 && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Đang dùng {storageEstimate.usedMb} MB
              </span>
            )}
          </div>
        ) : (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <span>
              <strong>Bộ nhớ cơ bản ({invoiceCount}/{OWNER_CONFIG.freeLimits.maxSavedInvoices} phiếu)</strong> — Nâng cấp Pro để mở rộng lưu trữ không giới hạn hàng GB ngay trên máy.
            </span>
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade(
                  `Bản miễn phí chỉ lưu tối đa ${OWNER_CONFIG.freeLimits.maxSavedInvoices} hóa đơn. Nâng cấp Pro để mở khóa kho lưu trữ dung lượng lớn không giới hạn!`,
                )
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
            >
              <Crown className="h-3 w-3 text-amber-300" />
              <span>Mở không giới hạn</span>
            </button>
          </div>
        )}

        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFileChange}
          className="hidden"
        />

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-slate-800 sm:px-4 sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>Sao lưu dữ liệu</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-50 sm:px-4 sm:text-sm"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>Khôi phục dữ liệu</span>
          </button>
        </div>

        {backupMessage && (
          <p
            className={`mt-3 rounded-xl px-3.5 py-2 text-xs font-medium ${
              backupMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {backupMessage.text}
          </p>
        )}
      </section>
    </div>
  );
}
