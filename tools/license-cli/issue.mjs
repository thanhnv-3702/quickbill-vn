import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import nacl from 'tweetnacl';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const privateKeyPath = path.join(__dirname, 'private.key');
const logPath = path.join(__dirname, 'issued-licenses.log.jsonl');

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return new Uint8Array(Buffer.from(normalized + '='.repeat(padLen), 'base64'));
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

if (!fs.existsSync(privateKeyPath)) {
  console.error('❌ Chưa có private.key. Hãy chạy `npm run license:keygen` trước.');
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const customer = String(args.customer || args.name || '').trim();
const plan = String(args.plan || 'lifetime').trim();
const days = args.days ? Number(args.days) : undefined;

if (!customer) {
  console.log('Cách dùng:');
  console.log('  npm run license:create -- --customer "Shop Minh Anh" --plan lifetime');
  console.log('  npm run license:create -- --customer "Anh Tuan 0909123456" --plan yearly --days 365');
  process.exit(1);
}

if (!['lifetime', 'yearly', 'monthly'].includes(plan)) {
  console.error('❌ --plan phải là một trong: lifetime | yearly | monthly');
  process.exit(1);
}

const keyFile = JSON.parse(fs.readFileSync(privateKeyPath, 'utf8'));
const secretKey = fromBase64Url(keyFile.secretKey);

const now = new Date();
const issuedAt = now.toISOString().slice(0, 10);
let expiresAt;
if (plan === 'monthly') {
  expiresAt = new Date(now.getTime() + (days || 31) * 86400000).toISOString().slice(0, 10);
} else if (plan === 'yearly') {
  expiresAt = new Date(now.getTime() + (days || 365) * 86400000).toISOString().slice(0, 10);
} else if (days) {
  expiresAt = new Date(now.getTime() + days * 86400000).toISOString().slice(0, 10);
}

const payload = {
  id: `QB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
  customer,
  plan,
  issuedAt,
  ...(expiresAt ? { expiresAt } : {}),
};

const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
const signature = nacl.sign.detached(payloadBytes, secretKey);
const licenseKey = `QB1.${toBase64Url(payloadBytes)}.${toBase64Url(signature)}`;

fs.appendFileSync(
  logPath,
  JSON.stringify({ ...payload, licenseKey, createdAt: now.toISOString() }) + '\n',
);

console.log('\n🎉 TẠO MÃ BẢN QUYỀN QUICKBILL PRO THÀNH CÔNG!\n');
console.log('Khách hàng :', payload.customer);
console.log('Gói        :', payload.plan);
console.log('Mã đơn     :', payload.id);
console.log('Ngày cấp   :', payload.issuedAt);
if (payload.expiresAt) console.log('Hết hạn    :', payload.expiresAt);
console.log('\n👇 Copy đoạn tin nhắn dưới đây gửi cho khách qua Zalo:\n');
console.log('------------------------------------------------------------');
console.log(`Cảm ơn ${payload.customer} đã nâng cấp QuickBill Pro!`);
console.log(`Mã kích hoạt của bạn (${payload.plan === 'lifetime' ? 'Trọn đời' : payload.plan}):`);
console.log(licenseKey);
console.log('\nHướng dẫn: Mở QuickBill -> Chọn "Nâng cấp Pro" -> Dán mã vào ô "Nhập mã kích hoạt" -> Bấm Kích hoạt.');
console.log('------------------------------------------------------------\n');
