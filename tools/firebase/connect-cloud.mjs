import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const k = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[k] = true;
      } else {
        out[k] = next;
        i++;
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const projectId = String(args.project || '').trim();
const location = String(args.location || 'asia-southeast1').trim();

if (!projectId) {
  console.log('Cách dùng:');
  console.log('  npm run cloud:connect -- --project <FIREBASE_PROJECT_ID> [--location asia-southeast1]');
  console.log('\nLưu ý: Hãy đăng nhập Firebase CLI bằng Gmail cá nhân trước:');
  console.log('  npx -y firebase-tools@latest login --reauth');
  process.exit(1);
}

function run(cmd) {
  console.log(`\n▶ ${cmd}`);
  return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// 1. Write .firebaserc
fs.writeFileSync(
  path.resolve('.firebaserc'),
  JSON.stringify({ projects: { default: projectId } }, null, 2) + '\n',
);
console.log(`✅ Đã liên kết .firebaserc -> ${projectId}`);

// 2. Ensure Firestore database exists
try {
  run(
    `npx -y firebase-tools@latest firestore:databases:create "(default)" --project ${projectId} --location ${location} --non-interactive`,
  );
  console.log(`✅ Đã khởi tạo Firestore database tại ${location}`);
} catch (err) {
  const msg = String(err?.stderr || err?.message || '');
  if (msg.includes('already exists') || msg.includes('ALREADY_EXISTS')) {
    console.log('ℹ️  Firestore database (default) đã tồn tại, tiếp tục...');
  } else {
    console.warn('⚠️  Không thể tự tạo Firestore database:', msg.trim());
  }
}

// 3. Deploy Firestore rules & indexes
run(`npx -y firebase-tools@latest deploy --only firestore --project ${projectId} --non-interactive`);
console.log('✅ Đã deploy firestore.rules & firestore.indexes.json');

// 4. Find or create Web App and fetch SDK config
let appsJson = JSON.parse(
  run(`npx -y firebase-tools@latest apps:list WEB --project ${projectId} --json --non-interactive`),
);
let webApp = appsJson?.result?.[0];
if (!webApp) {
  const created = JSON.parse(
    run(
      `npx -y firebase-tools@latest apps:create WEB "QuickBill VN Web" --project ${projectId} --json --non-interactive`,
    ),
  );
  webApp = created?.result;
}
if (!webApp?.appId) {
  throw new Error('Không lấy được Web App ID từ Firebase');
}

const sdkConfigRaw = JSON.parse(
  run(
    `npx -y firebase-tools@latest apps:sdkconfig WEB ${webApp.appId} --project ${projectId} --json --non-interactive`,
  ),
);
const cfg = sdkConfigRaw?.result?.sdkConfig;
if (!cfg?.apiKey) {
  throw new Error('Không lấy được cấu hình Firebase Web SDK');
}

const tsSource = `export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? ${JSON.stringify(cfg.apiKey)},
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? ${JSON.stringify(cfg.authDomain)},
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? ${JSON.stringify(cfg.projectId)},
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? ${JSON.stringify(cfg.storageBucket || '')},
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? ${JSON.stringify(cfg.messagingSenderId || '')},
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? ${JSON.stringify(cfg.appId)},
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.authDomain &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.appId,
  );
}
`;

fs.writeFileSync(path.resolve('src/config/firebase.ts'), tsSource);
console.log('✅ Đã ghi cấu hình Firebase Web SDK vào src/config/firebase.ts');
console.log('\n👉 Bước cuối trong Firebase Console (30 giây):');
console.log(`   1. Bật Google Sign-In: https://console.firebase.google.com/project/${projectId}/authentication/providers`);
console.log(`   2. Thêm Authorized domain "thanhnv-3702.github.io": https://console.firebase.google.com/project/${projectId}/authentication/settings`);
console.log('   3. Chạy `npm run build` và push lên GitHub để kích hoạt đồng bộ Google trên web sống!');
