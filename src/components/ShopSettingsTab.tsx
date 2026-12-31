import { type ChangeEvent, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Crown,
  Database,
  Download,
  ImagePlus,
  Landmark,
  PenTool,
  Trash2,
  Upload,
} from 'lucide-react';
import { VIETNAM_BANKS, findBankByBin } from '../data/banks';
import { exportAllDataJson } from '../lib/storage';
import { triggerTextDownload } from '../lib/exportInvoice';
import type { ShopProfile } from '../types/invoice';

export interface ShopSettingsTabProps {
  shop: ShopProfile;
  isPro: boolean;
  onSaveShop: (next: ShopProfile) => void;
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
  onSaveShop,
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

  const updateField = <K extends keyof ShopProfile>(key: K, value: ShopProfile[K]) => {
    onSaveShop({ ...shop, [key]: value });
  };

  const updateBankField = <K extends keyof ShopProfile['bank']>(
    key: K,
    value: ShopProfile['bank'][K],
  ) => {
    onSaveShop({
      ...shop,
      bank: {
        ...shop.bank,
        [key]: value,
      },
    });
  };

  const handleBankChange = (bin: string) => {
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
      setUploadError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP).');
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
    const json = exportAllDataJson();
    const today = new Date().toISOString().slice(0, 10);
    triggerTextDownload(json, `quickbill-backup-${today}.json`, 'application/json;charset=utf-8;');
    setBackupMessage({
      type: 'success',
      text: 'Đã tải xuống tệp sao lưu toàn bộ dữ liệu (Shop, Hóa đơn, Sản phẩm, Khách hàng).',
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
          text: 'Tệp sao lưu JSON không hợp lệ hoặc bị hỏng. Vui lòng kiểm tra lại.',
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
          <span>Mọi thay đổi được tự động lưu ngay lập tức vào trình duyệt của bạn.</span>
        </div>
      </div>

      {/* Section 1: Shop Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên cửa hàng / Công ty
            </label>
            <input
              type="text"
              value={shop.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="CỬA HÀNG MINH ANH STUDIO"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Khẩu hiệu / Mô tả ngắn
            </label>
            <input
              type="text"
              value={shop.tagline}
              onChange={(e) => updateField('tagline', e.target.value)}
              placeholder="Thiết kế & Dịch vụ Chuyên nghiệp"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Số điện thoại / Hotline
            </label>
            <input
              type="text"
              value={shop.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="0909 123 456"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email liên hệ</label>
            <input
              type="email"
              value={shop.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="lienhe@shopcuaban.vn"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Địa chỉ</label>
            <input
              type="text"
              value={shop.address}
              onChange={(e) => updateField('address', e.target.value)}
              placeholder="128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mã số thuế (nếu có)
            </label>
            <input
              type="text"
              value={shop.taxCode}
              onChange={(e) => updateField('taxCode', e.target.value)}
              placeholder="031xxxxxxx"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Người lập / Đại diện ký tên
            </label>
            <input
              type="text"
              value={shop.signerName}
              onChange={(e) => updateField('signerName', e.target.value)}
              placeholder="Nguyễn Minh Anh"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ghi chú mặc định cuối hóa đơn
            </label>
            <textarea
              rows={2}
              value={shop.defaultNote}
              onChange={(e) => updateField('defaultNote', e.target.value)}
              placeholder="Cảm ơn quý khách đã tin tưởng ủng hộ!"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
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
              Tự động sinh mã VietQR chuẩn NAPAS 247 điền sẵn số tiền &amp; nội dung chuyển khoản.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Ngân hàng</label>
            <select
              value={shop.bank.bankBin}
              onChange={(e) => handleBankChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            >
              {VIETNAM_BANKS.map((bank) => (
                <option key={bank.bin} value={bank.bin}>
                  {bank.shortName} ({bank.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Số tài khoản</label>
            <input
              type="text"
              value={shop.bank.accountNumber}
              onChange={(e) => updateBankField('accountNumber', e.target.value.replace(/\s+/g, ''))}
              placeholder="0909123456"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700">
                Tên chủ tài khoản
              </label>
              <button
                type="button"
                onClick={() =>
                  updateBankField('accountName', normalizeVietnameseUpper(shop.bank.accountName))
                }
                className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
              >
                Viết HOA không dấu
              </button>
            </div>
            <input
              type="text"
              value={shop.bank.accountName}
              onChange={(e) => updateBankField('accountName', e.target.value.toUpperCase())}
              placeholder="NGUYEN MINH ANH"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm uppercase text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
            />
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
                Tăng độ uy tín chuyên nghiệp trên từng hóa đơn gửi khách (ảnh PNG/JPG tối đa 500KB).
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
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Chữ ký số / Con dấu</span>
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

            {shop.signatureDataUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-24 w-full items-center justify-center rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={shop.signatureDataUrl}
                    alt="Chữ ký số"
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleImagePickClick('signature')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Đổi chữ ký</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleImagePickClick('signature')}
                className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white text-slate-500 transition hover:border-emerald-500 hover:text-emerald-700"
              >
                <PenTool className="h-6 w-6" />
                <span className="text-xs font-semibold">
                  {isPro ? 'Chọn ảnh Chữ ký PNG (tối đa 500KB)' : 'Nâng cấp Pro để tải lên Chữ ký'}
                </span>
              </button>
            )}
          </div>
        </div>

        {uploadError && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
            {uploadError}
          </p>
        )}
      </section>

      {/* Section 4: Data Backup & Restore */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Sao lưu &amp; Khôi phục dữ liệu</h2>
            <p className="text-xs text-slate-500">
              Xuất toàn bộ hóa đơn, danh mục và cài đặt shop sang tệp JSON để chuyển máy hoặc lưu trữ
              an toàn.
            </p>
          </div>
        </div>

        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFileChange}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>Xuất bản sao lưu (.JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>Nhập tệp sao lưu (.JSON)</span>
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
