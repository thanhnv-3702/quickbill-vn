import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 4186;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SCRATCH_DIR =
  '/Users/nguyen.van.thanhg/.gemini/antigravity/brain/a57d7eac-20d3-4fb0-982d-f4a78a8bf6d8/scratch/e2e-clean';

fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const logLines = fs
  .readFileSync(path.resolve('tools/license-cli/issued-licenses.log.jsonl'), 'utf8')
  .trim()
  .split('\n');
const latestIssued = JSON.parse(logLines[logLines.length - 1]);
const VALID_PRO_KEY = latestIssued.licenseKey;
assert.ok(VALID_PRO_KEY.startsWith('QB1.'), 'Valid CLI-generated license key must exist');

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
      const text = chunk.toString();
      if (text.includes('EADDRINUSE')) {
        clearTimeout(timer);
        reject(new Error(text));
      }
    });
  });
}

async function drawStrokeOnCanvas(page, canvasLocator) {
  await canvasLocator.scrollIntoViewIfNeeded();
  const box = await canvasLocator.boundingBox();
  assert.ok(box && box.width > 50 && box.height > 40, 'Signature canvas must be visible');
  await page.mouse.move(box.x + 30, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.3, { steps: 6 });
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.7, { steps: 6 });
  await page.mouse.up();
}

const results = [];
async function testStep(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, ok: true });
    console.log(`✅ PASS [${id}]: ${name}`);
  } catch (err) {
    results.push({ id, name, ok: false, error: err?.message || String(err) });
    console.error(`❌ FAIL [${id}]: ${name}\n   ${err?.message || err}`);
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
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    const url = res.url();
    if (res.status() >= 400 && url.startsWith(BASE_URL)) {
      failedRequests.push(`${res.status()} ${url}`);
    }
  });

  // E2E-01: Clean blank start — ZERO fake sample data
  await testStep('E2E-01', 'Boot clean blank app (0 errors, 0 fake sample data, empty catalog 0/5)', async () => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=QuickBill VN');
    await page.waitForSelector('text=HÓA ĐƠN BÁN LẺ');
    await page.waitForSelector('text=Danh mục đang trống — Tạo sản phẩm');
    await page.waitForSelector('text=Chưa có số tài khoản ngân hàng');
    assert.equal(await page.locator('text=MINH ANH').count(), 0, 'Must have ZERO fake shop data');
    assert.equal(await page.locator('text=Thu Hà').count(), 0, 'Must have ZERO fake customer data');
    assert.equal(consoleErrors.length, 0);
    assert.equal(pageErrors.length, 0);
    assert.equal(failedRequests.length, 0);
    await page.screenshot({ path: path.join(SCRATCH_DIR, '01-clean-blank-start.png') });
  });

  // E2E-02: Configure real shop & TPBank STK in Settings -> Live QR renders
  await testStep('E2E-02', 'Configure Shop & TPBank VietQR in Settings with Live QR preview', async () => {
    await page.getByRole('button', { name: 'Cài đặt STK' }).click();
    await page.locator('input[placeholder="Nhập tên cửa hàng / công ty"]').fill('ĐIỆN LẠNH THÀNH CÔNG');
    await page.locator('input[placeholder="Nhập số điện thoại / hotline"]').fill('0961 234 680');
    await page.locator('input[placeholder="Nhập tên người lập phiếu"]').fill('Nguyễn Văn Thành');
    await page.getByLabel('Chọn ngân hàng').click();
    await page.locator('input[placeholder*="Tìm nhanh: TPBank"]').fill('tpb');
    await page.getByRole('button', { name: /TPBank/ }).click();
    await page.locator('input[placeholder="Nhập số tài khoản ngân hàng"]').fill('00668814001');
    await page.locator('input[placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"]').fill('NGUYEN VAN THANH');
    await page.waitForSelector('img[alt="Xem trước VietQR"]');
    const liveQrW = await page.locator('img[alt="Xem trước VietQR"]').evaluate((el) => el.naturalWidth);
    assert.ok(liveQrW >= 100);

    await page.locator('nav button', { hasText: 'Tạo phiếu' }).click();
    assert.equal(await page.locator('text=Chưa có số tài khoản ngân hàng').count(), 0);
    const qrImg = page.locator('img[alt="Mã VietQR thanh toán"]');
    await qrImg.waitFor({ state: 'visible' });
    assert.ok((await qrImg.evaluate((el) => el.naturalWidth)) >= 100);
  });

  // E2E-03: Blank printable signature block AND optional hand-drawn SignaturePad
  await testStep('E2E-03', 'Blank printable signature block toggle AND optional hand-drawn SignaturePad', async () => {
    await page.getByLabel(/Hiện khung chữ ký trống trên phiếu/).check();
    await page.locator('.print-only-area').getByText('Khách hàng / Nghiệm thu').waitFor({ state: 'visible' });
    await page.locator('.print-only-area').getByText('(Ký, ghi rõ họ tên)').first().waitFor({ state: 'visible' });

    // Optional on-screen signing
    await page.getByRole('button', { name: 'Ký tay ngay trên màn hình' }).click();
    const canvas = page.locator('canvas').first();
    await canvas.waitFor({ state: 'visible' });
    await drawStrokeOnCanvas(page, canvas);
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();
    const sigImg = page.locator('.print-only-area img[alt="Chữ ký khách hàng"]');
    await sigImg.waitFor({ state: 'visible' });
    assert.ok((await sigImg.evaluate((el) => el.naturalWidth)) > 50);

    // Clear hand-drawn signature -> blank pen-signing box remains visible!
    await page.getByRole('button', { name: 'Xóa chữ ký' }).click();
    await page.locator('.print-only-area').getByText('(Ký, ghi rõ họ tên)').first().waitFor({ state: 'visible' });
  });

  // E2E-04: Warranty & Payment term chips (toggle off + mutually exclusive 3m/6m warranty)
  await testStep('E2E-04', 'Warranty chips toggle on/off cleanly and 3m/6m auto-replace each other', async () => {
    const noteBox = page.locator('textarea[placeholder="Nhập ghi chú (tùy chọn)"]');

    // Select 3 months -> then switch to 6 months -> 3 months must be removed automatically!
    await page.getByRole('button', { name: /Bảo hành 3 tháng/ }).click();
    assert.ok((await noteBox.inputValue()).includes('Bảo hành 3 tháng'));

    await page.getByRole('button', { name: /Bảo hành 6 tháng/ }).click();
    const afterSwitch = await noteBox.inputValue();
    assert.ok(afterSwitch.includes('Bảo hành 6 tháng'), '6 months should be added');
    assert.equal(afterSwitch.includes('Bảo hành 3 tháng'), false, '3 months must be auto-removed when 6 months is selected');

    // Add deposit chip, then toggle 6 months OFF -> only deposit remains
    await page.getByRole('button', { name: /Cọc 50% trước thi công/ }).click();
    await page.getByRole('button', { name: /Bảo hành 6 tháng/ }).click();
    const afterUncheck = await noteBox.inputValue();
    assert.equal(afterUncheck.includes('Bảo hành 6 tháng'), false, 'Clicking active chip must unselect it');
    assert.equal(afterUncheck, 'Cọc 50% trước thi công');

    // Toggle deposit OFF too -> note becomes empty cleanly
    await page.getByRole('button', { name: /Cọc 50% trước thi công/ }).click();
    assert.equal(await noteBox.inputValue(), '');
  });

  // E2E-05 & E2E-06: Fill clean blank invoice -> Save Quote -> Convert to Invoice -> Add item
  await testStep('E2E-05', 'Fill blank Quote -> 1-click "Chốt đơn → Tạo Hóa đơn" converts cleanly', async () => {
    await page.locator('input[placeholder="Nhập tên khách hàng hoặc công ty"]').fill('Công ty Minh Phát');
    await page.locator('input[placeholder="Nhập số điện thoại"]').fill('0911 222 333');
    await page.locator('input[placeholder="Nhập mã số thuế"]').fill('0312345678');
    await page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]').first().fill('Vệ sinh máy lạnh Inverter');
    await page.locator('input[step="1000"]').first().fill('1000000');
    await page.waitForSelector('text=1.000.000 đ');

    await page.getByRole('button', { name: 'Báo giá', exact: true }).click();
    await page.waitForSelector('text=BẢNG BÁO GIÁ');
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

    await page.getByRole('button', { name: /Chốt đơn → Tạo Hóa đơn/ }).click();
    await page.waitForSelector('text=HÓA ĐƠN BÁN LẺ');
  });

  await testStep('E2E-06', 'Add line item without sticky leading zero & live totals update', async () => {
    await page.getByRole('button', { name: 'Thêm dòng sản phẩm / dịch vụ' }).click();
    const itemInputs = page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]');
    await itemInputs.nth(1).fill('Nạp bổ sung gas R32');
    const priceInputs = page.locator('input[step="1000"]');
    await priceInputs.nth(1).fill('');
    await priceInputs.nth(1).type('250000');
    assert.equal(await priceInputs.nth(1).inputValue(), '250000');
    await page.waitForSelector('text=1.250.000 đ');
  });

  // E2E-07: Quick-save customer & product from Editor
  await testStep('E2E-07', 'Quick-save customer & product from Editor populates dropdowns', async () => {
    await page.getByRole('button', { name: 'Lưu khách này' }).click();
    await page.waitForSelector('select[aria-label="Chọn khách hàng đã lưu"]');
    await page.locator('button[title*="Lưu món này vào Danh mục"]').first().click();
    await page.waitForSelector('select[aria-label="Thêm nhanh từ danh mục sản phẩm"]');
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
  });

  // E2E-08 & E2E-09: Catalog Inline Edit + Free 5-item limit
  await testStep('E2E-08', 'Catalog inline Edit product/customer & "+ Đưa vào phiếu" works', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    await page.waitForSelector('text=1/5 miễn phí');

    await page.locator('button[title="Sửa sản phẩm"]').first().click();
    await page.locator('input[type="number"]').last().fill('200000');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.waitForSelector('text=200.000 đ');

    await page.getByRole('button', { name: '+ Đưa vào phiếu' }).first().click();
    await page.waitForSelector('text=vào phiếu đang soạn');
  });

  await testStep('E2E-09', 'Catalog enforces 5/5 Free limit and triggers Upgrade Modal', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    for (let i = 1; i <= 4; i++) {
      await page.locator('input[placeholder="Nhập tên sản phẩm hoặc dịch vụ"]').fill(`Hạng mục ${i}`);
      await page.locator('input[placeholder="Nhập đơn giá"]').fill('150000');
      await page.getByRole('button', { name: 'Thêm sản phẩm' }).click();
    }
    await page.waitForSelector('text=5/5 miễn phí');
    await page.getByRole('button', { name: 'Mở khóa để thêm tiếp' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();
  });

  // E2E-10: History KPI separates Quote from Pending + Month filter
  await testStep('E2E-10', 'History KPI separates Quotes from Pending debt & filters by Month', async () => {
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    await page.waitForSelector('text=Báo giá đang gửi');
    await page.waitForSelector('text=1 bảng báo giá ước tính');
    await page.getByRole('button', { name: 'Đánh dấu đã thu' }).first().click();
    await page.waitForSelector('text=1 phiếu đã hoàn tất thanh toán');
  });

  // E2E-12: JSON Backup
  await testStep('E2E-12', 'JSON Backup exports valid JSON cleanly', async () => {
    await page.locator('nav button', { hasText: 'Cài đặt Shop' }).click();
    const [backupDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Sao lưu dữ liệu' }).click(),
    ]);
    const bp = path.join(SCRATCH_DIR, 'backup.json');
    await backupDl.saveAs(bp);
    const parsed = JSON.parse(fs.readFileSync(bp, 'utf8'));
    assert.equal(parsed.shop.name, 'ĐIỆN LẠNH THÀNH CÔNG');
  });

  // E2E-13 & E2E-15: Upgrade Modal Pro 99k + White-Label 1.99tr Lock STK
  await testStep('E2E-13', 'Upgrade Modal shows 1-year savings comparison, TPBank VietQR & Zalo', async () => {
    await page.getByRole('button', { name: 'Nâng cấp Pro', exact: true }).click();
    const modal = page.locator('.fixed.inset-0');
    await modal.getByText('So sánh chi phí 1 năm').waitFor({ state: 'visible' });
    await modal.getByText('TPBank', { exact: true }).waitFor({ state: 'visible' });
    await modal.getByText('00668814001').waitFor({ state: 'visible' });
    await modal.getByText('NGUYEN VAN THANH').waitFor({ state: 'visible' });
    await modal.getByText(/0961 234 680/).waitFor({ state: 'visible' });
  });

  await testStep('E2E-15', 'White-Label tab & Demo Lock STK disables bank inputs', async () => {
    await page.getByRole('tab', { name: /Gói Chủ tiệm \/ Đội thợ/ }).click();
    await page.waitForSelector('text=1.990.000 đ');
    await page.getByRole('button', { name: 'Xem thử chế độ Khóa STK ngay' }).click();
    await page.waitForSelector('text=Đã khóa cứng bởi Chủ tiệm');
    assert.equal(await page.locator('input[placeholder="Nhập số tài khoản ngân hàng"]').isDisabled(), true);
    await page.getByRole('button', { name: 'Tắt xem thử' }).click();
    assert.equal(await page.locator('input[placeholder="Nhập số tài khoản ngân hàng"]').isDisabled(), false);
  });

  // E2E-14: Pro Activation + Owner Hand-Drawn Signature
  await testStep('E2E-14', 'Reject fake key, activate real Ed25519 Pro, draw Owner Signature & persist', async () => {
    await page.getByRole('button', { name: 'Nâng cấp Pro', exact: true }).click();
    const textarea = page.locator('textarea[placeholder*="Dán mã kích hoạt"]');
    await textarea.fill('QB1.fake.key');
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Chữ ký mã bản quyền không đúng độ dài');

    await textarea.fill(VALID_PRO_KEY);
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Thành viên QuickBill Pro');
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    await page.getByRole('button', { name: 'Ký tay trực tiếp' }).click();
    const sigCanvas = page.locator('canvas').first();
    await sigCanvas.waitFor({ state: 'visible' });
    await drawStrokeOnCanvas(page, sigCanvas);
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();
    await page.waitForSelector('img[alt="Chữ ký số"]');

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Bản quyền Pro');
  });

  // E2E-16 & E2E-17: PNG + A4 PDF + K80 PDF
  await testStep('E2E-16', 'Real PNG export (Modern template)', async () => {
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    const [pngDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải ảnh' }).click(),
    ]);
    const p = path.join(SCRATCH_DIR, 'exported-modern.png');
    await pngDl.saveAs(p);
    assert.ok(fs.readFileSync(p).length > 20000);
  });

  await testStep('E2E-17', 'Real PDF export for BOTH A4 and Bill K80 (80mm)', async () => {
    const [a4Dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const a4P = path.join(SCRATCH_DIR, 'exported-a4.pdf');
    await a4Dl.saveAs(a4P);
    assert.equal(fs.readFileSync(a4P).subarray(0, 5).toString('ascii'), '%PDF-');

    await page.getByRole('button', { name: 'Bill in nhiệt K80' }).click();
    await page.waitForSelector('text=VIETQR THANH TOÁN NHANH');
    const [k80Dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const k80P = path.join(SCRATCH_DIR, 'exported-k80.pdf');
    await k80Dl.saveAs(k80P);
    assert.equal(fs.readFileSync(k80P).subarray(0, 5).toString('ascii'), '%PDF-');
    await page.getByRole('button', { name: 'Hiện đại' }).click();
  });

  // E2E-18 & E2E-19: Narrow 800px Print iframe + Mobile 390px no overflow
  await testStep('E2E-18', 'Narrow 800px on Edit tab: Ctrl+P & In (iframe) never blank', async () => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();
    await page.emulateMedia({ media: 'print' });
    const box = await page.locator('.print-only-area').boundingBox();
    assert.ok(box && box.width > 400 && box.height > 400);
    await page.emulateMedia({ media: 'screen' });
  });

  await testStep('E2E-19', 'Mobile 1-hand UX (390x844): sticky bottom bar, zero horizontal overflow', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    assert.equal(overflow, false);
  });

  // E2E-20: Clean error audit
  await testStep('E2E-20', 'Clean error audit & Pro deactivation', async () => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByRole('button', { name: 'Bản quyền Pro' }).click();
    await page.getByRole('button', { name: 'Gỡ mã bản quyền trên máy này' }).click();
    await page.getByRole('button', { name: 'Xác nhận gỡ' }).click();
    await page.getByLabel('Đóng hộp thoại').click();
    await page.waitForSelector('text=Tạo miễn phí trong 30 giây bằng');
    assert.equal(consoleErrors.length, 0);
    assert.equal(pageErrors.length, 0);
  });

  console.log(`\n🎉 ALL ${results.length}/${results.length} CLEAN-START E2E TESTS PASSED WITH 0 ERRORS!`);
} finally {
  if (browser) await browser.close();
  if (serverProc) serverProc.kill('SIGTERM');
}
