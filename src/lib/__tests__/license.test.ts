import { describe, expect, it } from 'vitest';
import nacl from 'tweetnacl';
import { verifyLicenseKey } from '../license';
import type { ProLicensePayload } from '../../types/invoice';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function signPayload(payload: object, secretKey: Uint8Array): string {
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const signature = nacl.sign.detached(payloadBytes, secretKey);
  return `QB1.${bytesToBase64Url(payloadBytes)}.${bytesToBase64Url(signature)}`;
}

describe('verifyLicenseKey', () => {
  const keyPair = nacl.sign.keyPair();
  const publicKeyBase64Url = bytesToBase64Url(keyPair.publicKey);

  it('accepts a valid lifetime license key', () => {
    const payload: ProLicensePayload = {
      id: 'LIC-LIFE-001',
      customer: 'Minh Anh Studio',
      plan: 'lifetime',
      issuedAt: '2026-01-15',
    };
    const key = signPayload(payload, keyPair.secretKey);

    const result = verifyLicenseKey(key, publicKeyBase64Url, new Date('2030-06-01T00:00:00Z'));

    expect(result.valid).toBe(true);
    expect(result.payload).toEqual(payload);
    expect(result.reason).toBeUndefined();
  });

  it('accepts a valid non-expired yearly license key (including on its exact expiry date)', () => {
    const payload: ProLicensePayload = {
      id: 'LIC-YEAR-002',
      customer: 'Tiệm Bánh Hạnh Phúc',
      plan: 'yearly',
      issuedAt: '2026-01-01',
      expiresAt: '2027-01-01',
    };
    const key = signPayload(payload, keyPair.secretKey);

    const beforeExpiry = verifyLicenseKey(key, publicKeyBase64Url, new Date('2026-06-15T12:00:00Z'));
    expect(beforeExpiry.valid).toBe(true);
    expect(beforeExpiry.payload).toEqual(payload);

    const onExpiryDay = verifyLicenseKey(key, publicKeyBase64Url, new Date('2027-01-01T23:59:59Z'));
    expect(onExpiryDay.valid).toBe(true);
    expect(onExpiryDay.payload).toEqual(payload);
  });

  it('rejects an expired license key based on nowDate', () => {
    const payload: ProLicensePayload = {
      id: 'LIC-EXP-003',
      customer: 'Cửa hàng ABC',
      plan: 'yearly',
      issuedAt: '2025-01-01',
      expiresAt: '2026-01-01',
    };
    const key = signPayload(payload, keyPair.secretKey);

    const result = verifyLicenseKey(key, publicKeyBase64Url, new Date('2026-01-02T00:00:00Z'));

    expect(result.valid).toBe(false);
    expect(result.payload).toBeUndefined();
    expect(result.reason).toContain('2026-01-01');
  });

  it('rejects a license key with a tampered payload', () => {
    const original: ProLicensePayload = {
      id: 'LIC-004',
      customer: 'Khách hàng thật',
      plan: 'yearly',
      issuedAt: '2026-01-01',
      expiresAt: '2026-02-01',
    };
    const validKey = signPayload(original, keyPair.secretKey);
    const [, , signaturePart] = validKey.split('.');

    const tampered: ProLicensePayload = {
      ...original,
      plan: 'lifetime',
      expiresAt: undefined,
    };
    const tamperedPayloadPart = bytesToBase64Url(
      new TextEncoder().encode(JSON.stringify(tampered)),
    );
    const tamperedKey = `QB1.${tamperedPayloadPart}.${signaturePart}`;

    const result = verifyLicenseKey(tamperedKey, publicKeyBase64Url, new Date('2026-01-15T00:00:00Z'));

    expect(result.valid).toBe(false);
    expect(result.payload).toBeUndefined();
    expect(result.reason).toBeTruthy();
  });

  it('rejects a license key signed with a different keypair (wrong public key)', () => {
    const otherKeyPair = nacl.sign.keyPair();
    const payload: ProLicensePayload = {
      id: 'LIC-005',
      customer: 'Another Shop',
      plan: 'lifetime',
      issuedAt: '2026-03-01',
    };
    const keySignedByOther = signPayload(payload, otherKeyPair.secretKey);

    const result = verifyLicenseKey(keySignedByOther, publicKeyBase64Url);

    expect(result.valid).toBe(false);
    expect(result.payload).toBeUndefined();
  });

  it('rejects malformed license keys and invalid payloads', () => {
    expect(verifyLicenseKey('', publicKeyBase64Url).valid).toBe(false);
    expect(verifyLicenseKey('INVALID.abc.def', publicKeyBase64Url).valid).toBe(false);
    expect(verifyLicenseKey('QB1.onlytwo', publicKeyBase64Url).valid).toBe(false);
    expect(verifyLicenseKey('QB1.a.b.c', publicKeyBase64Url).valid).toBe(false);
    expect(verifyLicenseKey('QB1.abc.shortSig', publicKeyBase64Url).valid).toBe(false);
    expect(verifyLicenseKey('QB1.!!!notbase64!!!.!!!', publicKeyBase64Url).valid).toBe(false);

    // Valid signature but missing required fields in payload
    const incompleteKey = signPayload({ id: 'LIC-INC' }, keyPair.secretKey);
    expect(verifyLicenseKey(incompleteKey, publicKeyBase64Url).valid).toBe(false);

    // Invalid public key length
    const validKey = signPayload(
      { id: 'LIC-006', customer: 'Shop', plan: 'lifetime', issuedAt: '2026-01-01' },
      keyPair.secretKey,
    );
    expect(verifyLicenseKey(validKey, bytesToBase64Url(new Uint8Array(8))).valid).toBe(false);
  });
});
