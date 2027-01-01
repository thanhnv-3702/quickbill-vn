# Kế Hoạch Triển Khai Đồng Bộ Đám Mây Cho Gói Pro (Firebase Auth + Firestore)

> **Mục tiêu:** Cho phép khách hàng **QuickBill Pro** đăng nhập Google 1 chạm để sao lưu và đồng bộ toàn bộ hóa đơn, danh mục, thông tin cửa hàng, logo & chữ ký giữa **Điện thoại ↔ Máy tính** (không lo mất dữ liệu khi đổi máy hay xóa trình duyệt), trong khi vẫn giữ chi phí vận hành **0đ/tháng** ở gói Firebase Spark (chịu thoải mái 2.000–3.000 khách Pro).

---

## 1. Nguyên Tắc Kiến Trúc & Kiểm Soát Chi Phí

1. **Tách riêng 1 Firebase Project mới hoàn toàn** cho QuickBill VN (không dùng chung với các project có sẵn khác trên tài khoản).
2. **Không bắt buộc đăng nhập:**
   - Người dùng bản Miễn phí hoặc khách Pro muốn riêng tư 100% vẫn dùng ngay không cần đăng nhập (lưu bằng `localStorage` cho Free và `IndexedDB` không giới hạn cho Pro).
   - Khách Pro muốn đồng bộ nhiều thiết bị bấm **Đăng nhập bằng Google** trong *Cài đặt Shop*.
3. **Mô hình dữ liệu tối ưu Quota (Chống chạm trần 1 MB/document & tiết kiệm 10–20× lượt đọc/ghi):**
   - `users/{uid}/sync/meta`:
     - `shop`: Thông tin cửa hàng + Logo/Chữ ký đã nén nhẹ (`<= 60 KB/ảnh`)
     - `products`: Danh sách sản phẩm/dịch vụ
     - `customers`: Danh bạ khách hàng
     - `licenseKey`: Mã bản quyền Pro (tự động khôi phục trạng thái Pro khi đăng nhập trên máy mới)
     - `months`: Mảng các tháng đã có dữ liệu (VD: `["2027-01", "2026-12"]`)
     - `updatedAt`: Mốc thời gian đồng bộ gần nhất (ISO string)
   - `users/{uid}/months/{yyyyMM}` (VD: `2027-01`):
     - `month`: `"YYYY-MM"`
     - `invoices`: Danh sách hóa đơn/báo giá thuộc tháng đó
     - `updatedAt`: Mốc thời gian cập nhật
4. **Cơ chế gộp dữ liệu thông minh (Zero Data Loss):**
   - Khi đồng bộ giữa Điện thoại & Máy tính, các phiếu được gộp theo `id` và ưu tiên bản có `updatedAt` mới hơn — không ghi đè mất hóa đơn mới tạo trên máy kia.
5. **Bảo mật chặt bằng Cloud Firestore Security Rules (`firestore.rules`):**
   - Mặc định chặn toàn bộ (`allow read, write: if false`).
   - Chỉ đúng tài khoản đã đăng nhập (`request.auth != null && request.auth.uid == uid`) mới được đọc/ghi dữ liệu trong `users/{uid}/...`.
   - Kiểm tra chặt định dạng `monthId` (`YYYY-MM`), kiểu dữ liệu, giới hạn số phần tử & kích thước trường để chống spam phá dung lượng.

---

## 2. Lộ Trình 5 Giai Đoạn Triển Khai

### Giai đoạn 1 — Khởi tạo hạ tầng Firebase riêng
- Tạo Firebase Project riêng cho QuickBill VN (Spark Plan — 0đ/tháng).
- Khởi tạo Cloud Firestore Database (vùng Đông Nam Á `asia-southeast1` cho tốc độ thấp nhất tại Việt Nam).
- Tạo Web App trong project, lấy cấu hình Web SDK lưu vào `src/config/firebase.ts`.
- Cài đặt `firebase` SDK vào dự án.

### Giai đoạn 2 — Viết & Deploy Firestore Security Rules (qua `firestore-rules-author`)
- Ủy quyền cho specialist subagent `firestore-rules-author` thiết kế `firestore.rules` chặt chẽ cho `users/{uid}/sync/meta` và `users/{uid}/months/{monthId}`.
- Cấu hình `firebase.json` & `.firebaserc` và deploy `firestore.rules` lên project mới.

### Giai đoạn 3 — Xây dựng tầng Cloud Sync (`src/lib/cloudSync.ts`)
- Nén ảnh DataURL (Logo, Chữ ký) trước khi đẩy lên Cloud (`compressImageDataUrl`).
- Viết hàm chia hóa đơn theo tháng (`groupInvoicesByMonth`) và gộp thông minh (`mergeInvoicesById`, `mergeById`).
- Triển khai `signInWithGoogle`, `signOutCloud`, `subscribeCloudAuth`, `pushDataToCloud`, `pullDataFromCloud`.

### Giai đoạn 4 — Tích hợp Giao diện Hướng Người Dùng (Không từ kỹ thuật)
- **Cài đặt Shop (`ShopSettingsTab.tsx`):** Thêm thẻ **Đồng bộ giữa Điện thoại & Máy tính (Pro)**:
  - Bản Free: Giải thích ngắn gọn quyền lợi + nút *Mở khóa đồng bộ (Pro)*.
  - Bản Pro (chưa đăng nhập): Nút **Đăng nhập bằng Google** (1 chạm).
  - Bản Pro (đã đăng nhập): Hiển thị tài khoản Google + giờ đồng bộ gần nhất + 2 nút trên 1 hàng (**Đồng bộ ngay** / **Tải về máy**) + **Đăng xuất**.
- **Tự động đồng bộ nhẹ (`App.tsx`):** Khi khách Pro đã đăng nhập Google, mỗi lần lưu hóa đơn/cài đặt sẽ tự động đồng bộ nền sau 2 giây (debounce) để tiết kiệm lượt ghi.
- **Hộp thoại Nâng cấp Pro (`UpgradeModal.tsx`):** Bổ sung quyền lợi **Đồng bộ đám mây Điện thoại ↔ Máy tính** vào bảng so sánh Free vs Pro.

### Giai đoạn 5 — Kiểm Thử & Xuất Bản
- **Unit Tests (`src/lib/__tests__/cloudSync.test.ts`):**
  - `CS-01`: Chia hóa đơn theo tháng `YYYY-MM` chính xác (gồm fallback ngày trống).
  - `CS-02`: Gộp danh sách hóa đơn giữa 2 thiết bị ưu tiên bản `updatedAt` mới hơn, không mất phiếu nào.
  - `CS-03`: Gộp danh mục sản phẩm & khách hàng không trùng ID.
- **E2E trên Chrome thật (`tools/e2e/verify-pro-features.mjs` & `verify-all-features.mjs`):**
  - Xác nhận bản Free bị khóa tính năng đồng bộ đám mây và mở hộp thoại Nâng cấp Pro khi bấm.
  - Xác nhận bản Pro hiển thị nút **Đăng nhập bằng Google** cleanly, 0 lỗi console, 0 vỡ layout Desktop & Mobile.
- Deploy bản hoàn chỉnh lên `https://thanhnv-3702.github.io/quickbill-vn/`.

---

## 3. Lưu Ý Cấu Hình Tên Miền Cho Đăng Nhập Google
- Trong Firebase Console → **Authentication → Sign-in method**: đảm bảo **Google** đã được bật (*Enabled*).
- Trong Firebase Console → **Authentication → Settings → Authorized domains**: thêm tên miền `thanhnv-3702.github.io` (cùng `localhost` có sẵn) để cửa sổ đăng nhập Google hoạt động mượt trên web công khai.
