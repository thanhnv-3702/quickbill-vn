import QRCode from 'qrcode';

export interface VietQrInput {
  bankBin: string;
  accountNumber: string;
  amount?: number;
  memo?: string;
}

/**
 * Strip Vietnamese diacritics and non-ASCII chars so every Vietnamese banking app
 * parses the VietQR transfer description cleanly.
 */
export function normalizeQrMemo(input: string, maxLength = 50): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 .\-_/#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLength);
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Standard EMVCo CRC-16/CCITT-FALSE (polynomial 0x1021, init 0xFFFF).
 */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Build a 100% EMVCo / NAPAS 247 compliant VietQR payload string.
 * Works completely offline with zero external API calls and zero CORS issues.
 */
export function buildVietQrPayload(input: VietQrInput): string {
  const bin = input.bankBin.replace(/\D/g, '').trim();
  const account = input.accountNumber.replace(/\s+/g, '').trim();
  if (!bin || !account) {
    return '';
  }

  const roundedAmount =
    typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0
      ? Math.round(input.amount)
      : 0;

  const isDynamic = roundedAmount > 0;

  // Tag 38: Merchant Account Information (NAPAS VietQR)
  // 00 = A000000727 (NAPAS GUID)
  // 01 = Beneficiary Organization (00 = Bank BIN, 01 = Account Number)
  // 02 = QRIBFTTA (Transfer to Account)
  const beneficiary = tlv('00', bin) + tlv('01', account);
  const merchantInfo = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');

  let body = '';
  body += tlv('00', '01'); // Payload Format Indicator
  body += tlv('01', isDynamic ? '12' : '11'); // Dynamic if amount present, else static
  body += tlv('38', merchantInfo);
  body += tlv('53', '704'); // VND (ISO 4217)
  if (isDynamic) {
    body += tlv('54', String(roundedAmount));
  }
  body += tlv('58', 'VN');

  const safeMemo = input.memo ? normalizeQrMemo(input.memo) : '';
  if (safeMemo) {
    const additionalData = tlv('08', safeMemo);
    body += tlv('62', additionalData);
  }

  const crcInput = `${body}6304`;
  return `${crcInput}${crc16Ccitt(crcInput)}`;
}

export async function renderVietQrDataUrl(input: VietQrInput, width = 260): Promise<string> {
  const payload = buildVietQrPayload(input);
  if (!payload) return '';
  return QRCode.toDataURL(payload, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}
