import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SCRATCH_DIR =
  '/Users/nguyen.van.thanhg/.gemini/antigravity/brain/a57d7eac-20d3-4fb0-982d-f4a78a8bf6d8/scratch/e2e-artifacts';

fs.mkdirSync(SCRATCH_DIR, { recursive: true });

// Read the real CLI-issued license key from issued-licenses.log.jsonl
const logLines = fs
  .readFileSync(path.resolve('tools/license-cli/issued-licenses.log.jsonl'), 'utf8')
  .trim()
  .split('\n');
const latestIssued = JSON.parse(logLines[logLines.length - 1]);
const VALID_PRO_KEY = latestIssued.licenseKey;
assert.ok(VALID_PRO_KEY.startsWith('QB1.'), 'Valid CLI-generated license key must exist');

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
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

const results = [];
async function testStep(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err?.message || String(err) });
    console.error(`❌ FAIL: ${name}\n   ${err?.message || err}`);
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
    if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
  });

  // 1. Clean Boot & Assets
  await testStep('1. Boot production build cleanly (0 errors, 0 404s, empty catalog)', async () => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=QuickBill VN');
    await page.waitForSelector('text=HÓA ĐƠN BÁN LẺ');
    await page.waitForSelector('text=Bạn đang dùng thông tin cửa hàng & STK mẫu');
    await page.waitForSelector('text=Danh mục đang trống — Tạo sản phẩm');
    await page.waitForSelector('text=Quản lý danh bạ');
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    assert.equal(failedRequests.length, 0, `Failed requests: ${failedRequests.join('; ')}`);
  });

  // 2. VietQR renders properly on initial invoice
  await testStep('2. Live VietQR image renders with valid data URL', async () => {
    const qrImg = page.locator('img[alt="Mã VietQR thanh toán"]');
    await qrImg.waitFor({ state: 'visible' });
    const qrInfo = await qrImg.evaluate((el) => ({
      srcPrefix: el.src.slice(0, 22),
      naturalWidth: el.naturalWidth,
      naturalHeight: el.naturalHeight,
    }));
    assert.equal(qrInfo.srcPrefix, 'data:image/png;base64,', 'VietQR should be offline base64 PNG');
    assert.ok(qrInfo.naturalWidth >= 100, `VietQR width too small: ${qrInfo.naturalWidth}`);
    await page.screenshot({ path: path.join(SCRATCH_DIR, '01-editor-free.png'), fullPage: false });
  });

  // 3. All 4 Industry Quick Presets
  await testStep('3. Industry Quick Presets update live preview & totals', async () => {
    await page.getByRole('button', { name: 'Shop Online' }).click();
    await page.waitForSelector('text=Chị Nguyễn Lan');
    await page.waitForSelector('text=1.070.000 đ'); // 2*320k + 450k - 50k + 30k = 1,070,000

    await page.getByRole('button', { name: 'Freelancer / Agency' }).click();
    await page.waitForSelector('text=BẢNG BÁO GIÁ');
    await page.waitForSelector('text=Công ty TNHH Minh Phát');
    await page.waitForSelector('text=4.700.000 đ');

    await page.getByRole('button', { name: 'Thợ Điện Lạnh / Sửa chữa' }).click();
    await page.waitForSelector('text=Anh Hoàng Tuấn');
    await page.waitForSelector('text=850.000 đ'); // 3*180k + 350k - 40k = 850,000

    await page.getByRole('button', { name: 'Quán Cafe / Bill K80' }).click();
    await page.waitForSelector('text=BIÊN LAI THANH TOÁN');
    await page.waitForSelector('text=209.000 đ'); // 2*45k + 49k + 2*35k = 209,000
  });

  // 4. Live Editor math + Quick Save to Catalog + MST + Due Date
  await testStep('4. Live Editor add item, quick-save to Catalog, MST, and live math', async () => {
    await page.getByRole('button', { name: 'Shop Online' }).click();
    await page.locator('input[placeholder="031xxxxxxx"]').fill('0312345678');
    await page.waitForSelector('text=MST: 0312345678');

    // Quick-save customer and first item directly from Editor into Catalog
    await page.getByRole('button', { name: 'Lưu khách này' }).click();
    await page.waitForSelector('select[aria-label="Chọn khách hàng đã lưu"]');
    await page.locator('button[title*="Lưu món này vào Danh mục"]').first().click();
    await page.waitForSelector('select[aria-label="Thêm nhanh từ danh mục sản phẩm"]');

    await page.getByRole('button', { name: 'Thêm dòng sản phẩm / dịch vụ' }).click();
    const itemInputs = page.locator('input[placeholder="Tên sản phẩm / hạng mục công việc"]');
    assert.equal(await itemInputs.count(), 3, 'Should have 3 line items');
    await itemInputs.nth(2).fill('Túi vải Canvas');
    const priceInputs = page.locator('input[step="1000"]');
    // First 3 step=1000 are item prices; 4th is shippingFee
    await priceInputs.nth(2).fill('100000');
    await page.waitForSelector('text=Túi vải Canvas');
    // Total was 1,070,000 + 100,000 = 1,170,000
    await page.waitForSelector('text=1.170.000 đ');
  });

  // 5. Save Invoice & History Tab workflow
  await testStep('5. Save invoice, History KPIs, search, mark paid, duplicate, delete', async () => {
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
    await page.waitForSelector('text=vào Lịch sử');

    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    await page.waitForSelector('text=Chị Nguyễn Lan');
    await page.waitForSelector('text=Tổng doanh thu đã thu');

    // Free CSV export should open Upgrade Modal
    await page.getByRole('button', { name: /Xuất Excel \/ CSV/ }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();

    // Mark as paid -> collected revenue updates to 1.170.000 đ
    await page.getByRole('button', { name: 'Đánh dấu đã thu' }).click();
    await page.waitForSelector('text=1 phiếu đã hoàn tất thanh toán');

    // Filter by Đã thanh toán
    await page.getByRole('button', { name: 'Đã thanh toán' }).click();
    await page.waitForSelector('text=Chị Nguyễn Lan');

    // Filter by Bản nháp (our new filter) -> empty state
    await page.getByRole('button', { name: 'Bản nháp' }).click();
    await page.waitForSelector('text=Không tìm thấy phiếu phù hợp');

    // Back to Tất cả -> Duplicate
    await page.getByRole('button', { name: 'Tất cả' }).click();
    await page.getByRole('button', { name: 'Nhân bản' }).click();
    await page.waitForSelector('text=Đã nhân bản thành');
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

    // Go back to History -> should have 2 invoices, delete one
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    assert.equal(await page.getByRole('button', { name: 'Mở sửa' }).count(), 2);
    await page.getByRole('button', { name: 'Xóa' }).first().click();
    await page.getByRole('button', { name: 'Xác nhận xóa' }).click();
    assert.equal(await page.getByRole('button', { name: 'Mở sửa' }).count(), 1);
  });

  // 6. Catalog Tab & Free Limits (starts with only the 1 product & 1 customer user saved in Step 4!)
  await testStep('6. Catalog Tab shows only user-saved items & enforces 5-item Free limit', async () => {
    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    await page.waitForSelector('text=1/5 miễn phí');

    // Add 4 more products to hit 5/5
    for (let i = 1; i <= 4; i++) {
      await page.locator('input[placeholder*="Thiết kế banner"]').fill(`Sản phẩm test ${i}`);
      await page.locator('input[placeholder="250000"]').fill('150000');
      await page.getByRole('button', { name: 'Thêm sản phẩm' }).click();
    }
    await page.waitForSelector('text=5/5 miễn phí');

    // Trying to add 6th triggers Upgrade Modal
    await page.getByRole('button', { name: 'Mở khóa để thêm tiếp' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();

    // Test Customers sub-tab (only the 1 customer quick-saved in Step 4)
    await page.getByRole('button', { name: /Khách hàng/ }).first().click();
    await page.waitForSelector('text=1/5 miễn phí');
    await page.locator('input[placeholder*="Chị Nguyễn Lan Anh"]').fill('Anh Khách Test');
    await page.getByRole('button', { name: 'Thêm khách hàng' }).click();
    await page.waitForSelector('text=2/5 miễn phí');
  });

  // 7. Shop Settings, no toast spam, bank update, JSON backup
  await testStep('7. Shop Settings updates VietQR silently (no toast spam) & exports JSON backup', async () => {
    await page.locator('nav button', { hasText: 'Cài đặt Shop' }).click();
    await page.waitForSelector('text=Thông tin cửa hàng / Doanh nghiệp');

    // Wait any earlier toast to clear, then edit shop fields
    const nameInput = page.locator('input[placeholder="CỬA HÀNG MINH ANH STUDIO"]');
    await nameInput.fill('SHOP THANH PRO');
    await page.locator('select').first().selectOption('970423'); // TPBank
    const stkInput = page.locator('input[placeholder="0909123456"]');
    await stkInput.fill('00668814001');

    // Verify no toast spam appears after typing
    const toastCount = await page.locator('text=Đã lưu thông tin cửa hàng').count();
    assert.equal(toastCount, 0, 'Should NOT spam toast on every keystroke');

    // Free logo upload triggers Upgrade Modal
    await page.getByRole('button', { name: /Nâng cấp Pro để tải lên Logo/ }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();

    // Export JSON Backup
    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất bản sao lưu (.JSON)' }).click(),
    ]);
    assert.ok(backupDownload.suggestedFilename().endsWith('.json'), 'Backup file must be .json');

    // Switch back to Editor -> sample STK warning banner must be GONE and TPBank must show
    await page.locator('nav button', { hasText: 'Tạo hóa đơn' }).click();
    assert.equal(
      await page.locator('text=Bạn đang dùng thông tin cửa hàng & STK mẫu').count(),
      0,
      'Sample STK warning must disappear after changing bank account',
    );
    await page.waitForSelector('text=SHOP THANH PRO');
    await page.waitForSelector('text=00668814001');
  });

  // 8. Upgrade Modal shows real TPBank VietQR & Zalo 0961 234 680
  await testStep('8. Upgrade Modal displays live TPBank VietQR (00668814001) & Zalo 0961 234 680', async () => {
    await page.getByRole('button', { name: 'Nâng cấp Pro' }).click();
    await page.waitForSelector('text=TPBank');
    await page.waitForSelector('text=00668814001');
    await page.waitForSelector('text=NGUYEN VAN THANH');
    await page.waitForSelector('text=99.000 đ');
    await page.waitForSelector('text=0961 234 680');

    const payQr = page.locator('img[alt="VietQR Nâng cấp QuickBill Pro"]');
    await payQr.waitFor({ state: 'visible' });
    const w = await payQr.evaluate((el) => el.naturalWidth);
    assert.ok(w >= 100, `Payment VietQR did not render properly (width=${w})`);
    await page.screenshot({ path: path.join(SCRATCH_DIR, '02-upgrade-modal-tpbank.png') });
  });

  // 9. Reject invalid license key & accept real Ed25519 key
  await testStep('9. Reject tampered license key & activate real Ed25519 Pro license', async () => {
    const textarea = page.locator('textarea[placeholder*="QB1."]');
    await textarea.fill('QB1.tampered.signature');
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Không thể giải mã mã bản quyền');

    await textarea.fill(VALID_PRO_KEY);
    await page.getByRole('button', { name: 'Kích hoạt Pro' }).click();
    await page.waitForSelector('text=Thành viên QuickBill Pro');
    await page.waitForSelector('text=Khach Demo 01');
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    // Watermark must be removed in Pro!
    assert.equal(
      await page.locator('text=Tạo miễn phí trong 30 giây bằng').count(),
      0,
      'Free watermark must disappear in Pro mode',
    );
  });

  // 10. All 4 Pro templates render cleanly
  await testStep('10. Pro unlocks Modern, Corporate, and Bill K80 (POS) templates', async () => {
    await page.getByRole('button', { name: 'Hiện đại' }).click();
    await page.screenshot({ path: path.join(SCRATCH_DIR, '03-pro-modern.png') });

    await page.getByRole('button', { name: 'Doanh nghiệp' }).click();
    await page.waitForSelector('text=Người lập phiếu');

    await page.getByRole('button', { name: 'Bill K80 (POS)' }).click();
    await page.waitForSelector('text=QUÉT VIETQR THANH TOÁN NHANH');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '04-pro-k80.png') });

    // Switch back to Modern for PNG export test
    await page.getByRole('button', { name: 'Hiện đại' }).click();
  });

  // 11. REAL PNG Export + REAL PDF Export + @media print verification
  await testStep('11. Real PNG export, real PDF download (%PDF-), and @media print CSS', async () => {
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PNG' }).click(),
    ]);
    assert.ok(pngDownload.suggestedFilename().endsWith('.png'), 'Must download a .png file');
    const savedPngPath = path.join(SCRATCH_DIR, 'exported-invoice.png');
    await pngDownload.saveAs(savedPngPath);
    const buf = fs.readFileSync(savedPngPath);
    assert.ok(buf.length > 15000, `Exported PNG is suspiciously small (${buf.length} bytes)`);
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
    console.log(`   ↳ Exported PNG verified: ${buf.length} bytes`);

    // Real PDF download (A4)
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    assert.ok(pdfDownload.suggestedFilename().endsWith('.pdf'), 'Must download a .pdf file');
    const savedPdfPath = path.join(SCRATCH_DIR, 'exported-invoice.pdf');
    await pdfDownload.saveAs(savedPdfPath);
    const pdfBuf = fs.readFileSync(savedPdfPath);
    assert.ok(pdfBuf.length > 20000, `Exported PDF is suspiciously small (${pdfBuf.length} bytes)`);
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-', 'Exported file must have valid %PDF- header');
    console.log(`   ↳ Exported A4 PDF verified: ${pdfBuf.length} bytes -> ${savedPdfPath}`);

    // Test browser @media print output via Chromium page.pdf()
    const printPdfPath = path.join(SCRATCH_DIR, 'browser-print-output.pdf');
    await page.pdf({ path: printPdfPath, format: 'A4', printBackground: true });
    const printBuf = fs.readFileSync(printPdfPath);
    assert.ok(printBuf.length > 15000, `Print CSS PDF is too small (${printBuf.length} bytes)`);
    assert.equal(printBuf.subarray(0, 5).toString('ascii'), '%PDF-');
    console.log(`   ↳ Browser @media print PDF verified: ${printBuf.length} bytes -> ${printPdfPath}`);
  });

  // 12. Pro CSV export & unlimited Catalog
  await testStep('12. Pro unlocks CSV export & unlimited Catalog (>5 products)', async () => {
    await page.locator('nav button', { hasText: 'Lịch sử' }).click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Xuất Excel \/ CSV/ }).click(),
    ]);
    const csvPath = path.join(SCRATCH_DIR, 'exported-revenue.csv');
    await csvDownload.saveAs(csvPath);
    const csvText = fs.readFileSync(csvPath, 'utf8');
    assert.ok(csvText.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
    assert.ok(csvText.includes('Chị Nguyễn Lan'), 'CSV must contain invoice customer');

    await page.locator('nav button', { hasText: 'Danh mục' }).click();
    await page.locator('input[placeholder*="Thiết kế banner"]').fill('Sản phẩm thứ 6 Pro');
    await page.locator('input[placeholder="250000"]').fill('500000');
    await page.getByRole('button', { name: 'Thêm sản phẩm' }).click();
    await page.waitForSelector('text=Sản phẩm thứ 6 Pro');
  });

  // 13. Mobile responsiveness check (iPhone 14 viewport)
  await testStep('13. Mobile viewport (390x844) switcher works with no horizontal overflow', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('button', { hasText: 'Tạo hóa đơn' }).last().click();
    await page.getByRole('button', { name: 'Xem trước & QR' }).click();
    await page.waitForSelector('img[alt="Mã VietQR thanh toán"]');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    assert.equal(overflow, false, 'Mobile viewport should not horizontally overflow');
    await page.screenshot({ path: path.join(SCRATCH_DIR, '05-mobile-preview.png') });
  });

  // 14. Narrow viewport (800px < lg) print & PDF while on "Soạn nội dung" tab (regression test for blank print page!)
  await testStep('14. Narrow window (800px) on Edit tab: Ctrl+P, In (iframe), and Tải PDF never blank', async () => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();

    // Check Ctrl+P (@media print) renders visible preview even while on Edit tab
    await page.emulateMedia({ media: 'print' });
    const printRect = await page.locator('.print-only-area').boundingBox();
    assert.ok(printRect && printRect.width > 400 && printRect.height > 400, `Print preview is blank/collapsed: ${JSON.stringify(printRect)}`);
    await page.emulateMedia({ media: 'screen' });

    // Click "Tải PDF" while on Edit tab at 800px -> must auto-reveal preview & download valid PDF
    const [narrowPdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tải PDF' }).click(),
    ]);
    const narrowPdfPath = path.join(SCRATCH_DIR, 'narrow-800px-export.pdf');
    await narrowPdf.saveAs(narrowPdfPath);
    const narrowBuf = fs.readFileSync(narrowPdfPath);
    assert.ok(narrowBuf.length > 20000, `Narrow-window PDF too small: ${narrowBuf.length}`);
    assert.equal(narrowBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    // Switch back to Edit tab, stub iframe.contentWindow.print, click "In" -> verify print iframe image is non-blank!
    await page.getByRole('button', { name: 'Soạn nội dung' }).click();
    await page.evaluate(() => {
      window.__printedImgSize = null;
      const origAppend = document.body.appendChild.bind(document.body);
      document.body.appendChild = (node) => {
        const res = origAppend(node);
        if (node && node.tagName === 'IFRAME') {
          const checkPrint = () => {
            if (node.contentWindow) {
              node.contentWindow.print = () => {
                const img = node.contentDocument?.getElementById('invoice-print-img');
                window.__printedImgSize = img
                  ? { w: img.naturalWidth, h: img.naturalHeight, hasData: img.src.startsWith('data:image/png') }
                  : null;
              };
            }
          };
          setTimeout(checkPrint, 0);
          checkPrint();
        }
        return res;
      };
    });
    await page.getByRole('button', { name: 'In', exact: true }).click();
    await page.waitForFunction(() => window.__printedImgSize !== null, null, { timeout: 10000 });
    const printedImg = await page.evaluate(() => window.__printedImgSize);
    assert.ok(printedImg && printedImg.hasData && printedImg.w > 800 && printedImg.h > 800, `Print iframe image invalid: ${JSON.stringify(printedImg)}`);
    console.log(`   ↳ Narrow 800px Print iframe image verified: ${printedImg.w}x${printedImg.h}px`);
  });

  // 15. Persistence across reload + Deactivate Pro
  await testStep('15. Pro license persists across reload & deactivates cleanly', async () => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Bản quyền Pro');
    await page.getByRole('button', { name: 'Bản quyền Pro' }).click();
    await page.getByRole('button', { name: 'Gỡ mã bản quyền trên máy này' }).click();
    await page.getByRole('button', { name: 'Xác nhận gỡ' }).click();
    await page.waitForSelector('text=Nâng cấp Pro — Xuất hóa đơn chuyên nghiệp không giới hạn');
    await page.getByLabel('Đóng hộp thoại').click();
    await page.waitForSelector('text=Tạo miễn phí trong 30 giây bằng');
  });

  assert.equal(consoleErrors.length, 0, `Runtime console errors found: ${consoleErrors.join('; ')}`);
  assert.equal(pageErrors.length, 0, `Runtime page errors found: ${pageErrors.join('; ')}`);
  console.log(`\n🎉 ALL ${results.length}/${results.length} REAL-CHROME E2E FEATURE TESTS PASSED WITH 0 ERRORS!`);
} finally {
  if (browser) await browser.close();
  if (serverProc) serverProc.kill('SIGTERM');
}
