import type {
  ActiveLicense,
  InvoiceRecord,
  SavedCustomer,
  SavedProduct,
  ShopProfile,
} from '../types/invoice';
import { calculateInvoiceTotals } from './money';

const KEYS = {
  shop: 'qb_shop_profile_v1',
  invoices: 'qb_invoices_v1',
  products: 'qb_products_v1',
  customers: 'qb_customers_v1',
  license: 'qb_pro_license_v1',
} as const;

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  name: 'CỬA HÀNG MINH ANH STUDIO',
  tagline: 'Thiết kế & Dịch vụ Chuyên nghiệp',
  phone: '0909 123 456',
  email: 'lienhe@minhanhstudio.vn',
  address: '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
  taxCode: '',
  website: '',
  logoDataUrl: '',
  signatureDataUrl: '',
  signerName: 'Nguyễn Minh Anh',
  defaultNote: 'Cảm ơn quý khách đã tin tưởng ủng hộ! Vui lòng quét mã VietQR bên cạnh để thanh toán nhanh.',
  bank: {
    bankBin: '970422',
    bankShortName: 'MBBank',
    accountNumber: '0909123456',
    accountName: 'NGUYEN MINH ANH',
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
      name: 'Chị Trần Thu Hà',
      phone: '0912 888 999',
      address: '45 Lê Lợi, Quận 1, TP. HCM',
    },
    items: [
      {
        id: 'item_1',
        name: 'Gói thiết kế Bộ nhận diện & Banner quảng cáo',
        unit: 'Gói',
        quantity: 1,
        unitPrice: 1200000,
      },
      {
        id: 'item_2',
        name: 'Chỉnh sửa ảnh sản phẩm cao cấp (10 tấm)',
        unit: 'Bộ',
        quantity: 2,
        unitPrice: 250000,
      },
    ],
    discountType: 'fixed',
    discountValue: 100000,
    taxPercent: 0,
    shippingFee: 0,
    paidAmount: 0,
    note: shop.defaultNote,
    qrMemo: `TT ${code}`,
    showVietQr: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export const DEFAULT_PRODUCTS: SavedProduct[] = [
  { id: 'p1', name: 'Thiết kế Logo & Nhận diện cơ bản', unit: 'Gói', unitPrice: 1500000, sku: 'TK-01' },
  { id: 'p2', name: 'Dịch vụ bảo trì / vệ sinh máy lạnh', unit: 'Máy', unitPrice: 200000, sku: 'DV-02' },
  { id: 'p3', name: 'Áo thun Cotton 250gsm cao cấp', unit: 'Cái', unitPrice: 249000, sku: 'SP-03' },
];

export const DEFAULT_CUSTOMERS: SavedCustomer[] = [
  {
    id: 'c1',
    name: 'Chị Trần Thu Hà',
    phone: '0912 888 999',
    address: '45 Lê Lợi, Quận 1, TP. HCM',
  },
  {
    id: 'c2',
    name: 'Anh Lê Hoàng Nam',
    phone: '0987 654 321',
    address: '210 Cầu Giấy, Hà Nội',
  },
];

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

export function loadShopProfile(): ShopProfile {
  return { ...DEFAULT_SHOP_PROFILE, ...safeRead<Partial<ShopProfile>>(KEYS.shop, {}) };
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

export function exportAllDataJson(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      shop: loadShopProfile(),
      invoices: loadInvoices(),
      products: loadProducts(),
      customers: loadCustomers(),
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
