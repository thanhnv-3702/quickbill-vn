import nacl from 'tweetnacl';
import { OWNER_CONFIG } from '../config/owner';
import type { ProLicensePayload } from '../types/invoice';

export interface LicenseVerificationResult {
  valid: boolean;
  payload?: ProLicensePayload;
  reason?: string;
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifies an offline Ed25519-signed Pro license key.
 * Format: QB1.<base64url(jsonPayload)>.<base64url(ed25519Signature)>
 */
export function verifyLicenseKey(
  rawKey: string,
  publicKeyBase64Url: string = OWNER_CONFIG.licensePublicKey,
  nowDate: Date = new Date(),
): LicenseVerificationResult {
  const trimmed = rawKey.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'QB1') {
    return { valid: false, reason: 'Định dạng mã bản quyền không hợp lệ (cần bắt đầu bằng QB1.).' };
  }

  try {
    const payloadBytes = base64UrlToBytes(parts[1]);
    const signatureBytes = base64UrlToBytes(parts[2]);
    const publicKeyBytes = base64UrlToBytes(publicKeyBase64Url);

    if (signatureBytes.length !== nacl.sign.signatureLength) {
      return { valid: false, reason: 'Chữ ký mã bản quyền không đúng độ dài.' };
    }
    if (publicKeyBytes.length !== nacl.sign.publicKeyLength) {
      return { valid: false, reason: 'Cấu hình khóa công khai không hợp lệ.' };
    }

    const verified = nacl.sign.detached.verify(payloadBytes, signatureBytes, publicKeyBytes);
    if (!verified) {
      return { valid: false, reason: 'Mã bản quyền không hợp lệ hoặc đã bị chỉnh sửa.' };
    }

    const decodedText = new TextDecoder().decode(payloadBytes);
    const payload = JSON.parse(decodedText) as ProLicensePayload;

    if (!payload.id || !payload.customer || !payload.plan || !payload.issuedAt) {
      return { valid: false, reason: 'Dữ liệu bên trong mã bản quyền bị thiếu.' };
    }

    if (payload.expiresAt) {
      const todayIso = nowDate.toISOString().slice(0, 10);
      if (todayIso > payload.expiresAt) {
        return { valid: false, reason: `Mã bản quyền đã hết hạn vào ngày ${payload.expiresAt}.` };
      }
    }

    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'Không thể giải mã mã bản quyền. Vui lòng kiểm tra lại.' };
  }
}
