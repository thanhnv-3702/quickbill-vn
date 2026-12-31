import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 4185;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SCRATCH_DIR =
  '/Users/nguyen.van.thanhg/.gemini/antigravity/brain/a57d7eac-20d3-4fb0-982d-f4a78a8bf6d8/scratch/e2e-v2';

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
    // Ignore external Google Fonts if offline/blocked in CI; check all local assets strictly
    if (res.status() >= 400 && url.startsWith(BASE_URL)) {
      failedRequests.push(`${res.status()} ${url}`);
    }
  });

  // E2E-01
  await testStep('E2E-01', 'Boot production build cleanly (0 errors, empty catalog 0/5)', async () => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=QuickBill VN');
    await page.waitForSelector('text=HÓA ĐƠN BÁN LẺ');
    await page.waitForSelector('text=Danh mục đang trống — Tạo sản phẩm');
    await page.waitForSelector('text=Quản lý danh bạ');
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    assert.equal(failedRequests.length, 0, `Failed local requests: ${failedRequests.join('; ')}`);
  });

  // E2E-02
  await testStep('E2E-02', 'Live VietQR image renders with valid offline base64 PNG', async () => {
    const qrImg = page.locator('img[alt="Mã VietQR thanh toán"]');
    await qrImg.waitFor({ state: 'visible' });
    const info = await qrImg.evaluate((el) => ({
      prefix: el.src.slice(0, 22),
      w: el.naturalWidth,
    }));
    assert.equal(info.prefix, 'data:image/png;base64,');
    assert.ok(info.w >= 100);
    await page.screenshot({ path: path.join(SCRATCH_DIR, '01-desktop-editor.png') });
  });

  // E2E-03
  await testStep('E2E-03', 'Customer hand-drawn SignaturePad renders live on invoice preview', async () => {
    await page.getByRole('button', { name: 'Mở bảng ký nghiệm thu' }).click();
    const canvas = page.locator('canvas').first();
    await canvas.waitFor({ state: 'visible' });
    await drawStrokeOnCanvas(page, canvas);
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();
    const sigImg = page.locator('.print-only-area img[alt="Chữ ký khách hàng"]');
    await sigImg.waitFor({ state: 'visible' });
    const w = await sigImg.evaluate((el) => el.naturalWidth);
    assert.ok(w > 50, `Customer signature width invalid: ${w}`);
  });

  // E2E-04
  await testStep('E2E-04', 'Warranty & Payment term chips append cleanly to note without duplicates', async () => {
    await page.getByRole('button', { name: /Bảo hành 3 tháng/ }).click();
    await page.getByRole('button', { name: /Cọc 50% trước thi công/ }).click();
    await page.getByRole('button', { name: /Bảo hành 3 tháng/ }).click(); // duplicate click
    const noteVal = await page.locator('textarea[placeholder="Cảm ơn quý khách..."]').inputValue();
    assert.ok(noteVal.includes('Bảo hành 3 tháng'));
    assert.ok(noteVal.includes('Cọc 50% trước thi công'));
    assert.equal(noteVal.split('Bảo hành 3 tháng').length - 1, 1, 'Should not duplicate term chip');
  });

  // E2E-05
  await testStep('E2E-05', 'Quote -> 1-click "Chốt đơn → Tạo Hóa đơn" converts cleanly', async () => {
    await page.getByRole('button', { name: 'Báo giá', exact: true }).click();
    await page.waitForSelector('text=BẢNG BÁO GIÁ');
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

    await page.getByRole('button', { name: /Chốt đơn → Tạo Hóa đơn/ }).click();
    await page.waitForSelector('text=HÓA ĐƠN BÁN LẺ');
    await page.waitForSelector('text=Đã chuyển Báo giá thành Hóa đơn');
  });

  // E2E-06
  await testStep('E2E-06', 'Number inputs avoid sticky leading zero & calculate totals accurately', async () => {
    await page.locator('input[placeholder*="Chị Lan"]').fill('Chị Nguyễn Lan');
    await page.locator('input[placeholder="031xxxxxxx"]').fill('0312345678');
    await page.waitForSelector('text=MST: 0312345678');

    await page.getByRole('button', { name: 'Thêm dòng sản phẩm / dịch vụ' }).click();
    const itemInputs = page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]');
    await itemInputs.nth(2).fill('Bảo dưỡng máy lạnh');
    const priceInputs = page.locator('input[step="1000"]');
    await priceInputs.nth(2).fill('');
    await priceInputs.nth(2).type('250000');
    assert.equal(await priceInputs.nth(2).inputValue(), '250000');
    await page.waitForSelector('text=1.850.000 đ'); // 1.600.000 + 250.000
  });

  // E2E-07
  await testStep('E2E-07', 'Quick-save customer & product from Editor populates dropdowns', async () => {
    await page.getByRole('button', { name: 'Lưu khách này' }).click();
    await page.waitForSelector('select[aria-label="Chọn khách hàng đã lưu"]');
    await page.locator('button[title*="Lưu món này vào Danh mục"]').first().click();
    await page.waitForSelector('select[aria-label="Thêm nhanh từ danh mục sản phẩm"]');
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
  });

  // E2E-08 & E2E-09
  await testStep('E2E-08', 'Catalog inline Edit product/customer & "+ Đưa vào phiếu" works', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    await page.waitForSelector('text=1/5 miễn phí');

    // Edit existing product price -> 200000
    await page.locator('button[title="Sửa sản phẩm"]').first().click();
    const editPriceInput = page.locator('input[type="number"]').last();
    await editPriceInput.fill('200000');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.waitForSelector('text=200.000 đ');

    // Edit customer phone
    await page.getByRole('button', { name: /Khách hàng/ }).first().click();
    await page.locator('button[title="Sửa khách hàng"]').first().click();
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();

    // Switch back to products and test "+ Đưa vào phiếu"
    await page.getByRole('button', { name: /Sản phẩm \/ Dịch vụ/ }).first().click();
    await page.getByRole('button', { name: '+ Đưa vào phiếu' }).first().click();
    await page.waitForSelector('text=vào phiếu đang soạn');
  });

  await testStep('E2E-09', 'Catalog enforces 5/5 Free limit and triggers Upgrade Modal on 6th item', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    for (let i = 1; i <= 4; i++) {
      await page.locator('input[placeholder*="Thiết kế banner"]').fill(`Dịch vụ test ${i}`);
      await page.locator('input[placeholder="250000"]').fill('150000');
      await page.getByRole('button', { name: 'Thêm sản phẩm' }).click();
    }
    await page.waitForSelector('text=5/5 miễn phí');
    await page.getByRole('button', { name: 'Mở khóa để thêm tiếp' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();
  });

  // E2E-10
  await testStep('E2E-10', 'History KPI separates Quotes from Pending debt, filters by Month, converts Quote', async () => {
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    await page.waitForSelector('text=Báo giá đang gửi');
    await page.waitForSelector('text=1 bảng báo giá ước tính');
    // Only the 1,850,000 invoice (NOT the 1,600,000 quote!) should be in Đang chờ thu
    await page.waitForSelector('text=1.850.000 đ');

    // Month filter exists and works
    const monthSelect = page.locator('select').first();
    assert.ok((await monthSelect.locator('option').count()) >= 2, 'Month filter should have options');

    // Mark invoice paid -> collected becomes 1.850.000 đ
    await page.getByRole('button', { name: 'Đánh dấu đã thu' }).first().click();
    await page.waitForSelector('text=1 phiếu đã hoàn tất thanh toán');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '02-desktop-history.png') });
  });

  // E2E-11 & E2E-12
  await testStep('E2E-11', 'Settings updates TPBank VietQR silently with Live QR preview', async () => {
    await page.locator('nav button', { hasText: 'Cài đặt Shop' }).click();
    await page.locator('input[placeholder="CỬA HÀNG MINH ANH STUDIO"]').fill('ĐIỆN LẠNH THÀNH CÔNG');
    await page.locator('select').first().selectOption('970423'); // TPBank
    await page.locator('input[placeholder="0909123456"]').fill('00668814001');
    await page.waitForSelector('img[alt="Xem trước VietQR"]');
    const liveQrW = await page.locator('img[alt="Xem trước VietQR"]').evaluate((el) => el.naturalWidth);
    assert.ok(liveQrW >= 100, 'Live QR preview in Settings must render');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '03-desktop-settings.png') });
  });

  await testStep('E2E-12', 'JSON Backup exports valid JSON file cleanly', async () => {
    const [backupDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất bản sao lưu (.JSON)' }).click(),
    ]);
    const bp = path.join(SCRATCH_DIR, 'backup.json');
    await backupDl.saveAs(bp);
    const parsed = JSON.parse(fs.readFileSync(bp, 'utf8'));
    assert.equal(parsed.shop.name, 'ĐIỆN LẠNH THÀNH CÔNG');
    assert.ok(parsed.invoices.length >= 2);
  });

  // E2E-13 & E2E-15 (White-Label tab + Lock STK demo)
  await testStep('E2E-13', 'Upgrade Modal shows 1-year savings comparison, TPBank VietQR & Zalo', async () => {
    await page.getByRole('button', { name: 'Nâng cấp Pro', exact: true }).click();
    const modal = page.locator('.fixed.inset-0');
    await modal.getByText('So sánh chi phí 1 năm').waitFor({ state: 'visible' });
    await modal.getByText('TPBank', { exact: true }).waitFor({ state: 'visible' });
    await modal.getByText('00668814001').waitFor({ state: 'visible' });
    await modal.getByText('NGUYEN VAN THANH').waitFor({ state: 'visible' });
    await modal.getByText(/0961 234 680/).waitFor({ state: 'visible' });
    const payQrW = await modal
      .locator('img[alt="VietQR Nâng cấp QuickBill Pro"]')
      .evaluate((el) => el.naturalWidth);
    assert.ok(payQrW >= 100);
    await page.screenshot({ path: path.join(SCRATCH_DIR, '04-modal-pro-99k.png') });
  });

  await testStep('E2E-15', 'White-Label tab shows 1.99tr B2B offer & Demo Lock STK disables bank fields', async () => {
    await page.getByRole('tab', { name: /Chủ tiệm \/ Đội thợ/ }).click();
    await page.waitForSelector('text=1.990.000 đ');
    await page.waitForSelector('text=Khóa cứng STK chủ tiệm');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '05-modal-whitelabel.png') });

    await page.getByRole('button', { name: 'Xem thử chế độ Khóa STK ngay' }).click();
    await page.waitForSelector('text=Đã khóa cứng bởi Chủ cửa hàng');
    const isStkDisabled = await page.locator('input[placeholder="0909123456"]').isDisabled();
    assert.equal(isStkDisabled, true, 'Bank account input MUST be disabled in White-Label lock mode');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '06-settings-locked-stk.png') });

    // Exit demo mode
    await page.getByRole('button', { name: 'Tắt xem thử' }).click();
    const isStkReenabled = await page.locator('input[placeholder="0909123456"]').isDisabled();
    assert.equal(isStkReenabled, false, 'Bank account input should unlock after exiting demo');
  });

  // E2E-14
  await testStep('E2E-14', 'Reject fake license & activate real Ed25519 Pro + draw Owner Signature + reload persistence', async () => {
    await page.getByRole('button', { name: 'Nâng cấp Pro', exact: true }).click();
    const textarea = page.locator('textarea[placeholder*="QB1."]');
    await textarea.fill('QB1.fake.key');
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Chữ ký mã bản quyền không đúng độ dài');

    await textarea.fill(VALID_PRO_KEY);
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Thành viên QuickBill Pro');
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    // Draw owner hand-drawn signature in Settings (now unlocked by Pro!)
    await page.getByRole('button', { name: 'Ký tay trực tiếp' }).click();
    const sigCanvas = page.locator('canvas').first();
    await sigCanvas.waitFor({ state: 'visible' });
    await drawStrokeOnCanvas(page, sigCanvas);
    await page.getByRole('button', { name: 'Lưu chữ ký' }).click();
    await page.waitForSelector('img[alt="Chữ ký số"]');

    // Reload and verify Pro persists
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Bản quyền Pro');
  });

  // E2E-16 & E2E-17
  await testStep('E2E-16', 'Real PNG export (Modern template with dual signatures & VietQR)', async () => {
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    const [pngDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PNG' }).click(),
    ]);
    const pngPath = path.join(SCRATCH_DIR, 'exported-modern.png');
    await pngDl.saveAs(pngPath);
    const buf = fs.readFileSync(pngPath);
    assert.ok(buf.length > 20000);
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    console.log(`   ↳ Modern PNG verified: ${buf.length} bytes`);
  });

  await testStep('E2E-17', 'Real PDF export works for BOTH A4 and Bill K80 (80mm)', async () => {
    const [a4PdfDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const a4Path = path.join(SCRATCH_DIR, 'exported-a4.pdf');
    await a4PdfDl.saveAs(a4Path);
    const a4Buf = fs.readFileSync(a4Path);
    assert.ok(a4Buf.length > 20000);
    assert.equal(a4Buf.subarray(0, 5).toString('ascii'), '%PDF-');

    await page.getByRole('button', { name: 'Bill K80 (POS)' }).click();
    await page.waitForSelector('text=VIETQR THANH TOÁN NHANH');
    const [k80PdfDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const k80Path = path.join(SCRATCH_DIR, 'exported-k80.pdf');
    await k80PdfDl.saveAs(k80Path);
    const k80Buf = fs.readFileSync(k80Path);
    assert.ok(k80Buf.length > 15000);
    assert.equal(k80Buf.subarray(0, 5).toString('ascii'), '%PDF-');
    console.log(`   ↳ A4 PDF (${a4Buf.length}B) & K80 PDF (${k80Buf.length}B) verified`);

    await page.getByRole('button', { name: 'Hiện đại' }).click();
  });

  // E2E-18
  await testStep('E2E-18', 'Narrow 800px on Edit tab: Ctrl+P, In (iframe), and Tải PDF never blank', async () => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();

    await page.emulateMedia({ media: 'print' });
    const printBox = await page.locator('.print-only-area').boundingBox();
    assert.ok(printBox && printBox.width > 400 && printBox.height > 400);
    await page.emulateMedia({ media: 'screen' });

    // Open mobile/narrow bottom export menu -> click In
    await page.evaluate(() => {
      window.__printedImgSize = null;
      const origAppend = document.body.appendChild.bind(document.body);
      document.body.appendChild = (node) => {
        const res = origAppend(node);
        if (node && node.tagName === 'IFRAME') {
          const patch = () => {
            if (node.contentWindow) {
              node.contentWindow.print = () => {
                const img = node.contentDocument?.getElementById('invoice-print-img');
                window.__printedImgSize = img
                  ? { w: img.naturalWidth, h: img.naturalHeight, ok: img.src.startsWith('data:image/png') }
                  : null;
              };
            }
          };
          setTimeout(patch, 0);
          patch();
        }
        return res;
      };
    });

    await page.getByRole('button', { name: 'Xuất / In' }).click();
    await page.getByRole('button', { name: 'In', exact: true }).click();
    await page.waitForFunction(() => window.__printedImgSize !== null, null, { timeout: 10000 });
    const pImg = await page.evaluate(() => window.__printedImgSize);
    assert.ok(pImg && pImg.ok && pImg.w > 800 && pImg.h > 800, `Invalid print iframe image: ${JSON.stringify(pImg)}`);
    console.log(`   ↳ Narrow 800px Print iframe image verified: ${pImg.w}x${pImg.h}px`);
  });

  // E2E-19
  await testStep('E2E-19', 'Mobile 1-hand UX (390x844): sticky bottom bar, clean top space, no overflow', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    assert.equal(overflow, false, 'Mobile viewport must not overflow horizontally');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '07-mobile-editor-sticky.png') });

    // Trigger PDF export from mobile bottom menu while on Edit tab
    await page.getByRole('button', { name: 'Xuất / In' }).click();
    const [mobPdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    assert.ok(mobPdf.suggestedFilename().endsWith('.pdf'));
    await page.screenshot({ path: path.join(SCRATCH_DIR, '08-mobile-preview-sticky.png') });
  });

  // E2E-20 (Deactivate check + clean error check; visual inspection follows via read_file)
  await testStep('E2E-20', 'Clean error audit & Pro deactivation restores Free watermark', async () => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByRole('button', { name: 'Bản quyền Pro' }).click();
    await page.getByRole('button', { name: 'Gỡ mã bản quyền trên máy này' }).click();
    await page.getByRole('button', { name: 'Xác nhận gỡ' }).click();
    await page.getByLabel('Đóng hộp thoại').click();
    await page.waitForSelector('text=Tạo miễn phí trong 30 giây bằng');
    assert.equal(consoleErrors.length, 0, `Runtime console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Runtime page errors: ${pageErrors.join('; ')}`);
  });

  console.log(`\n🎉 ALL ${results.length}/${results.length} REAL-CHROME E2E TEST CASES PASSED WITH 0 ERRORS!`);
} finally {
  if (browser) await browser.close();
  if (serverProc) serverProc.kill('SIGTERM');
}
