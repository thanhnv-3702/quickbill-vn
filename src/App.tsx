import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  FileText,
  History,
  Layers,
  Pencil,
  Printer,
  Save,
  Settings,
  Share2,
} from 'lucide-react';
import { CatalogTab } from './components/CatalogTab';
import { HistoryTab } from './components/HistoryTab';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicePreview } from './components/InvoicePreview';
import { ShopSettingsTab } from './components/ShopSettingsTab';
import { UpgradeModal } from './components/UpgradeModal';
import { OWNER_CONFIG } from './config/owner';
import {
  copyInvoiceImageToClipboard,
  downloadInvoicePdf,
  downloadInvoicePng,
  printInvoiceElement,
  shareInvoicePng,
} from './lib/exportInvoice';
import { verifyLicenseKey } from './lib/license';
import {
  createSampleInvoice,
  importAllDataJson,
  loadActiveLicense,
  loadCustomers,
  loadInvoices,
  loadProducts,
  loadShopProfile,
  saveActiveLicense,
  saveCustomers,
  saveInvoices,
  saveProducts,
  saveShopProfile,
} from './lib/storage';
import type {
  ActiveLicense,
  InvoiceItem,
  InvoiceRecord,
  PaymentStatus,
  SavedCustomer,
  SavedProduct,
  ShopProfile,
} from './types/invoice';

type ActiveTab = 'editor' | 'history' | 'catalog' | 'settings';

function nextInvoiceCode(existing: InvoiceRecord[]): string {
  const today = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const prefix = `HD-${today}-`;
  let maxSeq = 0;
  for (const inv of existing) {
    if (inv.code.startsWith(prefix)) {
      const seq = Number.parseInt(inv.code.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [catalogSection, setCatalogSection] = useState<'products' | 'customers'>('products');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');

  const [shop, setShop] = useState<ShopProfile>(() => loadShopProfile());
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => loadInvoices());
  const [products, setProducts] = useState<SavedProduct[]>(() => loadProducts());
  const [customers, setCustomers] = useState<SavedCustomer[]>(() => loadCustomers());

  const [activeLicense, setActiveLicense] = useState<ActiveLicense | null>(() => {
    const saved = loadActiveLicense();
    if (!saved) return null;
    const check = verifyLicenseKey(saved.key);
    return check.valid ? saved : null;
  });

  const [currentInvoice, setCurrentInvoice] = useState<InvoiceRecord>(() => {
    const existing = loadInvoices();
    if (existing.length > 0) return existing[0];
    return createSampleInvoice(loadShopProfile());
  });

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>(undefined);
  const [busyExport, setBusyExport] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isPro = useMemo(() => {
    if (!activeLicense) return false;
    return verifyLicenseKey(activeLicense.key).valid;
  }, [activeLicense]);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const openUpgrade = (reason?: string) => {
    setUpgradeReason(reason);
    setUpgradeOpen(true);
  };

  const handleSaveShop = (next: ShopProfile) => {
    setShop(next);
    saveShopProfile(next);
  };

  const handleSaveProducts = (next: SavedProduct[]) => {
    setProducts(next);
    saveProducts(next);
  };

  const handleSaveCustomers = (next: SavedCustomer[]) => {
    setCustomers(next);
    saveCustomers(next);
  };

  const handleSaveInvoice = () => {
    const stamped: InvoiceRecord = {
      ...currentInvoice,
      updatedAt: new Date().toISOString(),
    };
    setCurrentInvoice(stamped);
    setInvoices((prev) => {
      const idx = prev.findIndex((i) => i.id === stamped.id);
      const next =
        idx >= 0 ? [stamped, ...prev.filter((i) => i.id !== stamped.id)] : [stamped, ...prev];
      saveInvoices(next);
      return next;
    });
    showToast(`Đã lưu phiếu ${stamped.code} vào Lịch sử`);
  };

  const handleCreateNewInvoice = () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const code = nextInvoiceCode(invoices);
    const fresh: InvoiceRecord = {
      id: `inv_${Date.now()}`,
      code,
      docType: 'invoice',
      template: isPro ? currentInvoice.template : 'classic',
      issueDate: today,
      dueDate: due,
      status: 'unpaid',
      customer: { name: '', phone: '', address: '' },
      items: [
        {
          id: `item_${Date.now()}`,
          name: '',
          unit: 'Cái',
          quantity: 1,
          unitPrice: 0,
        },
      ],
      discountType: 'fixed',
      discountValue: 0,
      taxPercent: 0,
      shippingFee: 0,
      paidAmount: 0,
      note: shop.defaultNote,
      qrMemo: `TT ${code}`,
      showVietQr: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCurrentInvoice(fresh);
    setActiveTab('editor');
    setMobilePane('edit');
    showToast(`Đã tạo phiếu mới ${code}`);
  };

  const handleOpenInvoice = (inv: InvoiceRecord) => {
    setCurrentInvoice(inv);
    setActiveTab('editor');
    setMobilePane('edit');
  };

  const handleDuplicateInvoice = (inv: InvoiceRecord) => {
    const code = nextInvoiceCode(invoices);
    const copy: InvoiceRecord = {
      ...inv,
      id: `inv_${Date.now()}`,
      code,
      issueDate: new Date().toISOString().slice(0, 10),
      status: 'unpaid',
      paidAmount: 0,
      qrMemo: `TT ${code}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCurrentInvoice(copy);
    setActiveTab('editor');
    showToast(`Đã nhân bản thành ${code}`);
  };

  const handleToggleInvoiceStatus = (id: string, status: PaymentStatus) => {
    setInvoices((prev) => {
      const next = prev.map((inv) =>
        inv.id === id ? { ...inv, status, updatedAt: new Date().toISOString() } : inv,
      );
      saveInvoices(next);
      return next;
    });
    if (currentInvoice.id === id) {
      setCurrentInvoice((prev) => ({ ...prev, status }));
    }
    showToast(status === 'paid' ? 'Đã đánh dấu Đã thanh toán' : 'Đã cập nhật trạng thái phiếu');
  };

  const handleDeleteInvoice = (id: string) => {
    setInvoices((prev) => {
      const next = prev.filter((inv) => inv.id !== id);
      saveInvoices(next);
      return next;
    });
    showToast('Đã xóa phiếu khỏi lịch sử');
  };

  const handleImportBackup = (jsonText: string) => {
    const restored = importAllDataJson(jsonText);
    setShop(restored.shop);
    setInvoices(restored.invoices);
    setProducts(restored.products);
    setCustomers(restored.customers);
    if (restored.invoices.length > 0) {
      setCurrentInvoice(restored.invoices[0]);
    }
    showToast(`Đã khôi phục ${restored.invoices.length} hóa đơn & dữ liệu cửa hàng`);
  };

  const ensurePreviewReady = async (): Promise<HTMLDivElement | null> => {
    const el = previewRef.current;
    if (el && el.offsetWidth > 0 && el.offsetHeight > 0) {
      return el;
    }
    setMobilePane('preview');
    await new Promise((r) => setTimeout(r, 220));
    return previewRef.current;
  };

  const handleDownloadPng = async () => {
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      await downloadInvoicePng(el, `${currentInvoice.code || 'hoadon'}.png`);
      showToast('Đã tải ảnh PNG hóa đơn sắc nét!');
    } catch {
      showToast('Không thể xuất ảnh PNG, vui lòng thử lại.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleShareZalo = async () => {
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const result = await shareInvoicePng(
        el,
        `${currentInvoice.code || 'hoadon'}.png`,
        `${OWNER_CONFIG.appName} - ${currentInvoice.code}`,
        `Gửi hóa đơn ${currentInvoice.code} từ ${shop.name}`,
      );
      showToast(
        result === 'shared'
          ? 'Đã mở chia sẻ ảnh hóa đơn!'
          : 'Đã tải ảnh PNG — bạn chỉ cần kéo thả vào Zalo!',
      );
    } catch {
      showToast('Không thể chia sẻ ảnh, vui lòng dùng nút Tải PNG.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleCopyPng = async () => {
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const ok = await copyInvoiceImageToClipboard(el);
      if (ok) {
        showToast('Đã copy ảnh! Dán trực tiếp (Ctrl+V / Cmd+V) vào Zalo ngay.');
      } else {
        await downloadInvoicePng(el, `${currentInvoice.code || 'hoadon'}.png`);
        showToast('Trình duyệt không hỗ trợ copy ảnh — đã tự tải PNG xuống máy.');
      }
    } catch {
      showToast('Không thể copy ảnh, hãy dùng nút Tải PNG.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const isReceipt = isPro && currentInvoice.template === 'receipt';
      await downloadInvoicePdf(el, `${currentInvoice.code || 'hoadon'}.pdf`, isReceipt);
      showToast('Đã xuất file PDF thành công!');
    } catch {
      showToast('Không thể xuất file PDF, vui lòng thử lại.');
    } finally {
      setBusyExport(false);
    }
  };

  const handlePrintDirect = async () => {
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const isReceipt = isPro && currentInvoice.template === 'receipt';
      await printInvoiceElement(el, `QuickBill - ${currentInvoice.code || 'HoaDon'}`, isReceipt);
    } catch {
      window.print();
    } finally {
      setBusyExport(false);
    }
  };

  const handleOpenCatalog = (section: 'products' | 'customers') => {
    setCatalogSection(section);
    setActiveTab('catalog');
  };

  const handleQuickSaveProduct = (item: InvoiceItem) => {
    const trimmed = item.name.trim();
    if (!trimmed) return;
    if (!isPro && products.length >= OWNER_CONFIG.freeLimits.maxSavedProducts) {
      openUpgrade(
        `Bản miễn phí cho phép lưu tối đa ${OWNER_CONFIG.freeLimits.maxSavedProducts} sản phẩm vào Danh mục. Nâng cấp Pro để lưu không giới hạn!`,
      );
      return;
    }
    const already = products.some(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase() && p.unitPrice === item.unitPrice,
    );
    if (already) {
      showToast(`"${trimmed}" đã có sẵn trong Danh mục`);
      return;
    }
    const next: SavedProduct = {
      id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      unit: item.unit || 'Cái',
      unitPrice: item.unitPrice,
    };
    handleSaveProducts([next, ...products]);
    showToast(`Đã lưu "${trimmed}" vào Danh mục sản phẩm`);
  };

  const handleQuickSaveCustomer = () => {
    const trimmed = currentInvoice.customer.name.trim();
    if (!trimmed) return;
    if (!isPro && customers.length >= OWNER_CONFIG.freeLimits.maxSavedCustomers) {
      openUpgrade(
        `Bản miễn phí cho phép lưu tối đa ${OWNER_CONFIG.freeLimits.maxSavedCustomers} khách hàng vào Danh bạ. Nâng cấp Pro để lưu không giới hạn!`,
      );
      return;
    }
    const already = customers.some(
      (c) =>
        c.name.trim().toLowerCase() === trimmed.toLowerCase() &&
        c.phone.trim() === currentInvoice.customer.phone.trim(),
    );
    if (already) {
      showToast(`Khách "${trimmed}" đã có sẵn trong Danh bạ`);
      return;
    }
    const next: SavedCustomer = {
      id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      phone: currentInvoice.customer.phone.trim(),
      address: currentInvoice.customer.address.trim(),
      taxCode: currentInvoice.customer.taxCode?.trim() || undefined,
    };
    handleSaveCustomers([next, ...customers]);
    showToast(`Đã lưu khách "${trimmed}" vào Danh bạ`);
  };

  const handleActivateLicense = (lic: ActiveLicense) => {
    setActiveLicense(lic);
    saveActiveLicense(lic);
    showToast(`Kích hoạt QuickBill Pro thành công cho ${lic.payload.customer}!`);
  };

  const handleDeactivateLicense = () => {
    setActiveLicense(null);
    saveActiveLicense(null);
    showToast('Đã gỡ mã bản quyền khỏi thiết bị này.');
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'editor', label: 'Tạo hóa đơn', icon: <FileText className="h-4 w-4" /> },
    {
      id: 'history',
      label: 'Lịch sử',
      icon: <History className="h-4 w-4" />,
      badge: invoices.length > 0 ? invoices.length : undefined,
    },
    { id: 'catalog', label: 'Danh mục', icon: <Layers className="h-4 w-4" /> },
    { id: 'settings', label: 'Cài đặt Shop', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img src="./icon.svg" alt="QuickBill VN" className="h-9 w-9 rounded-xl shadow-xs" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  {OWNER_CONFIG.appName}
                </span>
                {isPro ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <Crown className="h-3 w-3" />
                    PRO
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    FREE
                  </span>
                )}
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">{OWNER_CONFIG.appTagline}</p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === item.id
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Pro CTA */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openUpgrade()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition ${
                isPro
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Crown className={`h-3.5 w-3.5 ${isPro ? 'text-emerald-600' : 'text-amber-400'}`} />
              <span>{isPro ? 'Bản quyền Pro' : 'Nâng cấp Pro'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Bottom-ish Tab Strip inside Header */}
        <div className="flex items-center justify-around border-t border-slate-100 bg-white px-2 py-1.5 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1 text-[11px] font-semibold ${
                activeTab === item.id ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="print-reset-layout mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        {activeTab === 'editor' && (
          <div>
            {/* Sample shop reminder banner so users don't accidentally send the demo bank account */}
            {shop.bank.accountNumber === '0909123456' && (
              <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                <span>
                  Bạn đang dùng <strong>thông tin cửa hàng &amp; STK mẫu</strong>. Hãy đổi sang ngân
                  hàng của bạn trước khi gửi hóa đơn cho khách!
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1 font-bold text-white hover:bg-amber-700"
                >
                  Đổi STK ngay
                </button>
              </div>
            )}

            {/* Industry Quick Presets */}
            <div className="no-print mb-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Dùng thử mẫu nhanh:</span>
              {(
                [
                  {
                    label: 'Shop Online',
                    docType: 'invoice' as const,
                    customer: { name: 'Chị Nguyễn Lan', phone: '0908 112 233', address: '12 Võ Văn Tần, Q.3, TP.HCM' },
                    items: [
                      { id: 'pr_1', name: 'Áo sơ mi Linen cao cấp (Size M)', unit: 'Cái', quantity: 2, unitPrice: 320000 },
                      { id: 'pr_2', name: 'Quần âu ống đứng màu kem', unit: 'Cái', quantity: 1, unitPrice: 450000 },
                    ],
                    shippingFee: 30000,
                    discountValue: 50000,
                  },
                  {
                    label: 'Freelancer / Agency',
                    docType: 'quote' as const,
                    customer: { name: 'Công ty TNHH Minh Phát', phone: '028 3899 6688', address: 'Tầng 5, 88 Nguyễn Du, Q.1' },
                    items: [
                      { id: 'pr_3', name: 'Thiết kế Landing Page bán hàng chuẩn SEO', unit: 'Trang', quantity: 1, unitPrice: 3500000 },
                      { id: 'pr_4', name: 'Gói 10 banner chạy quảng cáo Facebook/TikTok', unit: 'Gói', quantity: 1, unitPrice: 1200000 },
                    ],
                    shippingFee: 0,
                    discountValue: 0,
                  },
                  {
                    label: 'Thợ Điện Lạnh / Sửa chữa',
                    docType: 'invoice' as const,
                    customer: { name: 'Anh Hoàng Tuấn', phone: '0977 554 433', address: 'Căn hộ B12.04 Vinhomes Grand Park' },
                    items: [
                      { id: 'pr_5', name: 'Vệ sinh & kiểm tra máy lạnh Inverter 1.5HP', unit: 'Máy', quantity: 3, unitPrice: 180000 },
                      { id: 'pr_6', name: 'Nạp bổ sung gas R32 chính hãng', unit: 'Lần', quantity: 1, unitPrice: 350000 },
                    ],
                    shippingFee: 0,
                    discountValue: 40000,
                  },
                  {
                    label: 'Quán Cafe / Bill K80',
                    docType: 'receipt' as const,
                    customer: { name: 'Bàn 05 - Khách tại quán', phone: '', address: '' },
                    items: [
                      { id: 'pr_7', name: 'Cà phê muối đặc biệt (Size L)', unit: 'Ly', quantity: 2, unitPrice: 45000 },
                      { id: 'pr_8', name: 'Trà đào cam sả', unit: 'Ly', quantity: 1, unitPrice: 49000 },
                      { id: 'pr_9', name: 'Bánh Croissant bơ Pháp', unit: 'Cái', quantity: 2, unitPrice: 35000 },
                    ],
                    shippingFee: 0,
                    discountValue: 0,
                  },
                ]
              ).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const code = nextInvoiceCode(invoices);
                    setCurrentInvoice({
                      ...currentInvoice,
                      code,
                      docType: preset.docType,
                      template: preset.label.includes('K80') && isPro ? 'receipt' : currentInvoice.template,
                      customer: preset.customer,
                      items: preset.items,
                      shippingFee: preset.shippingFee,
                      discountType: 'fixed',
                      discountValue: preset.discountValue,
                      qrMemo: `TT ${code}`,
                      updatedAt: new Date().toISOString(),
                    });
                    showToast(`Đã nạp mẫu "${preset.label}"`);
                  }}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Quick Action Toolbar */}
            <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveInvoice}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Save className="h-4 w-4" />
                  Lưu hóa đơn
                </button>
                <button
                  type="button"
                  onClick={handleCreateNewInvoice}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Tạo phiếu mới
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleShareZalo}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-50"
                >
                  <Share2 className="h-4 w-4" />
                  Gửi Zalo / Chia sẻ
                </button>
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleCopyPng}
                  className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:inline-flex"
                >
                  <Copy className="h-4 w-4" />
                  Copy ảnh
                </button>
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Tải PNG
                </button>
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <FileDown className="h-4 w-4" />
                  Tải PDF
                </button>
                <button
                  type="button"
                  onClick={handlePrintDirect}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" />
                  In
                </button>
              </div>
            </div>

            {/* Mobile Pane Switcher */}
            <div className="no-print mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePane('edit')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mobilePane === 'edit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Soạn nội dung
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mobilePane === 'preview' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Xem trước & QR
              </button>
            </div>

            {/* Split Editor + Live Preview */}
            <div className="print-reset-layout grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className={`no-print lg:col-span-5 ${mobilePane === 'preview' ? 'hidden lg:block' : ''}`}>
                <InvoiceEditor
                  invoice={currentInvoice}
                  isPro={isPro}
                  products={products}
                  customers={customers}
                  onChange={setCurrentInvoice}
                  onOpenUpgrade={openUpgrade}
                  onOpenCatalog={handleOpenCatalog}
                  onQuickSaveProduct={handleQuickSaveProduct}
                  onQuickSaveCustomer={handleQuickSaveCustomer}
                />
              </div>

              <div
                className={`print-reset-layout lg:col-span-7 ${
                  mobilePane === 'edit' ? 'hidden lg:block print:!block' : ''
                }`}
              >
                <div className="print-reset-layout lg:sticky lg:top-24">
                  <InvoicePreview
                    invoice={currentInvoice}
                    shop={shop}
                    isPro={isPro}
                    previewRef={previewRef}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryTab
            invoices={invoices}
            isPro={isPro}
            onOpenInvoice={handleOpenInvoice}
            onDuplicateInvoice={handleDuplicateInvoice}
            onToggleStatus={handleToggleInvoiceStatus}
            onDeleteInvoice={handleDeleteInvoice}
            onOpenUpgrade={openUpgrade}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogTab
            key={catalogSection}
            products={products}
            customers={customers}
            isPro={isPro}
            initialSection={catalogSection}
            onSaveProducts={handleSaveProducts}
            onSaveCustomers={handleSaveCustomers}
            onOpenUpgrade={openUpgrade}
          />
        )}

        {activeTab === 'settings' && (
          <ShopSettingsTab
            shop={shop}
            isPro={isPro}
            onSaveShop={handleSaveShop}
            onImportBackup={handleImportBackup}
            onOpenUpgrade={openUpgrade}
          />
        )}
      </main>

      {/* Pro Upgrade & License Modal */}
      <UpgradeModal
        isOpen={upgradeOpen}
        reason={upgradeReason}
        activeLicense={activeLicense}
        onClose={() => setUpgradeOpen(false)}
        onActivateLicense={handleActivateLicense}
        onDeactivateLicense={handleDeactivateLicense}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};

export default App;
