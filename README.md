# QuickBill VN

**QuickBill VN** là ứng dụng web (micro-SaaS) giúp chủ shop, freelancer, hộ kinh doanh và thợ dịch vụ tạo **Hóa đơn bán lẻ & Báo giá kèm mã VietQR** chỉ trong 30 giây — chạy hoàn toàn trên trình duyệt với **chi phí vận hành 0đ/tháng**.

- **VietQR EMVCo offline chuẩn NAPAS 247:** Tự tạo mã QR kèm đúng số tiền và nội dung chuyển khoản ngay trên trình duyệt, hỗ trợ 34 ngân hàng Việt Nam (xem danh sách tại `src/data/banks.ts`), không phụ thuộc API bên thứ ba.
- **Bản quyền Pro ký số Ed25519 offline:** Xác thực mã kích hoạt trực tiếp bằng khóa công khai (public key) không cần máy chủ hay cơ sở dữ liệu.
- **Riêng tư tuyệt đối:** Toàn bộ dữ liệu hóa đơn, sản phẩm và khách hàng lưu cục bộ trên trình duyệt người dùng (`localStorage`).
- **Xuất file nhanh:** Lưu ảnh PNG sắc nét gửi Zalo hoặc in trực tiếp (PDF / máy in nhiệt).

> Muốn triển khai bán hàng ngay? Xem cẩm nang kinh doanh chi tiết tại [`BUSINESS_PLAYBOOK.md`](./BUSINESS_PLAYBOOK.md).

---

## 1. Yêu cầu hệ thống

- Node.js **>= 20** (khuyến nghị bản LTS)
- npm **>= 10**

---

## 2. Cài đặt & Phát triển cục bộ

```bash
# Cài đặt thư viện
npm install

# Chạy môi trường phát triển (mặc định http://localhost:5173)
npm run dev

# Chạy bộ kiểm thử đơn vị (Vitest)
npm test

# Kiểm tra TypeScript và build bản production vào thư mục dist/
npm run build

# Xem trước bản build production ở máy cá nhân
npm run preview
```

---

## 3. Tùy chỉnh thông tin chủ sở hữu (Nhận tiền trực tiếp)

Mở file [`src/config/owner.ts`](./src/config/owner.ts) và cập nhật các trường trong `OWNER_CONFIG`:

```ts
export const OWNER_CONFIG = {
  appName: 'QuickBill VN',
  appDomain: 'quickbill.vn',
  appTagline: 'Tạo Hóa đơn & Báo giá kèm VietQR trong 30 giây',

  /** Khóa công khai Ed25519 tương ứng với tools/license-cli/private.key */
  licensePublicKey: '<PUBLIC_KEY_CUA_BAN>',

  payment: {
    bankBin: '970422',             // Tra mã BIN ngân hàng trong src/data/banks.ts
    bankShortName: 'MBBank',       // Tên ngắn ngân hàng
    accountNumber: '0909123456',   // Số tài khoản nhận tiền của bạn
    accountName: 'NGUYEN VAN A',   // Tên chủ tài khoản (VIẾT HOA, KHÔNG DẤU)
    zaloPhone: '0909 123 456',     // Số Zalo nhận bill chuyển khoản & gửi mã Pro
    zaloUrl: 'https://zalo.me/0909123456',
  },

  pricing: {
    lifetimeOriginal: 299000,
    lifetimeSale: 99000,           // Giá mở bán gói Pro trọn đời (VNĐ)
    lifetimeLabel: 'Ưu đãi mở bán — Trả 1 lần dùng trọn đời',
    yearlyPrice: 149000,
    whiteLabelPrice: 1990000,
  },

  freeLimits: {
    maxSavedProducts: 5,
    maxSavedCustomers: 5,
  },
} as const;
```

**Một số mã BIN ngân hàng phổ biến** (xem đủ 34 ngân hàng trong `src/data/banks.ts`):
- Vietcombank: `970436`
- Techcombank: `970407`
- MBBank: `970422`
- BIDV: `970418`
- VietinBank: `970415`
- ACB: `970416`
- VPBank: `970432`
- TPBank: `970423`

---

## 4. Quản lý khóa & Tạo mã bản quyền Pro (CLI)

QuickBill VN dùng chữ ký số **Ed25519** (`tweetnacl`) để cấp mã bản quyền định dạng `QB1.<payload>.<signature>`.

### Bước 1: Tạo cặp khóa riêng (chỉ làm 1 lần trước khi mở bán)

Nếu bạn muốn tự sinh cặp khóa Ed25519 mới của riêng mình:

```bash
# Tạo khóa lần đầu (nếu chưa có tools/license-cli/private.key)
npm run license:keygen

# Nếu đã có private.key sẵn và muốn thay bằng khóa mới của riêng bạn:
npm run license:keygen -- --force
```

Sau khi chạy lệnh:
1. Copy chuỗi **Public Key** in ra màn hình và dán vào `OWNER_CONFIG.licensePublicKey` trong `src/config/owner.ts`.
2. **Sao lưu file `tools/license-cli/private.key`** ra nơi an toàn (Google Drive riêng tư / USB / trình quản lý mật khẩu).
3. File `tools/license-cli/private.key` và `tools/license-cli/issued-licenses.log.jsonl` đã được khai báo trong `.gitignore` — **tuyệt đối không đưa `private.key` lên GitHub công khai**.

> **Lưu ý:** Nếu đổi `private.key` sau khi đã bán hàng, tất cả mã Pro cấp bằng khóa cũ sẽ không còn hợp lệ trên bản build mới.

### Bước 2: Tạo mã Pro gửi cho khách hàng

```bash
# Cấp gói Trọn đời (Lifetime)
npm run license:create -- --customer "Shop Minh Anh" --plan lifetime

# Cấp gói 1 năm (Yearly)
npm run license:create -- --customer "Anh Tuan 0909123456" --plan yearly --days 365

# Cấp gói 1 tháng (Monthly)
npm run license:create -- --customer "Chi Lan" --plan monthly --days 31
```

Lệnh sẽ:
- In sẵn đoạn tin nhắn chứa mã `QB1....` và hướng dẫn kích hoạt để bạn copy gửi thẳng cho khách qua Zalo.
- Tự động ghi nhật ký cấp mã vào `tools/license-cli/issued-licenses.log.jsonl` để tiện đối soát và cấp lại nếu khách lỡ xóa lịch sử trình duyệt.

---

## 5. Deploy miễn phí 0đ (Cloudflare Pages & Vercel)

Dự án đã cấu hình sẵn định tuyến SPA cho cả hai nền tảng:
- `public/_redirects` — dùng cho **Cloudflare Pages** & **Netlify** (`/* /index.html 200`).
- `vercel.json` — dùng cho **Vercel** (SPA rewrite + cache bất biến cho `/assets/*` + security headers).

### Cách 1: Cloudflare Pages (Khuyến nghị — không giới hạn băng thông)

1. Đẩy mã nguồn lên một repository GitHub (khuyến nghị để **Private**).
2. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Chọn repository và điền cấu hình:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Bấm **Save and Deploy**. Sau ~1 phút web sẽ chạy tại `https://<ten-du-an>.pages.dev`.
5. (Tùy chọn) Vào mục **Custom domains** để gắn tên miền riêng (`.vn` / `.com`) với chứng chỉ SSL tự động miễn phí.

### Cách 2: Vercel (1-click deploy)

1. Đẩy mã nguồn lên GitHub.
2. Đăng nhập [Vercel](https://vercel.com/) → **Add New…** → **Project** → chọn repository.
3. Vercel tự động nhận cấu hình từ `vercel.json` (`npm run build` / `dist`).
4. Bấm **Deploy**.

---

## 6. Cấu trúc thư mục chính

```text
├── public/
│   ├── _redirects            # SPA fallback cho Cloudflare Pages / Netlify
│   ├── icon.svg              # Biểu tượng PWA
│   └── manifest.webmanifest  # Cấu hình cài đặt ứng dụng web (PWA)
├── src/
│   ├── config/owner.ts       # Cấu hình chủ sở hữu, STK VietQR, giá bán, Public Key
│   ├── data/banks.ts         # Danh sách 34 ngân hàng Việt Nam & mã BIN
│   ├── lib/                  # VietQR EMVCo, kiểm tra license Ed25519, xuất PNG, storage
│   ├── components/           # Giao diện soạn thảo, xem trước hóa đơn, nâng cấp Pro
│   └── types/                # Định nghĩa kiểu dữ liệu TypeScript
├── tools/license-cli/
│   ├── keygen.mjs            # Tạo cặp khóa Ed25519
│   └── issue.mjs             # Tạo mã bản quyền Pro gửi khách
├── vercel.json               # Cấu hình deploy & cache headers cho Vercel
└── BUSINESS_PLAYBOOK.md      # Cẩm nang vận hành & kiếm tiền A–Z
```

---

## 7. Miễn trừ trách nhiệm

QuickBill VN là công cụ hỗ trợ tạo **phiếu bán hàng, phiếu báo giá và biên nhận thanh toán nội bộ** kèm mã VietQR. Công cụ không kết nối cổng thuế và không thay thế hóa đơn điện tử có mã của cơ quan thuế theo quy định hiện hành đối với các đơn vị thuộc diện bắt buộc xuất hóa đơn điện tử.
