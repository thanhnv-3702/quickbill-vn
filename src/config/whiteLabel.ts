import type { ShopProfile, WhiteLabelConfig } from '../types/invoice';

/**
 * ============================================================================
 * CẤU HÌNH WHITE-LABEL (BẢN BÁN RIÊNG CHO CHỦ TIỆM / ĐỘI THỢ 2–10 NHÂN VIÊN)
 * ============================================================================
 * Trên bản công khai QuickBill VN, `enabled: false`.
 * Khi chốt khách B2B (1.500.000đ – 3.000.000đ), chạy:
 *   npm run whitelabel:setup -- --name "ĐIỆN LẠNH MINH TÂM" --bank 970423 --account 00668814001 --holder "TRAN MINH TAM" --phone "0909 888 777"
 * Lệnh sẽ tự ghi đè file này để build & deploy bản khóa cứng STK riêng cho khách!
 */
export const WHITE_LABEL_CONFIG: WhiteLabelConfig = {
  enabled: false,
  brandName: 'QuickBill VN',
  brandTagline: 'Báo giá, Nghiệm thu & Hóa đơn VietQR trong 30 giây',
  lockBankAccount: false,
  lockShopProfile: false,
  forcePro: false,
  hideUpgradePrompts: false,
};

/**
 * Demo White-Label lock state so shop owners visiting the public site can preview
 * firsthand how bank-account locking protects against staff QR tampering.
 */
export function getEffectiveWhiteLabel(demoLockActive: boolean): WhiteLabelConfig {
  if (WHITE_LABEL_CONFIG.enabled) {
    return WHITE_LABEL_CONFIG;
  }
  if (demoLockActive) {
    return {
      ...WHITE_LABEL_CONFIG,
      enabled: true,
      brandName: 'ĐIỆN LẠNH MINH TÂM (DEMO)',
      brandTagline: 'Bản White-Label — Đã khóa cứng STK Chủ tiệm',
      lockBankAccount: true,
      lockShopProfile: false,
      forcePro: false,
      hideUpgradePrompts: false,
    };
  }
  return WHITE_LABEL_CONFIG;
}

export function applyWhiteLabelShop(
  localShop: ShopProfile,
  wl: WhiteLabelConfig,
): ShopProfile {
  if (!wl.enabled || !wl.lockedShop) {
    return localShop;
  }
  return {
    ...localShop,
    ...(wl.lockShopProfile ? wl.lockedShop : {}),
    bank: wl.lockBankAccount && wl.lockedShop.bank ? wl.lockedShop.bank : localShop.bank,
  };
}
