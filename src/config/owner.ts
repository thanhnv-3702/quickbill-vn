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
   * Để trống mặc định để tránh rủi ro khách chuyển nhầm vào STK mẫu.
   * Tra mã BIN ngân hàng trong src/data/banks.ts (VD: VCB=970436, TCB=970407, MB=970422, ACB=970416)
   */
  payment: {
    bankBin: '',
    bankShortName: '',
    accountNumber: '',
    accountName: '',
    zaloPhone: '',
    zaloUrl: '',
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
    maxSavedProducts: 5,
    maxSavedCustomers: 5,
  },
} as const;
