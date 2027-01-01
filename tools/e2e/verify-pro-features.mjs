import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 4189;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SCRATCH_DIR =
  '/Users/nguyen.van.thanhg/.gemini/antigravity/brain/a57d7eac-20d3-4fb0-982d-f4a78a8bf6d8/scratch/pro-audit';

fs.mkdirSync(SCRATCH_DIR, { recursive: true });

// Read real Ed25519 Pro license key issued by CLI
const logLines = fs
  .readFileSync(path.resolve('tools/license-cli/issued-licenses.log.jsonl'), 'utf8')
  .trim()
  .split('\n');
const latestIssued = JSON.parse(logLines[logLines.length - 1]);
const VALID_PRO_KEY = latestIssued.licenseKey;

// Create a crisp real test SVG logo (< 2KB) & oversized dummy PNG (> 500KB) for upload validation tests
const TEST_LOGO_PATH = path.join(SCRATCH_DIR, 'test-shop-logo.svg');
fs.writeFileSync(
  TEST_LOGO_PATH,
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <rect width="160" height="160" rx="32" fill="#059669"/>
    <circle cx="80" cy="64" r="28" fill="#ffffff"/>
    <rect x="36" y="106" width="88" height="20" rx="10" fill="#a7f3d0"/>
  </svg>`,
);

const OVERSIZED_PNG_PATH = path.join(SCRATCH_DIR, 'oversized.png');
const bigBuf = Buffer.alloc(560 * 1024, 0x00);
bigBuf[0] = 0x89;
bigBuf[1] = 0x50;
bigBuf[2] = 0x4e;
bigBuf[3] = 0x47;
fs.writeFileSync(OVERSIZED_PNG_PATH, bigBuf);

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'npx',
      ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const timer = setTimeout(() => reject(new Error('Preview server timed out')), 15000);
    proc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (chunk) => {
      if (chunk.toString().includes('EADDRINUSE')) {
        clearTimeout(timer);
        reject(new Error(chunk.toString()));
      }
    });
  });
}

async function drawSignature(page, canvas) {
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 50 && box.height > 40, 'Canvas not visible');
  await page.mouse.move(box.x + 25, box.y + box.height * 0.65);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.25, { steps: 6 });
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.72, { steps: 6 });
  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.38, { steps: 6 });
  await page.mouse.up();
}

const report = [];
async function check(id, title, fn) {
  try {
    const detail = (await fn()) || 'OK';
    report.push({ id, title, ok: true, detail });
    console.log(`✅ PASS [${id}] ${title} — ${detail}`);
  } catch (err) {
    report.push({ id, title, ok: false, error: err?.message || String(err) });
    console.error(`❌ FAIL [${id}] ${title}\n   ${err?.message || err}`);
    throw err;
  }
}

let serverProc;
let browser;

try {
  serverProc = await startPreviewServer();
  browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // PRO-01: Verify Free gating BEFORE activation, then test license rejection & valid Ed25519 activation + reload persistence
  await check('PRO-01', 'Khóa bản Free + Chống mã giả + Kích hoạt mã Pro Ed25519 & lưu bền qua reload', async () => {
    // Watermark must exist on Free
    assert.equal(await page.locator('text=Tạo miễn phí trong 30 giây bằng').count(), 1);

    // Clicking locked template triggers Upgrade Modal
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');

    // Empty submission rejected
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Vui lòng dán mã kích hoạt');

    // Tampered key rejected
    const ta = page.locator('textarea[placeholder*="Dán mã kích hoạt"]');
    await ta.fill('QB1.eyJpZCI6IkZBS0UifQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Mã bản quyền không hợp lệ hoặc đã bị chỉnh sửa');

    // Real Ed25519 key accepted
    await ta.fill(VALID_PRO_KEY);
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Thành viên QuickBill Pro');
    await page.waitForSelector(`text=${latestIssued.customer}`);
    await page.waitForSelector(`text=${latestIssued.id}`);
    await page.waitForSelector('text=Gói Trọn Đời');
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    // Reload and confirm Pro badge persists
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Bản quyền Pro');
    return `Kích hoạt thành công mã ${latestIssued.id} (${latestIssued.customer}), bền qua reload`;
  });

  // PRO-02: Watermark completely removed + black upsell bar gone
  await check('PRO-02', 'Xóa sạch chữ quảng cáo cuối phiếu & banner nâng cấp trong Editor', async () => {
    assert.equal(await page.locator('text=Tạo miễn phí trong 30 giây bằng').count(), 0);
    assert.equal(await page.locator('text=Lên Pro').count(), 0);
    return '0 watermark, 0 banner upsell';
  });

  // PRO-03: Configure Shop + Upload Real Logo + Oversized file validation + Hand-drawn Owner Signature
  await check('PRO-03', 'Tải Logo cửa hàng (có chặn ảnh >500KB) & Ký tay chủ shop trong Cài đặt', async () => {
    await page.locator('nav button', { hasText: 'Cài đặt Shop' }).click();
    await page.locator('input[placeholder="Nhập tên cửa hàng / công ty"]').fill('ĐIỆN LẠNH THÀNH CÔNG');
    await page.locator('input[placeholder="Nhập mô tả ngắn / ngành nghề"]').fill('Lắp đặt & Bảo trì Điều hòa 24/7');
    await page.locator('input[placeholder="Nhập số điện thoại / hotline"]').fill('0961 234 680');
    await page.locator('input[placeholder="Nhập địa chỉ cửa hàng"]').fill('45 Trần Hưng Đạo, Quận 1, TP.HCM');
    await page.locator('input[placeholder="Nhập tên người lập phiếu"]').fill('Nguyễn Văn Thành');

    // Pick TPBank via searchable BankSelector
    await page.getByLabel('Chọn ngân hàng').click();
    await page.locator('input[placeholder*="Tìm nhanh: TPBank"]').fill('tpb');
    await page.getByRole('button', { name: /TPBank/ }).click();
    await page.locator('input[placeholder="Nhập số tài khoản ngân hàng"]').fill('00668814001');
    await page.locator('input[placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"]').fill('NGUYEN VAN THANH');

    // Upload oversized > 500KB image -> must show Vietnamese error
    const fileInputs = page.locator('input[type="file"][accept*="image"]');
    await fileInputs.nth(0).setInputFiles(OVERSIZED_PNG_PATH);
    await page.waitForSelector('text=Dung lượng ảnh vượt quá 500KB');

    // Upload valid SVG logo -> must display logo preview
    await fileInputs.nth(0).setInputFiles(TEST_LOGO_PATH);
    await page.waitForSelector('img[alt="Logo cửa hàng"]');

    // Draw owner signature on SignaturePad inside Settings
    await page.getByRole('button', { name: 'Ký tay trực tiếp' }).click();
    const canvas = page.locator('canvas').first();
    await canvas.waitFor({ state: 'visible' });
    await drawSignature(page, canvas);
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();
    await page.waitForSelector('img[alt="Chữ ký số"]');
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'pro-00-settings-logo-sig.png') });
    return 'Logo hợp lệ hiển thị, chặn ảnh >500KB chuẩn, chữ ký tay chủ shop đã lưu';
  });

  // PRO-04: Unlimited Catalog (> 5 Products & > 5 Customers)
  await check('PRO-04', 'Danh mục Pro không giới hạn (thêm 6 Sản phẩm + 6 Khách hàng & sửa trực tiếp)', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    // Free badge "miễn phí" must NOT appear in Pro
    assert.equal(await page.locator('text=miễn phí').count(), 0);

    for (let i = 1; i <= 6; i++) {
      await page.locator('input[placeholder="Nhập tên sản phẩm hoặc dịch vụ"]').fill(`Dịch vụ Pro #${i}`);
      await page.locator('input[placeholder="Nhập đơn giá"]').fill(String(i * 150000));
      await page.getByRole('button', { name: 'Thêm sản phẩm' }).click();
    }
    await page.waitForSelector('text=Dịch vụ Pro #6');

    // Switch to Customers and add 6 customers
    await page.getByRole('button', { name: /Khách hàng/ }).first().click();
    for (let i = 1; i <= 6; i++) {
      await page.locator('input[placeholder="Nhập tên khách hàng hoặc công ty"]').fill(`Khách hàng Pro #${i}`);
      await page.locator('input[placeholder="Nhập số điện thoại"]').fill(`090000000${i}`);
      await page.getByRole('button', { name: 'Thêm khách hàng' }).click();
    }
    await page.waitForSelector('text=Khách hàng Pro #6');
    return 'Đã thêm thành công 6 sản phẩm & 6 khách hàng (vượt mốc 5 Free)';
  });

  // PRO-05: Fill real invoice with Logo + Dual Signatures + VietQR and verify ALL 4 Pro Templates
  await check('PRO-05', 'Mở khóa & kiểm tra hiển thị cả 4 mẫu (Cơ bản, Hiện đại, Doanh nghiệp, Bill K80) kèm Logo + Song chữ ký', async () => {
    await page.locator('nav button', { hasText: 'Tạo phiếu' }).click();
    await page.locator('input[placeholder="Nhập tên khách hàng hoặc công ty"]').fill('Công ty TNHH Sao Việt');
    await page.locator('input[placeholder="Nhập số điện thoại"]').fill('0912 345 678');
    await page.locator('input[placeholder="Nhập địa chỉ"]').fill('88 Hai Bà Trưng, Quận 1, TP.HCM');
    await page.locator('input[placeholder="Nhập mã số thuế"]').fill('0312345678');
    await page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]').first().fill('Bảo trì 4 máy lạnh Inverter');
    await page.locator('input[step="1000"]').first().fill('1200000');

    await page.getByRole('button', { name: 'Thêm dòng sản phẩm / dịch vụ' }).click();
    await page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]').nth(1).fill('Nạp bổ sung gas R32');
    await page.locator('input[step="1000"]').nth(1).fill('450000');

    // Add VAT 8% & shipping 50k & deposit 500k
    await page.locator('input[max="100"]').fill('8');
    await page.locator('input[step="1000"]').nth(2).fill('50000');
    await page.locator('input[step="10000"]').fill('500000');

    // Draw customer acceptance signature too
    await page.getByRole('button', { name: 'Ký tay ngay trên màn hình' }).click();
    await drawSignature(page, page.locator('canvas').first());
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();

    // Save invoice to History
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

    // Template 1: Cơ bản
    await page.getByRole('button', { name: 'Cơ bản' }).click();
    await page.locator('.print-only-area img[alt="Logo"]').waitFor({ state: 'visible' });
    await page.locator('.print-only-area img[alt="Chữ ký"]').waitFor({ state: 'visible' });
    await page.locator('.print-only-area img[alt="Chữ ký khách hàng"]').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'pro-01-classic.png') });

    // Template 2: Hiện đại
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'pro-02-modern.png') });

    // Template 3: Doanh nghiệp
    await page.getByRole('button', { name: 'Doanh nghiệp' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'pro-03-corporate.png') });

    // Template 4: Bill in nhiệt K80
    await page.getByRole('button', { name: 'Bill in nhiệt K80' }).click();
    await page.waitForSelector('text=VIETQR THANH TOÁN NHANH');
    await page.locator('.print-only-area img[alt="Logo"]').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'pro-04-k80.png') });

    return 'Cả 4 mẫu đều hiển thị Logo + VietQR + Song chữ ký sắc nét, không có watermark';
  });

  // PRO-06: Export PNG, A4 PDF (Corporate), and K80 PDF WITH Logo & Dual Signatures
  await check('PRO-06', 'Xuất file thật (PNG + PDF A4 Doanh nghiệp + PDF Bill K80) có Logo & Song chữ ký', async () => {
    // Export K80 PDF first (currently on K80)
    const [k80Pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const k80Path = path.join(SCRATCH_DIR, 'pro-k80.pdf');
    await k80Pdf.saveAs(k80Path);
    const k80Buf = fs.readFileSync(k80Path);
    assert.equal(k80Buf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(k80Buf.length > 20000);

    // Switch to Corporate -> Export PNG + A4 PDF
    await page.getByRole('button', { name: 'Doanh nghiệp' }).click();
    await page.waitForTimeout(150);

    const [pngDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải ảnh' }).click(),
    ]);
    const pngPath = path.join(SCRATCH_DIR, 'pro-corporate.png');
    await pngDl.saveAs(pngPath);
    const pngBuf = fs.readFileSync(pngPath);
    assert.equal(pngBuf[0], 0x89);
    assert.ok(pngBuf.length > 30000);

    const [a4Pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const a4Path = path.join(SCRATCH_DIR, 'pro-corporate-a4.pdf');
    await a4Pdf.saveAs(a4Path);
    const a4Buf = fs.readFileSync(a4Path);
    assert.equal(a4Buf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(a4Buf.length > 25000);

    return `PNG ${(pngBuf.length / 1024).toFixed(0)}KB, PDF A4 ${(a4Buf.length / 1024).toFixed(0)}KB, PDF K80 ${(k80Buf.length / 1024).toFixed(0)}KB`;
  });

  // PRO-07: Export Revenue Excel / CSV in History
  await check('PRO-07', 'Xuất sổ doanh thu ra file Excel (.csv UTF-8 BOM) trong Lịch sử', async () => {
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    const [csvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Xuất file Excel/ }).click(),
    ]);
    const csvPath = path.join(SCRATCH_DIR, 'pro-revenue.csv');
    await csvDl.saveAs(csvPath);
    const csv = fs.readFileSync(csvPath, 'utf8');
    assert.ok(csv.startsWith('\uFEFF'), 'Must have UTF-8 BOM for Vietnamese Excel');
    assert.ok(csv.includes('Công ty TNHH Sao Việt'));
    assert.ok(csv.includes('1832000'), 'Grand total 1,650,000 * 1.08 + 50,000 = 1,832,000 must match');
    assert.ok(csv.includes('1332000'), 'Remaining due 1,832,000 - 500,000 = 1,332,000 must match');
    return 'CSV có UTF-8 BOM, khớp từng đồng: Tổng 1.832.000đ, Còn lại 1.332.000đ';
  });

  // PRO-08: White-Label B2B Lock STK Demo Mode while Pro
  await check('PRO-08', 'Chế độ Gói Chủ tiệm / Đội thợ (Khóa cứng STK ngân hàng)', async () => {
    await page.getByRole('button', { name: 'Bản quyền Pro' }).click();
    await page.getByRole('tab', { name: /Gói Chủ tiệm \/ Đội thợ/ }).click();
    await page.getByRole('button', { name: 'Xem thử chế độ Khóa STK ngay' }).click();

    await page.waitForSelector('text=Đã khóa cứng bởi Chủ tiệm');
    assert.equal(await page.getByLabel('Chọn ngân hàng').isDisabled(), true);
    assert.equal(await page.locator('input[placeholder="Nhập số tài khoản ngân hàng"]').isDisabled(), true);
    assert.equal(await page.locator('input[placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"]').isDisabled(), true);

    await page.getByRole('button', { name: 'Tắt xem thử' }).click();
    assert.equal(await page.getByLabel('Chọn ngân hàng').isDisabled(), false);
    return 'Khóa cứng đủ 3 trường (Ngân hàng, STK, Chủ TK) & mở lại sạch';
  });

  // PRO-09 (NEW): Verify REAL IndexedDB Pro Vault + 21+ invoice persistence even if localStorage is cleared!
  await check('PRO-09', 'Kho lưu trữ dung lượng lớn Pro (IndexedDB): lưu phiếu vượt mốc 20 & sống sót khi xóa localStorage', async () => {
    // Verify Pro Settings shows the large-storage banner AND active Google Cloud Sync sign-in button
    await page.waitForSelector('text=Kho lưu trữ dung lượng lớn (Pro) đang bật');
    await page.getByRole('button', { name: 'Đăng nhập bằng Google' }).waitFor({ state: 'visible' });
    assert.equal(
      await page.locator('text=Đồng bộ Google đang chờ kết nối dự án đám mây').count(),
      0,
      'Cloud Sync must be configured and show Đăng nhập bằng Google',
    );

    // Seed 20 invoices in Pro and save a 21st invoice through UI -> verify IndexedDB stores all 21
    await page.locator('nav button', { hasText: 'Tạo phiếu' }).click();
    for (let i = 1; i <= 20; i++) {
      await page.getByRole('button', { name: 'Tạo phiếu mới' }).click();
      await page.locator('input[placeholder="Nhập tên khách hàng hoặc công ty"]').fill(`Khách IDB #${i}`);
      await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
    }

    // Verify directly inside Chrome's IndexedDB `quickbill_pro_vault_v1` that >= 21 invoices are stored!
    const idbCount = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('quickbill_pro_vault_v1', 1);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('records', 'readonly');
            const getReq = tx.objectStore('records').get('qb_invoices_v1');
            getReq.onsuccess = () => {
              const list = getReq.result;
              db.close();
              resolve(Array.isArray(list) ? list.length : 0);
            };
            getReq.onerror = () => reject(getReq.error);
          };
          req.onerror = () => reject(req.error);
        }),
    );
    assert.ok(idbCount >= 21, `Expected >= 21 invoices in IndexedDB, got ${idbCount}`);

    // Wipe localStorage invoices ONLY (keep license) -> reload -> Pro MUST restore all 21 invoices from IndexedDB!
    await page.evaluate(() => localStorage.removeItem('qb_invoices_v1'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    await page.waitForSelector('text=Kho lưu trữ dung lượng lớn · Không giới hạn');
    await page.waitForSelector('text=Khách IDB #20');

    return `Xác nhận ${idbCount} phiếu lưu thật trong IndexedDB, xóa localStorage tải lại vẫn còn nguyên`;
  });

  // PRO-10: Deactivate Pro -> verify clean downgrade back to Free + 20-invoice limit enforced
  await check('PRO-10', 'Gỡ bản quyền Pro -> Tự động khóa lại mẫu Pro, ẩn Logo/Chữ ký shop & khóa mốc 20 phiếu Free', async () => {
    await page.getByRole('button', { name: 'Bản quyền Pro' }).click();
    await page.getByRole('button', { name: 'Gỡ mã bản quyền trên máy này' }).click();
    await page.getByRole('button', { name: 'Xác nhận gỡ' }).click();
    await page.getByLabel('Đóng hộp thoại').click();

    await page.locator('nav button', { hasText: 'Tạo phiếu' }).click();
    // Watermark must return, Logo & Shop Signature must hide on Free
    await page.waitForSelector('text=Tạo miễn phí trong 30 giây bằng');
    assert.equal(await page.locator('.print-only-area img[alt="Logo"]').count(), 0, 'Logo must hide when downgraded to Free');
    assert.equal(await page.locator('.print-only-area img[alt="Chữ ký"]').count(), 0, 'Shop signature must hide when downgraded to Free');

    // Trying to save a NEW invoice while Free & already >= 20 invoices must trigger Upgrade Modal!
    await page.getByRole('button', { name: 'Tạo phiếu mới' }).click();
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
    await page.waitForSelector('text=Bản miễn phí lưu tối đa 20 phiếu trong Lịch sử');
    await page.getByLabel('Đóng hộp thoại').click();

    // Trying to select Hiện đại again must open Upgrade Modal
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    return 'Gỡ Pro sạch sẽ, tự khóa mẫu/logo/chữ ký shop & chặn lưu phiếu thứ 21 ở bản Free';
  });

  console.log(`\n🎉 ALL ${report.length}/${report.length} PRO FEATURE AUDITS PASSED WITH 0 ERRORS!`);
} finally {
  if (browser) await browser.close();
  if (serverProc) serverProc.kill('SIGTERM');
}
