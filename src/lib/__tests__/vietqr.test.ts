import { describe, expect, it } from 'vitest';
import { buildVietQrPayload, crc16Ccitt, normalizeQrMemo } from '../vietqr';

describe('normalizeQrMemo', () => {
  it('strips Vietnamese diacritics including đ and Đ', () => {
    expect(normalizeQrMemo('Thanh toán hóa đơn Đỗ Đức Thịnh')).toBe(
      'Thanh toan hoa don Do Duc Thinh',
    );
    expect(normalizeQrMemo('đăng ký đặt hàng Ắ Ặ Ẩ Ơ Ư Ế')).toBe(
      'dang ky dat hang A A A O U E',
    );
  });

  it('removes unsupported special characters and collapses whitespace', () => {
    expect(normalizeQrMemo('  HD#01   (Gói A) @2026!  /  SP_1-2.3  ')).toBe(
      'HD#01 Goi A 2026 / SP_1-2.3',
    );
  });

  it('respects default and custom maxLength limits', () => {
    const longText = 'A'.repeat(80);
    expect(normalizeQrMemo(longText)).toHaveLength(50);
    expect(normalizeQrMemo('Thanh toán hóa đơn số 123456', 15)).toBe('Thanh toan hoa ');
    expect(normalizeQrMemo('Thanh toán hóa đơn số 123456', 10)).toHaveLength(10);
  });
});

describe('crc16Ccitt', () => {
  it('returns 4-char uppercase hex matching EMVCo CRC-16/CCITT-FALSE', () => {
    const result = crc16Ccitt('123456789');
    expect(result).toBe('29B1');
    expect(result).toMatch(/^[0-9A-F]{4}$/);
  });

  it('always zero-pads output to 4 uppercase hex characters', () => {
    // Verify arbitrary inputs always produce 4-char uppercase hex
    const samples = ['', '0', '0002010102116304', 'hello-vietqr'];
    for (const sample of samples) {
      expect(crc16Ccitt(sample)).toMatch(/^[0-9A-F]{4}$/);
    }
  });
});

describe('buildVietQrPayload', () => {
  it('returns empty string when bankBin or accountNumber is missing/empty', () => {
    expect(buildVietQrPayload({ bankBin: '', accountNumber: '0909123456' })).toBe('');
    expect(buildVietQrPayload({ bankBin: '   ---  ', accountNumber: '0909123456' })).toBe('');
    expect(buildVietQrPayload({ bankBin: '970422', accountNumber: '' })).toBe('');
    expect(buildVietQrPayload({ bankBin: '970422', accountNumber: '   ' })).toBe('');
  });

  it('builds a valid static VietQR payload when amount is omitted or non-positive', () => {
    const payload = buildVietQrPayload({
      bankBin: '970422',
      accountNumber: '0909 123 456',
    });

    expect(payload.startsWith('000201010211')).toBe(true);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('QRIBFTTA');
    expect(payload).toContain('000697042201100909123456');
    expect(payload).toContain('5303704');
    expect(payload).toContain('5802VN');
    // Tag 54 (transaction amount) must not be present between 5303704 and 5802VN
    expect(payload).toContain('53037045802VN');
    // No memo provided -> no tag 62 before 6304
    expect(payload).toContain('5802VN6304');

    const crcTag = payload.slice(-8);
    expect(crcTag).toMatch(/^6304[0-9A-F]{4}$/);
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));

    // Zero or negative amounts should also produce static QR
    expect(
      buildVietQrPayload({ bankBin: '970422', accountNumber: '0909123456', amount: 0 }),
    ).toBe(payload);
    expect(
      buildVietQrPayload({ bankBin: '970422', accountNumber: '0909123456', amount: -50000 }),
    ).toBe(payload);
  });

  it('builds a valid dynamic VietQR payload with amount, memo, and valid CRC', () => {
    const payload = buildVietQrPayload({
      bankBin: '970422',
      accountNumber: '0909123456',
      amount: 150000.4,
      memo: 'Thanh toán ĐH-01!',
    });

    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('QRIBFTTA');
    expect(payload).toContain('5303704');
    // Rounded amount: 150000 (length 06)
    expect(payload).toContain('5406150000');
    expect(payload).toContain('5802VN');

    // Normalized memo: "Thanh toan DH-01" (length 16) -> subtag 0816Thanh toan DH-01 (length 20)
    const expectedSubTag = '0816Thanh toan DH-01';
    expect(payload).toContain(`6220${expectedSubTag}`);

    // Valid trailing CRC-16/CCITT-FALSE tag 6304XXXX
    const trailing = payload.slice(-8);
    expect(trailing).toMatch(/^6304[0-9A-F]{4}$/);
    const expectedCrc = crc16Ccitt(payload.slice(0, -4));
    expect(payload.slice(-4)).toBe(expectedCrc);
  });

  it('omits tag 62 if memo normalizes to empty string', () => {
    const payload = buildVietQrPayload({
      bankBin: '970422',
      accountNumber: '0909123456',
      amount: 50000,
      memo: '!!! @@@',
    });

    expect(payload).toContain('5802VN6304');
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it('builds exact EMVCo/NAPAS VietQR tags and valid CRC16 for TPBank Pro upgrade payload (UT-03)', () => {
    const payload = buildVietQrPayload({
      bankBin: '970423',
      accountNumber: '00668814001',
      amount: 99000,
      memo: 'NANG CAP QUICKBILL PRO',
    });

    expect(payload).toContain('010212');
    expect(payload).toContain('970423');
    expect(payload).toContain('00668814001');
    expect(payload).toContain('0006970423011100668814001');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540599000');
    expect(payload).toContain('5802VN');
    expect(payload).toContain('62260822NANG CAP QUICKBILL PRO');

    const crcTag = payload.slice(-8);
    expect(crcTag).toMatch(/^6304[0-9A-F]{4}$/);
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });
});
