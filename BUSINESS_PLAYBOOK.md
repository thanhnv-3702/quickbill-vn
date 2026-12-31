# QuickBill VN — Cẩm Nang Kiếm Tiền Thực Chiến (A–Z)

Tài liệu này là kế hoạch hành động thực tế giúp bạn đưa **QuickBill VN** từ mã nguồn trên máy tính thành sản phẩm có khách hàng trả tiền thật, **chi phí cố định 0đ/tháng**, minh bạch, hợp pháp và không spam.

---

## Phần 1: Thiết lập thu tiền trong 5 phút

QuickBill VN được thiết kế để không cần thuê VPS, không cần database, không cần cổng thanh toán trung gian thu phí hoa hồng. Bạn nhận tiền **100% trực tiếp vào tài khoản ngân hàng cá nhân** qua VietQR.

### Bước 1: Đổi thông tin nhận tiền trong `src/config/owner.ts` (2 phút)

Mở file `src/config/owner.ts` và sửa 3 nhóm thông tin:

1. **Tài khoản ngân hàng & Zalo (`payment`):**
   - `bankBin`: Tra đúng mã BIN 6 số trong `src/data/banks.ts` (VD: MBBank `970422`, Vietcombank `970436`, Techcombank `970407`, ACB `970416`, VPBank `970432`).
   - `bankShortName`: Tên ngân hàng hiển thị cho khách (VD: `MBBank`, `Vietcombank`).
   - `accountNumber`: Số tài khoản nhận tiền của bạn.
   - `accountName`: Họ tên chủ tài khoản **VIẾT HOA, KHÔNG DẤU** (khớp tên trên app ngân hàng để khách yên tâm khi quét QR).
   - `zaloPhone` & `zaloUrl`: Số Zalo và link `https://zalo.me/<so-dien-thoai>` để khách gửi ảnh chuyển khoản và nhận mã kích hoạt.
2. **Bảng giá (`pricing`):**
   - Mặc định đang tối ưu cho giai đoạn mở bán: `lifetimeSale: 99000` (giá gốc `299000`), `yearlyPrice: 149000`, `whiteLabelPrice: 1990000`.
   - Giữ nguyên `99000` cho 50–100 khách hàng đầu tiên để dễ chốt đơn và lấy phản hồi.
3. **Khóa bản quyền (`licensePublicKey`):**
   - Chạy `npm run license:keygen -- --force` nếu bạn muốn tạo cặp khóa Ed25519 hoàn toàn mới thuộc quyền sở hữu duy nhất của bạn, sau đó dán `publicKey` mới vào `OWNER_CONFIG.licensePublicKey`.
   - **Quan trọng:** Sao lưu file `tools/license-cli/private.key` vào Google Drive riêng tư hoặc trình quản lý mật khẩu. Mất file này sẽ không tạo thêm được mã khớp với bản web đang chạy.

### Bước 2: Deploy 0đ lên Cloudflare Pages hoặc Vercel (2 phút)

- Đẩy code lên GitHub (chọn **Private Repository**).
- **Cloudflare Pages** (ưu tiên vì miễn phí băng thông không giới hạn):
  - Kết nối Git → Build command: `npm run build` → Output directory: `dist`.
  - File `public/_redirects` đã cấu hình sẵn SPA routing.
- **Vercel:**
  - Import repo → Vercel tự đọc `vercel.json` → bấm **Deploy**.

### Bước 3: Tên miền riêng (Tùy chọn)

- **Ngày 1–7:** Có thể dùng ngay đường dẫn miễn phí dạng `quickbill-vn.pages.dev` hoặc `quickbill-vn.vercel.app` để kiểm chứng thị trường, không cần tốn tiền trước.
- **Khi đã có 3–5 đơn hàng đầu tiên:** Mua tên miền `.com` (~250.000đ–300.000đ/năm) hoặc `.vn` (~550.000đ–650.000đ/năm) như `taohoadonnhanh.vn`, `billqr.vn`… rồi trỏ thẳng vào Cloudflare Pages / Vercel (SSL HTTPS miễn phí trọn đời).

### Bước 4: Tự test toàn bộ luồng trước khi bán (1 phút)

1. Mở link web vừa deploy trên điện thoại (iPhone & Android).
2. Vào mục **Nâng cấp Pro** → mở app ngân hàng của chính bạn quét thử mã VietQR xem có tự điền đúng **STK, tên chủ tài khoản, số tiền 99.000đ và nội dung** hay không.
3. Chạy thử lệnh tạo mã trên máy tính:
   ```bash
   npm run license:create -- --customer "Test Shop" --plan lifetime
   ```
4. Copy mã `QB1....` vừa in ra, dán vào ô **Nhập mã kích hoạt** trên web → bấm **Kích hoạt** → xác nhận chuyển sang trạng thái Pro (mất watermark, mở khóa lưu không giới hạn sản phẩm/khách hàng).

---

## Phần 2: 3 Kênh Doanh Thu Thực Chiến

Đừng chỉ trông chờ vào một nguồn thu duy nhất. QuickBill VN kết hợp tốt mô hình **Sản phẩm giá rẻ dễ mua (Pro) + Dịch vụ giá trị cao (White-Label) + Thu nhập bổ trợ (Affiliate/Cross-sell)**.

### Kênh 1: Bán gói Pro 99.000đ trọn đời (Early Bird) → 199.000đ

Đây là kênh tạo dòng tiền nhanh nhất vì mức giá **99.000đ** (chỉ bằng 2 ly trà sữa) gần như xóa bỏ rào cản đắn đo của chủ shop nhỏ và freelancer.

- **Tại sao khách sẵn sàng trả tiền?**
  - Bản miễn phí cho tạo hóa đơn & VietQR đầy đủ để khách thấy ngay giá trị thật, nhưng giới hạn lưu **5 sản phẩm** và **5 khách hàng** (`OWNER_CONFIG.freeLimits`) cùng dòng watermark nhỏ ở chân phiếu.
  - Khi bán được vài đơn, khách muốn **gỡ watermark cho chuyên nghiệp** và **lưu sẵn danh mục sản phẩm/khách quen** để lần sau chọn 1 chạm là ra bill.
  - Lợi thế cạnh tranh cực mạnh: **trả 1 lần dùng trọn đời**, không lo phí duy trì 150.000đ–300.000đ/tháng như các phần mềm quản lý bán hàng cồng kềnh.
- **Lộ trình giá & Mục tiêu doanh thu:**
  - **Giai đoạn 1 (Early Bird — 50 đến 100 khách đầu):** Bán **99.000đ** trọn đời → **4.950.000đ – 9.900.000đ**.
  - **Giai đoạn 2 (Giá tiêu chuẩn sau khi có feedback):** Sửa `lifetimeSale: 199000` trong `src/config/owner.ts` và deploy lại. Với 100 khách tiếp theo → **19.900.000đ**.
  - **Tổng mục tiêu 100 user đầu (kết hợp Early Bird & giá mới):** **10.000.000đ – 20.000.000đ** lợi nhuận ròng (chi phí hosting 0đ).

### Kênh 2: Dịch vụ White-Label / Setup bản riêng cho cửa hàng & đại lý (1.500.000đ – 3.000.000đ/khách)

Chỉ cần chốt **3–5 khách White-Label/tháng** là bạn đã có thêm **6–15 triệu VNĐ** đều đặn.

- **Khách hàng mục tiêu:**
  - Cửa hàng điện lạnh, sửa chữa điện nước/máy tính, gara ô tô, tiệm nội thất, đại lý vật liệu xây dựng, phòng khám tư, spa, studio chụp ảnh, xưởng in ấn.
  - Họ có từ 2–10 nhân viên, muốn nhân viên mở link riêng kiểu `baogia.dienlanhminhtam.vn` có sẵn **logo, màu nhận diện, thông tin cửa hàng, STK công ty cố định** (nhân viên không sửa nhầm sang STK cá nhân) và **bảng giá dịch vụ nạp sẵn**.
- **Gói dịch vụ đề xuất:**
  - **Gói Cơ bản (1.500.000đ – 1.990.000đ):** Đổi tên app, gắn logo & màu thương hiệu, khóa cố định STK nhận tiền của chủ shop, nạp sẵn 20–30 dịch vụ/sản phẩm mẫu, deploy lên subdomain riêng (`hoadon.tenkhach.vn`), mở sẵn bản Pro vĩnh viễn cho mọi nhân viên.
  - **Gói Nâng cao (2.500.000đ – 3.000.000đ):** Bao gồm Gói Cơ bản + tùy biến bố cục phiếu in/báo giá riêng theo mẫu có sẵn của cửa hàng + hướng dẫn sử dụng trực tiếp cho nhân viên qua Zalo/Meet.
- **Chi phí & thời gian của bạn:** Tạo một nhánh/repo riêng từ QuickBill VN, chỉnh `owner.ts` + logo + dữ liệu mặc định, deploy lên Cloudflare Pages miễn phí. Làm quen tay chỉ mất **2–4 giờ/khách**.

### Kênh 3: Affiliate & Cross-sell hợp pháp (Thu nhập thụ động bổ sung)

Chủ shop sử dụng QuickBill VN luôn có các nhu cầu đi kèm rất rõ ràng. Bạn có thể gợi ý thêm một cách **tinh tế, minh bạch** (đặt ở trang hướng dẫn, tin nhắn chăm sóc Zalo hoặc mục "Gợi ý hữu ích cho chủ shop" — không pop-up làm phiền khi họ đang xuất hóa đơn):

1. **Thiết bị bán hàng (Shopee Affiliate / TikTok Shop Affiliate):**
   - Máy in bill nhiệt K80 Bluetooth (in trực tiếp từ điện thoại), giấy in nhiệt, bảng mica quét mã QR để quầy thu ngân.
   - Hoa hồng thường từ 3%–10%/đơn (đặc biệt dễ chốt khi bạn quay clip test in bill QuickBill ra máy in nhiệt thật).
2. **Dịch vụ thiết kế Web / Landing Page / Mini-app:**
   - Nhiều chủ shop hỏi làm web giới thiệu cửa hàng, bảng giá online hoặc nâng cấp phần mềm quản lý tồn kho. Bạn có thể tự nhận làm (3–10 triệu/dự án) hoặc giới thiệu cho đối tác uy tín để nhận hoa hồng giới thiệu 10%–20%.
3. **Phần mềm kế toán / Hóa đơn điện tử chuẩn thuế:**
   - Khi cửa hàng của khách phát triển lên hộ kinh doanh kê khai hoặc doanh nghiệp cần xuất hóa đơn đỏ VAT có mã cơ quan thuế, giới thiệu họ sang các nhà cung cấp hóa đơn điện tử uy tín (qua chương trình cộng tác viên chính thức). Điều này vừa hợp pháp, vừa giúp bạn giữ uy tín lâu dài.

---

## Phần 3: Bộ Kịch Bản Marketing Copy-Dùng-Ngay

> **Nguyên tắc đạo đức & hiệu quả:** Không rải link spam ở comment dạo, không giật tít sai sự thật. Hãy chia sẻ đúng tinh thần **"công cụ miễn phí giải quyết nỗi đau thật"**. Người dùng trải nghiệm thấy tiện sẽ tự quay lại hỏi mua bản Pro.

### 1. Hai mẫu bài đăng Group Facebook

#### Mẫu A — Dành cho Group Chủ shop online, bán hàng Facebook/Zalo, kinh doanh nhỏ

```text
Mình mới làm một trang web nhỏ miễn phí giúp tạo phiếu hóa đơn bán lẻ kèm mã VietQR gửi khách qua Zalo trong 30 giây — chia sẻ lại cho anh/chị chủ shop nào đang hay phải cộng tay bằng máy tính rồi nhắn số tài khoản cho khách.

Trước đây người nhà mình bán hàng online hay gặp mấy cảnh khá mất thời gian:
- Khách chốt 3–4 món, phải ngồi bấm máy tính cộng tay dễ nhầm số.
- Gửi số tài khoản riêng, khách gõ nhầm số tiền hoặc quên ghi nội dung nên đối soát rất mệt.
- Mua phần mềm bán hàng thì hàng tháng tốn vài trăm nghìn mà nhiều tính năng chẳng dùng tới.

Mình làm gọn lại thành công cụ web chạy thẳng trên điện thoại:
✅ Không cần tải app, không cần đăng ký tài khoản.
✅ Nhập món hàng + số lượng → tự tính tổng tiền, chiết khấu, phí ship.
✅ Tự tạo mã VietQR đã điền sẵn đúng số tiền & nội dung chuyển khoản (khách chỉ việc quét là chuyển, không cần gõ tay).
✅ Xuất thành ảnh rõ nét gửi thẳng vào Zalo/Messenger hoặc bấm in ra giấy.
✅ Toàn bộ dữ liệu lưu ngay trên máy của anh/chị, không gửi lên server nào nên yên tâm bảo mật danh sách khách hàng.

Link dùng thử miễn phí mình để dưới bình luận để bài đỡ bị bóp tương tác nhé. Anh/chị dùng thử thấy cần thêm tính năng gì cứ góp ý giúp mình cải thiện thêm ạ!
```

*(Lưu ý: Đăng bài kèm **1–2 ảnh chụp màn hình thật** mẫu hóa đơn có mã VietQR sắc nét. Đợi 1–2 phút rồi mới thả link ở bình luận đầu tiên kèm dòng: "Link dùng miễn phí tại đây ạ: https://thanhnv-3702.github.io/quickbill-vn/".)*

#### Mẫu B — Dành cho Group Freelancer, Thợ điện lạnh/sửa chữa, Nội thất/Thi công, Kế toán nội bộ

```text
Chia sẻ anh/em làm dịch vụ (điện lạnh, sửa chữa, thi công, freelancer...) một tool web miễn phí làm Báo giá / Phiếu nghiệm thu kèm mã QR chuyển khoản ngay trên điện thoại.

Đi làm ngoài công trình hay sửa chữa tại nhà khách, nhiều lúc cần gửi gấp bảng báo giá hoặc phiếu thanh toán mà bật laptop mở Word/Excel rất bất tiện, còn nhắn tin chữ rời rạc trên Zalo thì nhìn kém chuyên nghiệp, dễ sót hạng mục.

Tool này mình làm tối giản để thao tác bằng 1 tay trên điện thoại:
1. Chuyển nhanh giữa mẫu "Báo giá" và "Hóa đơn / Phiếu thanh toán".
2. Lưu sẵn danh sách các hạng mục hay làm (VD: vệ sinh máy lạnh, nạp gas, công thiết kế...) để lần sau chạm 1 cái là nhảy giá.
3. Gắn sẵn mã VietQR tự điền chính xác tổng tiền — khách quét 3 giây là xong, hạn chế tối đa chuyển nhầm hoặc quên thanh toán.
4. Xuất ảnh PNG đẹp mắt hoặc lưu PDF gửi khách ngay trên Zalo.
5. Chạy 100% trên trình duyệt, không bắt đăng nhập, dữ liệu nằm hoàn toàn trên máy mình.

Mình để link dùng miễn phí ở bình luận đầu tiên. Anh/em dùng thực tế nếu thấy thiếu mẫu gì cho ngành của mình cứ comment để mình cập nhật thêm nhé!
```

---

### 2. Kịch bản Video TikTok / Facebook Reels 30 giây (Quay màn hình thực tế)

**Chuẩn bị:** Quay màn hình điện thoại bằng tính năng Screen Recording có sẵn (iOS/Android), đặt giao diện sáng rõ, chèn chữ to ở phần trên màn hình, lồng giọng đọc tự nhiên (không cần lộ mặt).

| Mốc thời gian | Hình ảnh trên màn hình | Lời thoại (Voice-over) |
| :--- | :--- | :--- |
| **0:00 – 0:04** *(Hook)* | Chụp 1 tin nhắn Zalo cũ gõ tay lộn xộn gạch chéo đỏ → chuyển nhanh sang ảnh hóa đơn QuickBill đẹp nét có mã VietQR. | *"Bán hàng online mà vẫn nhắn tay từng món rồi gửi số tài khoản thế này thì quá mất thời gian! Xem cách tạo bill kèm QR trong 15 giây nè."* |
| **0:04 – 0:11** *(Demo phần 1)* | Mở web QuickBill trên trình duyệt điện thoại. Chọn nhanh 2 sản phẩm mẫu, đổi số lượng, nhập thêm phí ship 30k. | *"Mở web lên, không cần tải app hay đăng nhập gì hết. Chọn món, nhập số lượng, phí ship — hệ thống tự cộng tổng chuẩn từng đồng."* |
| **0:11 – 0:19** *(Demo phần 2)* | Kéo xuống thấy mã VietQR tự cập nhật đúng tổng tiền. Bấm nút **Lưu ảnh PNG** → mở Zalo gửi ảnh hóa đơn vào khung chat. | *"Hay nhất là mã VietQR tự điền sẵn đúng tổng tiền luôn. Bấm lưu ảnh rồi gửi thẳng qua Zalo, khách chỉ cần quét là chuyển đúng số tiền, khỏi sợ gõ nhầm."* |
| **0:19 – 0:26** *(Giá trị)* | Mở nhanh chế độ **Báo giá** / chỉ vào dòng thông báo lưu trên máy. | *"Có cả mẫu Báo giá cho anh em thợ và freelancer. Dùng miễn phí, dữ liệu lưu ngay trên máy mình nên cực kỳ yên tâm."* |
| **0:26 – 0:30** *(CTA)* | Mũi tên chỉ lên link bio hoặc chữ to: **"Link dùng thử miễn phí ở Bio / Bình luận"**. | *"Mình để link dùng miễn phí ở phần tiểu sử nhé, anh chị chủ shop lưu video lại khi cần dùng ngay!"* |

---

### 3. Kịch bản tin nhắn Zalo chốt đơn & gửi mã bản quyền Pro

#### Tình huống A: Khách nhắn hỏi nâng cấp Pro

```text
Chào anh/chị ạ! Cảm ơn anh/chị đã trải nghiệm QuickBill VN 😊

Gói QuickBill Pro hiện đang có ưu đãi mở bán là 99.000đ — thanh toán 1 lần dùng trọn đời (không thu phí hàng tháng), bao gồm:
✅ Gỡ hoàn toàn chữ/watermark ở cuối hóa đơn
✅ Lưu không giới hạn danh mục sản phẩm & khách hàng quen
✅ Mở khóa đầy đủ mẫu hóa đơn / báo giá chuyên nghiệp

Để kích hoạt, anh/chị chỉ cần quét mã VietQR ngay trong mục "Nâng cấp Pro" trên web (hoặc chuyển khoản 99.000đ tới STK 00668814001 - TPBank - NGUYEN VAN THANH, nội dung: PRO [SĐT của anh/chị]).

Chuyển xong anh/chị gửi ảnh biên lai qua đây, em cấp mã kích hoạt ngay trong 1–2 phút ạ!
```

#### Tình huống B: Đã nhận tiền → Chạy CLI & gửi mã cho khách

Chạy lệnh trên máy tính của bạn:
```bash
npm run license:create -- --customer "Ten Khach 0909xxxxxx" --plan lifetime
```
Lệnh sẽ in sẵn mẫu tin nhắn. Bạn copy và gửi kèm lời nhắn thân thiện:

```text
Em đã nhận đủ 99.000đ từ anh/chị ạ. Cảm ơn anh/chị đã ủng hộ QuickBill VN! 🙏

Đây là mã kích hoạt bản quyền Pro (Trọn đời) của anh/chị:
[DÁN MÃ QB1.xxxx.xxxx TẠI ĐÂY]

👉 Hướng dẫn kích hoạt (10 giây):
1. Mở QuickBill VN trên trình duyệt hay dùng → bấm nút "Nâng cấp Pro"
2. Dán đoạn mã phía trên vào ô "Nhập mã kích hoạt"
3. Bấm "Kích hoạt" là dùng được ngay ạ.

Anh/chị lưu lại tin nhắn này phòng khi đổi điện thoại hoặc xóa lịch sử trình duyệt cần nhập lại nhé. Trong quá trình dùng có cần hỗ trợ gì cứ nhắn trực tiếp cho em ạ!
```

#### Tình huống C: Chăm sóc sau 3 ngày (Lấy feedback & mở cơ hội White-Label)

```text
Chào anh/chị, không biết mấy hôm nay mình dùng QuickBill Pro tạo hóa đơn cho khách có thuận tiện không ạ?

Nếu có điểm nào chưa mượt hoặc cần thêm chi tiết gì trên phiếu, anh/chị cứ góp ý thoải mái để em nâng cấp thêm nhé.

(À, nếu sau này cửa hàng mình có nhiều nhân viên và muốn làm 1 bản riêng gắn sẵn logo + tên miền riêng + khóa cố định STK của chủ shop thì nhắn em tư vấn thêm ạ. Chúc anh/chị buôn may bán đắt! 🌟)
```

---

## Phần 4: Lộ trình thực thi 14 ngày từ 0 đến những đơn hàng đầu tiên

Mục tiêu 14 ngày không phải là "làm cho hoàn hảo", mà là **đưa sản phẩm ra trước mắt người dùng thật nhanh nhất** và **thu về 10 đơn Pro đầu tiên + 1–2 khách tiềm năng White-Label**.

### Ngày 1 – Ngày 2: Setup, Kiểm thử & Deploy

- [ ] Cập nhật đầy đủ `src/config/owner.ts` (STK, mã BIN ngân hàng, tên chủ tài khoản, số/link Zalo).
- [ ] Tạo cặp khóa Ed25519 riêng (`npm run license:keygen -- --force`), cập nhật `licensePublicKey` vào `src/config/owner.ts` và sao lưu an toàn `tools/license-cli/private.key`.
- [ ] Chạy `npm test` và `npm run build` đảm bảo không có lỗi.
- [ ] Deploy lên Cloudflare Pages hoặc Vercel.
- [ ] Tự test thực tế trên 2 điện thoại (iOS + Android): tạo hóa đơn, lưu PNG, quét thử VietQR (chuyển thử 2.000đ kiểm tra thông tin), tạo mã Pro bằng `npm run license:create` và kích hoạt thành công.
- [ ] Chụp 3–4 ảnh mẫu hóa đơn & báo giá đẹp (dùng dữ liệu mẫu thật sinh động như shop quần áo, tiệm điện lạnh, freelancer thiết kế) để chuẩn bị làm nội dung chia sẻ.

### Ngày 3 – Ngày 5: Seeding hữu ích & Quay Video Demo

- [ ] Lập danh sách **10 Group Facebook** đúng tệp (chủ shop bán lẻ, kinh doanh online, hội thợ điện lạnh/điện nước, cộng đồng freelancer, kế toán nội bộ) — đọc kỹ nội quy từng nhóm trước khi đăng.
- [ ] Đăng **Mẫu A** hoặc **Mẫu B** vào 2–3 group/ngày (tối đa 5–6 group trong 3 ngày, tuyệt đối không copy-paste ồ ạt 10 group cùng lúc để tránh bị Facebook khóa tính năng).
- [ ] Quay **2 video màn hình 30 giây** theo kịch bản Phần 3:
  - Video 1: Góc nhìn chủ shop bán hàng Zalo (hóa đơn bán lẻ + VietQR).
  - Video 2: Góc nhìn thợ dịch vụ / freelancer (báo giá nhanh trên điện thoại).
- [ ] Đăng chéo cả 2 video lên TikTok, Facebook Reels và YouTube Shorts (nhớ gắn link web ở Bio hoặc bình luận ghim).
- [ ] Trả lời 100% bình luận nhanh và lịch sự trong vòng 15–30 phút sau khi đăng.

### Ngày 6 – Ngày 10: Thu thập Feedback & Chốt 10 đơn Pro đầu tiên

- [ ] Ghi lại toàn bộ câu hỏi/góp ý của người dùng miễn phí vào một danh sách (VD: muốn thêm chữ ký, muốn sửa ghi chú chân trang, muốn thêm ngân hàng…). Ưu tiên sửa các lỗi gây cản trở ngay trong ngày.
- [ ] Hỗ trợ nhanh qua Zalo khi có khách hỏi về bản Pro; dùng đúng kịch bản chốt đơn ở Phần 3.
- [ ] Lưu lại nhật ký bán hàng (file `tools/license-cli/issued-licenses.log.jsonl` tự động ghi nhận mỗi lần chạy `npm run license:create`).
- [ ] Sau khi chốt được 3–5 khách đầu, xin phép chụp lại đoạn tin nhắn khen/góp ý (che tên & SĐT khách) để làm bằng chứng tin cậy cho các bài chia sẻ tiếp theo.
- [ ] **Mốc kiểm tra Ngày 10:** Đạt ít nhất **10 đơn Pro (990.000đ)** để xác nhận sản phẩm thực sự giải quyết đúng nhu cầu thị trường.

### Ngày 11 – Ngày 14: Chào bán gói White-Label & Tối ưu chuyển đổi

- [ ] Tạo **1 bản demo White-Label** mẫu cho một ngành dễ chốt (ví dụ: dịch vụ điện lạnh hoặc spa — gắn logo mẫu, bảng giá dịch vụ nạp sẵn) và quay 1 clip 30 giây giới thiệu riêng cho chủ cửa hàng có từ 2 nhân viên trở lên.
- [ ] Nhắn tin chăm sóc lại toàn bộ khách đã mua gói Pro (dùng Tình huống C ở Phần 3) để hỏi thăm trải nghiệm và giới thiệu nhẹ dịch vụ White-Label.
- [ ] Chủ động tiếp cận lịch sự 10–15 chủ tiệm/cửa hàng quen biết hoặc trong mạng lưới địa phương (thợ sửa chữa, tiệm hoa, cửa hàng vật liệu, gara xe) gửi họ dùng thử miễn phí trước, sau đó đề xuất làm bản riêng gắn tên cửa hàng nếu họ thích.
- [ ] Tối ưu tiêu đề & mô tả trang (`index.html`) theo các cụm từ người Việt hay tìm trên Google: *"tạo hóa đơn bán lẻ online miễn phí"*, *"tạo báo giá kèm mã VietQR"*, *"phiếu tính tiền gửi Zalo"*.
- [ ] Đánh giá lại số liệu sau 14 ngày:
  - Tổng lượt truy cập & số người nhắn Zalo.
  - Tổng doanh thu gói Pro + số khách quan tâm White-Label.
  - Quyết định thời điểm mua tên miền riêng (`.vn`/`.com`) và kế hoạch nâng giá Early Bird từ **99.000đ → 199.000đ** sau khi chạm mốc 50–100 khách đầu.

---

### Checklist KPI Thực Tế Sau 14 Ngày

| Chỉ số | Mục tiêu tối thiểu | Mục tiêu tốt |
| :--- | :--- | :--- |
| Bài chia sẻ giá trị trên Group | 5 bài | 8–10 bài |
| Video ngắn (TikTok / Reels / Shorts) | 3 video | 6–8 video |
| Khách mua gói Pro (99.000đ) | 5–10 đơn | 20–30 đơn |
| Khách hỏi / chốt gói White-Label | 1–2 khách hỏi | 1–2 khách chốt (1,5tr–3tr/đơn) |
| Chi phí server / hosting | **0đ** | **0đ** |

---

### Lưu ý quan trọng về pháp lý & minh bạch

1. **Minh bạch loại chứng từ:** Luôn ghi rõ QuickBill VN tạo **phiếu bán hàng, bảng báo giá và biên nhận thanh toán nội bộ**, không phải hóa đơn điện tử có mã cơ quan thuế.
2. **Bảo vệ dữ liệu cá nhân:** Không thu thập hay chia sẻ trái phép thông tin khách hàng; giữ an toàn file `tools/license-cli/private.key` và `issued-licenses.log.jsonl`.
3. **Kê khai thuế khi doanh thu tăng:** Khi doanh thu từ bán phần mềm/dịch vụ cá nhân đạt ngưỡng phải kê khai theo quy định pháp luật hiện hành, thực hiện nghĩa vụ thuế đầy đủ để kinh doanh bền vững lâu dài.
