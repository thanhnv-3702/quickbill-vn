/**
 * ============================================================================
 * CẤU HÌNH CHỦ SỞ HỮU (NHẬN TIỀN TRỰC TIẾP QUA VIETQR)
 * ============================================================================
 * Chỉ cần điền thông tin ngân hàng & Zalo của bạn vào đây rồi đẩy lên GitHub,
 * hệ thống CI/CD tự động build & cập nhật web công khai trong ~30 giây.
 */
export const OWNER_CONFIG = {
  appName: 'QuickBill VN',
  appDomain: 'thanhnv-3702.github.io/quickbill-vn',
  appTagline: 'Tạo Hóa đơn & Báo giá kèm VietQR trong 30 giây',

  /** Khóa công khai Ed25519 tương ứng với tools/license-cli/private.key */
  licensePublicKey: 'iGNG7Ijc8jMXD47bGFm98ClOKIj0u8ykcqwrBX-fsrc',

  /**
   * THÔNG TIN NHẬN TIỀN NÂNG CẤP PRO (VietQR hiển thị trong màn Nâng cấp Pro)
   * Tra mã BIN ngân hàng trong src/data/banks.ts (TPBank = 970423)
   */
  payment: {
    bankBin: '970423',
    bankShortName: 'TPBank',
    accountNumber: '00668814001',
    accountName: 'NGUYEN VAN THANH',
    zaloPhone: '0961 234 680',
    zaloUrl: 'https://zalo.me/0961234680',
  },

  /** Bảng giá bán gói Pro (VNĐ) */
  pricing: {
    lifetimeOriginal: 299000,
    lifetimeSale: 99000,
    lifetimeLabel: 'Ưu đãi mở bán — Trả 1 lần dùng trọn đời',
    yearlyPrice: 149000,
    whiteLabelPrice: 1990000,
  },

  /** Giới hạn bản Miễn phí để thúc đẩy nâng cấp Pro tự nhiên */
  freeLimits: {
    maxSavedInvoices: 20,
    maxSavedProducts: 5,
    maxSavedCustomers: 5,
  },
} as const;
