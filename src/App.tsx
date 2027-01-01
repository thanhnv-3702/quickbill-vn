import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronUp,
  Copy,
  Crown,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  FileText,
  History,
  Layers,
  Lock,
  Pencil,
  Printer,
  Save,
  Settings,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { CatalogTab } from './components/CatalogTab';
import { HistoryTab } from './components/HistoryTab';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicePreview } from './components/InvoicePreview';
import { ShopSettingsTab } from './components/ShopSettingsTab';
import { UpgradeModal } from './components/UpgradeModal';
import { isFirebaseConfigured } from './config/firebase';
import { OWNER_CONFIG } from './config/owner';
import { applyWhiteLabelShop, getEffectiveWhiteLabel } from './config/whiteLabel';
import {
  mergeCatalogById,
  mergeInvoicesById,
  pullDataFromCloud,
  pushDataToCloud,
  signInWithGoogleCloud,
  signOutCloud,
  subscribeCloudAuth,
  type CloudUser,
} from './lib/cloudSync';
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
  exportAllDataJson,
  importAllDataJson,
  loadActiveLicense,
  loadCustomers,
  loadInvoices,
  loadProducts,
  loadProVaultData,
  loadShopProfile,
  saveActiveLicense,
  saveCustomers,
  saveInvoices,
  saveProducts,
  saveProVaultCustomers,
  saveProVaultInvoices,
  saveProVaultProducts,
  saveProVaultShop,
  saveShopProfile,
  syncAllToProVault,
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

function nextInvoiceCode(existing: InvoiceRecord[], prefixWord = 'HD'): string {
  const today = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const prefix = `${prefixWord}-${today}-`;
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
  const [mobileExportOpen, setMobileExportOpen] = useState(false);
  const [whiteLabelDemo, setWhiteLabelDemo] = useState(false);

  const whiteLabel = useMemo(() => getEffectiveWhiteLabel(whiteLabelDemo), [whiteLabelDemo]);

  const [rawShop, setRawShop] = useState<ShopProfile>(() => loadShopProfile());
  const shop = useMemo(() => applyWhiteLabelShop(rawShop, whiteLabel), [rawShop, whiteLabel]);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => loadInvoices());
  const [products, setProducts] = useState<SavedProduct[]>(() => {
    const saved = loadProducts();
    if (saved.length === 0 && whiteLabel.presetProducts?.length) {
      return whiteLabel.presetProducts;
    }
    return saved;
  });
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

  const cloudConfigured = isFirebaseConfigured();
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(null);
  const [cloudStatusMessage, setCloudStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);

  const isPro = useMemo(() => {
    if (whiteLabel.forcePro) return true;
    if (!activeLicense) return false;
    return verifyLicenseKey(activeLicense.key).valid;
  }, [activeLicense, whiteLabel.forcePro]);

  // Hydrate or migrate Pro Vault (IndexedDB) when Pro is active
  const hydratedVaultRef = useRef(false);
  useEffect(() => {
    if (!isPro) {
      hydratedVaultRef.current = false;
      return;
    }
    let cancelled = false;
    void loadProVaultData().then((vault) => {
      if (cancelled) return;
      hydratedVaultRef.current = true;
      if (vault) {
        if (vault.shop) setRawShop(vault.shop);
        if (vault.invoices) {
          setInvoices(vault.invoices);
          if (vault.invoices.length > 0) {
            setCurrentInvoice((prev) => {
              const stillEmpty =
                prev.customer.name === '' &&
                prev.items.length === 1 &&
                prev.items[0].name === '' &&
                prev.items[0].unitPrice === 0;
              return stillEmpty ? vault.invoices![0] : prev;
            });
          }
        }
        if (vault.products) setProducts(vault.products);
        if (vault.customers) setCustomers(vault.customers);
      } else {
        // First time upgrading to Pro -> seamlessly migrate existing local data into IndexedDB vault
        void syncAllToProVault({
          shop: rawShop,
          invoices,
          products,
          customers,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isPro]);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!cloudConfigured) return;
    return subscribeCloudAuth((user) => setCloudUser(user));
  }, [cloudConfigured]);

  const formatSyncClock = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  const handleCloudPush = async (silent = false) => {
    if (!cloudUser || !isPro) return;
    if (!silent) {
      setCloudBusy(true);
      setCloudStatusMessage(null);
    }
    try {
      const res = await pushDataToCloud(
        cloudUser.uid,
        { shop: rawShop, invoices, products, customers },
        activeLicense?.key ?? '',
      );
      setCloudLastSyncedAt(formatSyncClock(res.updatedAt));
      if (!silent) {
        setCloudStatusMessage({
          type: 'success',
          text: `Đã đồng bộ thành công ${res.invoiceCount} phiếu (${res.monthCount} tháng) lên đám mây.`,
        });
        showToast('Đã đồng bộ dữ liệu lên đám mây!');
      }
    } catch {
      if (!silent) {
        setCloudStatusMessage({
          type: 'error',
          text: 'Chưa thể đồng bộ lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.',
        });
      }
    } finally {
      if (!silent) setCloudBusy(false);
    }
  };

  const handleCloudPull = async (targetUser: CloudUser | null = cloudUser) => {
    if (!targetUser) return;
    setCloudBusy(true);
    setCloudStatusMessage(null);
    try {
      const remote = await pullDataFromCloud(targetUser.uid);
      if (!remote) {
        setCloudStatusMessage({
          type: 'success',
          text: 'Tài khoản Google này chưa có bản sao lưu trên đám mây. Bấm "Đồng bộ lên mây" để tạo bản đầu tiên.',
        });
        return;
      }

      const mergedInvoices = mergeInvoicesById(invoices, remote.invoices);
      const mergedProducts = mergeCatalogById(products, remote.products);
      const mergedCustomers = mergeCatalogById(customers, remote.customers);
      const mergedShop: ShopProfile = remote.shop?.name ? remote.shop : rawShop;

      setRawShop(mergedShop);
      setInvoices(mergedInvoices);
      setProducts(mergedProducts);
      setCustomers(mergedCustomers);
      saveShopProfile(mergedShop);
      saveInvoices(mergedInvoices);
      saveProducts(mergedProducts);
      saveCustomers(mergedCustomers);
      void syncAllToProVault({
        shop: mergedShop,
        invoices: mergedInvoices,
        products: mergedProducts,
        customers: mergedCustomers,
      });

      if (remote.licenseKey && !activeLicense) {
        const check = verifyLicenseKey(remote.licenseKey);
        if (check.valid && check.payload) {
          const restoredLic: ActiveLicense = {
            key: remote.licenseKey,
            payload: check.payload,
            activatedAt: new Date().toISOString(),
          };
          setActiveLicense(restoredLic);
          saveActiveLicense(restoredLic);
        }
      }

      setCloudLastSyncedAt(formatSyncClock(remote.updatedAt));
      setCloudStatusMessage({
        type: 'success',
        text: `Đã tải & gộp an toàn ${mergedInvoices.length} hóa đơn từ tài khoản Google.`,
      });
      showToast(`Đã đồng bộ ${mergedInvoices.length} hóa đơn từ đám mây!`);
    } catch {
      setCloudStatusMessage({
        type: 'error',
        text: 'Không thể tải dữ liệu từ đám mây. Vui lòng thử lại sau.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSignIn = async () => {
    if (!isPro) {
      openUpgrade('Đăng nhập Google để đồng bộ dữ liệu nhiều thiết bị là tính năng gói Pro.');
      return;
    }
    setCloudBusy(true);
    setCloudStatusMessage(null);
    try {
      const user = await signInWithGoogleCloud();
      setCloudUser(user);
      await handleCloudPull(user);
    } catch {
      setCloudStatusMessage({
        type: 'error',
        text: 'Đăng nhập Google chưa hoàn tất. Vui lòng cho phép cửa sổ bật lên và thử lại.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setCloudBusy(true);
    try {
      await signOutCloud();
      setCloudUser(null);
      setCloudLastSyncedAt(null);
      setCloudStatusMessage(null);
      showToast('Đã đăng xuất tài khoản đồng bộ Google.');
    } finally {
      setCloudBusy(false);
    }
  };

  // Light debounced background cloud auto-sync when signed-in Pro user updates data
  useEffect(() => {
    if (!isPro || !cloudUser || !cloudConfigured) return;
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      void handleCloudPush(true);
    }, 2500);
    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, [isPro, cloudUser, cloudConfigured, invoices, rawShop, products, customers]);

  const openUpgrade = (reason?: string) => {
    if (whiteLabel.hideUpgradePrompts) return;
    setUpgradeReason(reason);
    setUpgradeOpen(true);
  };

  const handleSaveShop = (next: ShopProfile) => {
    const guarded: ShopProfile = {
      ...next,
      bank: whiteLabel.lockBankAccount ? shop.bank : next.bank,
    };
    setRawShop(guarded);
    saveShopProfile(guarded);
    if (isPro) {
      void saveProVaultShop(guarded);
    }
  };

  const handleSaveProducts = (next: SavedProduct[]) => {
    setProducts(next);
    saveProducts(next);
    if (isPro) {
      void saveProVaultProducts(next);
    }
  };

  const handleSaveCustomers = (next: SavedCustomer[]) => {
    setCustomers(next);
    saveCustomers(next);
    if (isPro) {
      void saveProVaultCustomers(next);
    }
  };

  const handleSaveInvoice = () => {
    const existsInHistory = invoices.some((i) => i.id === currentInvoice.id);
    if (!isPro && !existsInHistory && invoices.length >= OWNER_CONFIG.freeLimits.maxSavedInvoices) {
      openUpgrade(
        `Bản miễn phí lưu tối đa ${OWNER_CONFIG.freeLimits.maxSavedInvoices} phiếu trong Lịch sử. Nâng cấp Pro (99.000đ trọn đời) để mở khóa kho lưu trữ dung lượng lớn không giới hạn!`,
      );
      return;
    }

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
      if (isPro) {
        void saveProVaultInvoices(next);
      }
      return next;
    });
    showToast(`Đã lưu phiếu ${stamped.code} vào Lịch sử`);
  };

  const handleCreateNewInvoice = () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const code = nextInvoiceCode(invoices, 'HD');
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
      qrMemo: '',
      showVietQr: true,
      customerSignatureDataUrl: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCurrentInvoice(fresh);
    setActiveTab('editor');
    setMobilePane('edit');
    setMobileExportOpen(false);
    showToast(`Đã tạo phiếu mới ${code}`);
  };

  const handleConvertQuoteToInvoice = (source: InvoiceRecord = currentInvoice) => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const code = nextInvoiceCode(invoices, 'HD');
    const converted: InvoiceRecord = {
      ...source,
      id: `inv_${Date.now()}`,
      code,
      docType: 'invoice',
      issueDate: today,
      dueDate: due,
      status: 'unpaid',
      paidAmount: 0,
      showVietQr: true,
      qrMemo: source.qrMemo || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCurrentInvoice(converted);
    setActiveTab('editor');
    setMobilePane('edit');
    showToast(`Đã chuyển Báo giá thành Hóa đơn ${code}`);
  };

  const handleOpenInvoice = (inv: InvoiceRecord) => {
    setCurrentInvoice(inv);
    setActiveTab('editor');
    setMobilePane('edit');
  };

  const handleDuplicateInvoice = (inv: InvoiceRecord) => {
    const prefix = inv.docType === 'quote' ? 'BG' : 'HD';
    const code = nextInvoiceCode(invoices, prefix);
    const copy: InvoiceRecord = {
      ...inv,
      id: `inv_${Date.now()}`,
      code,
      issueDate: new Date().toISOString().slice(0, 10),
      status: 'unpaid',
      paidAmount: 0,
      qrMemo: inv.qrMemo || '',
      customerSignatureDataUrl: undefined,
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
      if (isPro) {
        void saveProVaultInvoices(next);
      }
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
      if (isPro) {
        void saveProVaultInvoices(next);
      }
      return next;
    });
    showToast('Đã xóa phiếu khỏi lịch sử');
  };

  const handleImportBackup = (jsonText: string) => {
    const restored = importAllDataJson(jsonText);
    setRawShop(restored.shop);
    setInvoices(restored.invoices);
    setProducts(restored.products);
    setCustomers(restored.customers);
    if (isPro) {
      void syncAllToProVault(restored);
    }
    if (restored.invoices.length > 0) {
      setCurrentInvoice(restored.invoices[0]);
    }
    showToast(`Đã khôi phục ${restored.invoices.length} hóa đơn & dữ liệu cửa hàng`);
  };

  const handleExportBackupSnapshot = () =>
    exportAllDataJson({
      shop: rawShop,
      invoices,
      products,
      customers,
    });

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
    setMobileExportOpen(false);
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      await downloadInvoicePng(el, `${currentInvoice.code || 'hoadon'}.png`);
      showToast('Đã tải ảnh hóa đơn sắc nét!');
    } catch {
      showToast('Không thể tải ảnh, vui lòng thử lại.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleShareZalo = async () => {
    setMobileExportOpen(false);
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const result = await shareInvoicePng(
        el,
        `${currentInvoice.code || 'hoadon'}.png`,
        `${whiteLabel.brandName} - ${currentInvoice.code}`,
        `Gửi phiếu ${currentInvoice.code} từ ${shop.name}`,
      );
      showToast(
        result === 'shared'
          ? 'Đã mở chia sẻ ảnh hóa đơn!'
          : 'Đã tải ảnh hóa đơn — bạn chỉ cần gửi vào Zalo!',
      );
    } catch {
      showToast('Không thể chia sẻ ảnh, vui lòng dùng nút Tải ảnh.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleCopyPng = async () => {
    setMobileExportOpen(false);
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const ok = await copyInvoiceImageToClipboard(el);
      if (ok) {
        showToast('Đã copy ảnh! Dán trực tiếp (Ctrl+V / Cmd+V) vào Zalo ngay.');
      } else {
        await downloadInvoicePng(el, `${currentInvoice.code || 'hoadon'}.png`);
        showToast('Máy không hỗ trợ copy trực tiếp — đã tự tải ảnh về máy.');
      }
    } catch {
      showToast('Không thể copy ảnh, hãy dùng nút Tải ảnh.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleDownloadPdf = async () => {
    setMobileExportOpen(false);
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
    setMobileExportOpen(false);
    setBusyExport(true);
    try {
      const el = await ensurePreviewReady();
      if (!el) return;
      const isReceipt = isPro && currentInvoice.template === 'receipt';
      await printInvoiceElement(el, `${whiteLabel.brandName} - ${currentInvoice.code || 'HoaDon'}`, isReceipt);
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

  const handleAddProductToInvoice = (product: SavedProduct) => {
    const nextItem: InvoiceItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: product.name,
      unit: product.unit,
      quantity: 1,
      unitPrice: product.unitPrice,
    };

    setCurrentInvoice((prev) => {
      const isSingleBlank =
        prev.items.length === 1 && prev.items[0].name.trim() === '' && prev.items[0].unitPrice === 0;
      return {
        ...prev,
        items: isSingleBlank ? [nextItem] : [...prev.items, nextItem],
        updatedAt: new Date().toISOString(),
      };
    });
    setActiveTab('editor');
    showToast(`Đã đưa "${product.name}" vào phiếu đang soạn`);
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
    void syncAllToProVault({
      shop: rawShop,
      invoices,
      products,
      customers,
    });
    showToast(`Kích hoạt QuickBill Pro thành công cho ${lic.payload.customer}! Đã bật kho lưu trữ dung lượng lớn.`);
  };

  const handleDeactivateLicense = () => {
    setActiveLicense(null);
    saveActiveLicense(null);
    showToast('Đã gỡ mã bản quyền khỏi thiết bị này.');
  };

  const handleToggleWhiteLabelDemo = () => {
    setWhiteLabelDemo((prev) => {
      const next = !prev;
      if (next) {
        setActiveTab('settings');
        showToast('Đang xem thử chế độ Khóa STK cho Chủ tiệm: không thể sửa số tài khoản!');
      } else {
        showToast('Đã tắt chế độ xem thử Khóa STK.');
      }
      return next;
    });
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'editor', label: 'Tạo phiếu', icon: <FileText className="h-4 w-4" /> },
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
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-16">
      {/* White-Label Live Demo Bar */}
      {whiteLabelDemo && (
        <div className="no-print bg-emerald-700 px-4 py-2 text-xs text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-200" />
              <span>
                Đang xem thử <strong>chế độ Khóa STK cho Chủ tiệm</strong> — Nhân viên không thể sửa
                số tài khoản ngân hàng.
              </span>
            </span>
            <div className="flex items-center gap-2">
              {activeTab !== 'settings' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="rounded-lg bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25"
                >
                  Xem ô STK bị khóa
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleWhiteLabelDemo}
                className="rounded-lg bg-white px-2.5 py-1 font-bold text-emerald-800 hover:bg-emerald-50"
              >
                Tắt xem thử
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src="./icon.svg" alt={whiteLabel.brandName} className="h-9 w-9 shrink-0 rounded-xl shadow-xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                  {whiteLabel.brandName}
                </span>
                {whiteLabel.lockBankAccount ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <Lock className="h-2.5 w-2.5" />
                    KHÓA STK
                  </span>
                ) : isPro ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <Crown className="h-3 w-3" />
                    PRO
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    FREE
                  </span>
                )}
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">{whiteLabel.brandTagline}</p>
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

          {/* Pro / White-Label CTA */}
          {!whiteLabel.hideUpgradePrompts && (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => openUpgrade()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-xs transition sm:px-3.5 ${
                  isPro
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Crown className={`h-3.5 w-3.5 ${isPro ? 'text-emerald-600' : 'text-amber-400'}`} />
                <span>{isPro ? 'Bản quyền Pro' : 'Nâng cấp Pro'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile Tab Strip */}
        <div className="flex items-center justify-around border-t border-slate-100 bg-white px-2 py-1 md:hidden">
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
      <main className="print-reset-layout mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-5">
        {activeTab === 'editor' && (
          <div>
            {/* Compact setup bank reminder banner when no STK configured yet */}
            {!whiteLabel.lockBankAccount && !shop.bank.accountNumber.trim() && (
              <div className="no-print mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 sm:mb-4 sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-xs">
                <span>
                  Chưa có <strong>số tài khoản ngân hàng</strong> — thiết lập 1 lần để tự động tạo mã VietQR trên phiếu.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 font-bold text-white hover:bg-amber-700 sm:px-3"
                >
                  Cài đặt STK
                </button>
              </div>
            )}

            {/* Desktop Quick Action Toolbar (hidden on mobile; replaced by thumb-friendly Sticky Bottom Bar) */}
            <div className="no-print mb-5 hidden flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs lg:flex">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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
                  Tải ảnh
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
            <div className="no-print mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/75 p-1 lg:hidden">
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
                Xem trước &amp; QR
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
                  onConvertQuoteToInvoice={() => handleConvertQuoteToInvoice(currentInvoice)}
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

            {/* Mobile Sticky Bottom Action Bar (1-hand thumb ergonomics) */}
            <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden">
              {mobileExportOpen && (
                <div className="mb-2.5 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 shadow-sm">
                  <button
                    type="button"
                    disabled={busyExport}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800"
                  >
                    <FileDown className="h-4 w-4" />
                    Tải PDF
                  </button>
                  <button
                    type="button"
                    disabled={busyExport}
                    onClick={handleDownloadPng}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"
                  >
                    <Download className="h-4 w-4" />
                    Tải ảnh
                  </button>
                  <button
                    type="button"
                    disabled={busyExport}
                    onClick={handlePrintDirect}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"
                  >
                    <Printer className="h-4 w-4" />
                    In
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateNewInvoice}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    Tạo phiếu mới
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleSaveInvoice}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs active:bg-emerald-700"
                >
                  <Save className="h-4 w-4" />
                  Lưu
                </button>
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleShareZalo}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs active:bg-sky-700 disabled:opacity-50"
                >
                  <Share2 className="h-4 w-4" />
                  Gửi Zalo
                </button>
                <button
                  type="button"
                  onClick={() => setMobileExportOpen((prev) => !prev)}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    mobileExportOpen
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span>Xuất / In</span>
                  <ChevronUp
                    className={`h-4 w-4 transition-transform ${mobileExportOpen ? 'rotate-180' : ''}`}
                  />
                </button>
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
            onConvertQuoteToInvoice={handleConvertQuoteToInvoice}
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
            onAddProductToInvoice={handleAddProductToInvoice}
          />
        )}

        {activeTab === 'settings' && (
          <ShopSettingsTab
            shop={shop}
            isPro={isPro}
            invoiceCount={invoices.length}
            lockBankAccount={whiteLabel.lockBankAccount}
            lockShopProfile={whiteLabel.lockShopProfile}
            cloudConfigured={cloudConfigured}
            cloudUser={cloudUser}
            cloudBusy={cloudBusy}
            cloudLastSyncedAt={cloudLastSyncedAt}
            cloudStatusMessage={cloudStatusMessage}
            onCloudSignIn={handleCloudSignIn}
            onCloudSignOut={handleCloudSignOut}
            onCloudPush={() => void handleCloudPush(false)}
            onCloudPull={() => void handleCloudPull()}
            onSaveShop={handleSaveShop}
            onExportBackup={handleExportBackupSnapshot}
            onImportBackup={handleImportBackup}
            onOpenUpgrade={openUpgrade}
          />
        )}
      </main>

      {/* Pro Upgrade & White-Label Modal */}
      <UpgradeModal
        isOpen={upgradeOpen}
        reason={upgradeReason}
        activeLicense={activeLicense}
        whiteLabelDemoActive={whiteLabelDemo}
        onToggleWhiteLabelDemo={handleToggleWhiteLabelDemo}
        onClose={() => setUpgradeOpen(false)}
        onActivateLicense={handleActivateLicense}
        onDeactivateLicense={handleDeactivateLicense}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-lg lg:bottom-4">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};

export default App;
