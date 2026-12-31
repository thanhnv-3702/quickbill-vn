export type DocumentType = 'invoice' | 'quote' | 'receipt';

export type PaymentStatus = 'unpaid' | 'paid' | 'partial' | 'draft';

export type InvoiceTemplateId = 'classic' | 'modern' | 'corporate' | 'receipt';

export type DiscountType = 'percent' | 'fixed';

export interface BankAccount {
  bankBin: string;
  bankShortName: string;
  accountNumber: string;
  accountName: string;
}

export interface ShopProfile {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  taxCode: string;
  website: string;
  logoDataUrl: string;
  signatureDataUrl: string;
  signerName: string;
  defaultNote: string;
  bank: BankAccount;
}

export interface InvoiceItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export interface CustomerInfo {
  id?: string;
  name: string;
  phone: string;
  address: string;
  email?: string;
  taxCode?: string;
}

export interface InvoiceRecord {
  id: string;
  code: string;
  docType: DocumentType;
  template: InvoiceTemplateId;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: PaymentStatus;
  customer: CustomerInfo;
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: number;
  taxPercent: number;
  shippingFee: number;
  paidAmount: number;
  note: string;
  qrMemo: string;
  showVietQr: boolean;
  /** Show blank signature area on invoice/receipt for signing on paper after printing */
  showSignatureBlock?: boolean;
  /** Optional customer hand-drawn acceptance signature (PNG DataURL) */
  customerSignatureDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedProduct {
  id: string;
  name: string;
  unit: string;
  unitPrice: number;
  sku?: string;
}

export interface SavedCustomer {
  id: string;
  name: string;
  phone: string;
  address: string;
  email?: string;
  taxCode?: string;
}

export interface ProLicensePayload {
  /** License ID */
  id: string;
  /** Customer name or shop name */
  customer: string;
  /** Plan type: lifetime | yearly | monthly */
  plan: 'lifetime' | 'yearly' | 'monthly';
  /** Issued timestamp YYYY-MM-DD */
  issuedAt: string;
  /** Optional expiry date YYYY-MM-DD (omit for lifetime) */
  expiresAt?: string;
}

export interface ActiveLicense {
  key: string;
  payload: ProLicensePayload;
  activatedAt: string;
}

export interface WhiteLabelConfig {
  /** Bật chế độ White-Label dành cho bản bán riêng cho chủ tiệm (1,5–3 triệu) */
  enabled: boolean;
  /** Tên thương hiệu hiển thị trên thanh tiêu đề */
  brandName: string;
  /** Khẩu hiệu hiển thị dưới tên thương hiệu */
  brandTagline: string;
  /** Khóa cứng thông tin ngân hàng VietQR (nhân viên không thể sửa STK) */
  lockBankAccount: boolean;
  /** Khóa cứng tên/địa chỉ/logo cửa hàng */
  lockShopProfile: boolean;
  /** Mở sẵn toàn bộ tính năng Pro cho toàn đội thợ/nhân viên */
  forcePro: boolean;
  /** Ẩn nút Nâng cấp Pro (dành cho bản White-Label đã thanh toán trọn gói) */
  hideUpgradePrompts: boolean;
  /** Thông tin cửa hàng & STK cố định khi bật White-Label */
  lockedShop?: Partial<ShopProfile>;
  /** Bảng giá dịch vụ nạp sẵn cố định cho nhân viên chọn nhanh */
  presetProducts?: SavedProduct[];
}
