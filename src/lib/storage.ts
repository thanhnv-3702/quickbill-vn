import type {
  ActiveLicense,
  InvoiceRecord,
  SavedCustomer,
  SavedProduct,
  ShopProfile,
} from '../types/invoice';
import { idbGet, idbSet } from './idbStorage';
import { calculateInvoiceTotals } from './money';

const KEYS = {
  shop: 'qb_shop_profile_v1',
  invoices: 'qb_invoices_v1',
  products: 'qb_products_v1',
  customers: 'qb_customers_v1',
  license: 'qb_pro_license_v1',
} as const;

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  name: '',
  tagline: '',
  phone: '',
  email: '',
  address: '',
  taxCode: '',
  website: '',
  logoDataUrl: '',
  signatureDataUrl: '',
  signerName: '',
  defaultNote: '',
  bank: {
    bankBin: '970436',
    bankShortName: 'Vietcombank',
    accountNumber: '',
    accountName: '',
  },
};

export function createSampleInvoice(shop: ShopProfile = DEFAULT_SHOP_PROFILE): InvoiceRecord {
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const code = `HD-${today.replace(/-/g, '').slice(2)}-01`;
  return {
    id: `inv_${Date.now()}`,
    code,
    docType: 'invoice',
    template: 'classic',
    issueDate: today,
    dueDate: due,
    status: 'unpaid',
    customer: {
      name: '',
      phone: '',
      address: '',
    },
    items: [
      {
        id: 'item_1',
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
    showSignatureBlock: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export const DEFAULT_PRODUCTS: SavedProduct[] = [];

export const DEFAULT_CUSTOMERS: SavedCustomer[] = [];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

const LEGACY_DEFAULT_NOTE =
  'Cảm ơn quý khách đã tin tưởng ủng hộ! Vui lòng quét mã VietQR bên cạnh để thanh toán nhanh.';

export function loadShopProfile(): ShopProfile {
  const saved = safeRead<Partial<ShopProfile>>(KEYS.shop, {});
  // Auto-clean legacy v1 fake sample shop profile if it was previously cached
  if (
    saved.name === 'CỬA HÀNG MINH ANH STUDIO' &&
    saved.phone === '0909 123 456' &&
    saved.bank?.accountNumber === '0909123456'
  ) {
    saveShopProfile(DEFAULT_SHOP_PROFILE);
    return DEFAULT_SHOP_PROFILE;
  }
  const merged = { ...DEFAULT_SHOP_PROFILE, ...saved };
  if (merged.defaultNote === LEGACY_DEFAULT_NOTE) {
    merged.defaultNote = '';
    saveShopProfile(merged);
  }
  return merged;
}

export function saveShopProfile(shop: ShopProfile): void {
  safeWrite(KEYS.shop, shop);
}

export function loadInvoices(): InvoiceRecord[] {
  return safeRead<InvoiceRecord[]>(KEYS.invoices, []);
}

export function saveInvoices(invoices: InvoiceRecord[]): void {
  safeWrite(KEYS.invoices, invoices);
}

export function loadProducts(): SavedProduct[] {
  return safeRead<SavedProduct[]>(KEYS.products, DEFAULT_PRODUCTS);
}

export function saveProducts(products: SavedProduct[]): void {
  safeWrite(KEYS.products, products);
}

export function loadCustomers(): SavedCustomer[] {
  return safeRead<SavedCustomer[]>(KEYS.customers, DEFAULT_CUSTOMERS);
}

export function saveCustomers(customers: SavedCustomer[]): void {
  safeWrite(KEYS.customers, customers);
}

export function loadActiveLicense(): ActiveLicense | null {
  return safeRead<ActiveLicense | null>(KEYS.license, null);
}

export function saveActiveLicense(license: ActiveLicense | null): void {
  if (!license) {
    localStorage.removeItem(KEYS.license);
  } else {
    safeWrite(KEYS.license, license);
  }
}

export interface PersistedAppData {
  shop: ShopProfile;
  invoices: InvoiceRecord[];
  products: SavedProduct[];
  customers: SavedCustomer[];
}

export async function loadProVaultData(): Promise<Partial<PersistedAppData> | null> {
  const [shop, invoices, products, customers] = await Promise.all([
    idbGet<ShopProfile>(KEYS.shop),
    idbGet<InvoiceRecord[]>(KEYS.invoices),
    idbGet<SavedProduct[]>(KEYS.products),
    idbGet<SavedCustomer[]>(KEYS.customers),
  ]);
  if (!shop && !invoices && !products && !customers) {
    return null;
  }
  return {
    ...(shop ? { shop: { ...DEFAULT_SHOP_PROFILE, ...shop } } : {}),
    ...(Array.isArray(invoices) ? { invoices } : {}),
    ...(Array.isArray(products) ? { products } : {}),
    ...(Array.isArray(customers) ? { customers } : {}),
  };
}

export async function saveProVaultShop(shop: ShopProfile): Promise<void> {
  await idbSet(KEYS.shop, shop);
}

export async function saveProVaultInvoices(invoices: InvoiceRecord[]): Promise<void> {
  await idbSet(KEYS.invoices, invoices);
}

export async function saveProVaultProducts(products: SavedProduct[]): Promise<void> {
  await idbSet(KEYS.products, products);
}

export async function saveProVaultCustomers(customers: SavedCustomer[]): Promise<void> {
  await idbSet(KEYS.customers, customers);
}

export async function syncAllToProVault(data: PersistedAppData): Promise<void> {
  await Promise.all([
    idbSet(KEYS.shop, data.shop),
    idbSet(KEYS.invoices, data.invoices),
    idbSet(KEYS.products, data.products),
    idbSet(KEYS.customers, data.customers),
  ]);
}

export function exportAllDataJson(snapshot?: PersistedAppData): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      shop: snapshot?.shop ?? loadShopProfile(),
      invoices: snapshot?.invoices ?? loadInvoices(),
      products: snapshot?.products ?? loadProducts(),
      customers: snapshot?.customers ?? loadCustomers(),
    },
    null,
    2,
  );
}

export function importAllDataJson(jsonText: string): {
  shop: ShopProfile;
  invoices: InvoiceRecord[];
  products: SavedProduct[];
  customers: SavedCustomer[];
} {
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  const shop = { ...DEFAULT_SHOP_PROFILE, ...((parsed.shop as Partial<ShopProfile>) ?? {}) };
  const invoices = Array.isArray(parsed.invoices) ? (parsed.invoices as InvoiceRecord[]) : [];
  const products = Array.isArray(parsed.products) ? (parsed.products as SavedProduct[]) : [];
  const customers = Array.isArray(parsed.customers) ? (parsed.customers as SavedCustomer[]) : [];

  saveShopProfile(shop);
  saveInvoices(invoices);
  saveProducts(products);
  saveCustomers(customers);

  return { shop, invoices, products, customers };
}

export function exportInvoicesCsv(invoices: InvoiceRecord[]): string {
  const header = [
    'Mã phiếu',
    'Loại',
    'Ngày lập',
    'Khách hàng',
    'SĐT',
    'Trạng thái',
    'Tạm tính',
    'Giảm giá',
    'VAT',
    'Phí ship',
    'Tổng cộng',
    'Đã thanh toán',
    'Còn lại',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = invoices.map((inv) => {
    const t = calculateInvoiceTotals(inv);
    return [
      inv.code,
      inv.docType === 'quote' ? 'Báo giá' : inv.docType === 'receipt' ? 'Biên lai' : 'Hóa đơn',
      inv.issueDate,
      inv.customer.name,
      inv.customer.phone,
      inv.status,
      t.subtotal,
      t.discountAmount,
      t.taxAmount,
      t.shippingFee,
      t.grandTotal,
      t.paidAmount,
      t.remainingDue,
    ]
      .map(escapeCsv)
      .join(',');
  });

  // Prefix UTF-8 BOM so Excel on Windows/Mac displays Vietnamese cleanly
  return `\uFEFF${header.map(escapeCsv).join(',')}\n${rows.join('\n')}`;
}
