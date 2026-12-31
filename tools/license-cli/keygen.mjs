import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nacl from 'tweetnacl';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const privateKeyPath = path.join(__dirname, 'private.key');
const force = process.argv.includes('--force');

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

if (fs.existsSync(privateKeyPath) && !force) {
  const existing = JSON.parse(fs.readFileSync(privateKeyPath, 'utf8'));
  console.log('⚠️  Khóa bí mật đã tồn tại tại:', privateKeyPath);
  console.log('   Nếu muốn tạo lại cặp khóa mới (sẽ làm vô hiệu các key cũ), chạy với cờ --force.');
  console.log('\nPublic Key hiện tại (dán vào src/config/owner.ts):');
  console.log(existing.publicKey);
  process.exit(0);
}

const pair = nacl.sign.keyPair();
const payload = {
  algorithm: 'Ed25519',
  createdAt: new Date().toISOString(),
  publicKey: toBase64Url(pair.publicKey),
  secretKey: toBase64Url(pair.secretKey),
};

fs.writeFileSync(privateKeyPath, JSON.stringify(payload, null, 2), { mode: 0o600 });
console.log('✅ Đã tạo cặp khóa Ed25519 mới!');
console.log('🔒 Private key đã lưu an toàn (gitignored) tại:', privateKeyPath);
console.log('\n📋 Public Key (dán vào OWNER_CONFIG.licensePublicKey trong src/config/owner.ts):');
console.log(payload.publicKey);
