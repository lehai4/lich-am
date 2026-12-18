# Lịch âm & Nhắc việc gia đình (PWA)

Lịch âm Việt Nam kèm nhắc giỗ, sinh nhật, kỷ niệm, hạn giấy tờ và hoá đơn định kỳ. Cài được ra màn hình chính và chạy khi không có mạng. Có thể tạo **gia đình dùng chung** để cả nhà cùng xem, cùng thêm nhắc việc và cùng nhận **thông báo đẩy lúc 7h sáng**, kể cả khi không mở app.

## Tính năng

- **Hôm nay**: tờ lịch dương và âm, can chi ngày/tháng/năm, giờ hoàng đạo, ngày lễ; danh sách việc sắp tới kèm đếm ngược.
- **Lịch tháng**: ngày âm dưới mỗi ngày dương, mùng 1 và rằm tô đỏ, ngày lễ, biểu tượng nhắc việc. Bấm vào một ngày để xem chi tiết hoặc thêm nhắc việc.
- **Nhắc việc**: Giỗ, Sinh nhật, Kỷ niệm, Hạn giấy tờ, Hoá đơn, Cúng lễ… theo âm hoặc dương lịch; lặp hằng năm, hằng tháng hoặc một lần.
  - Giỗ ngày 30 mà năm đó tháng thiếu thì tự dời về ngày 29. Không tính tháng nhuận.
  - Ghi "giỗ đầu", "giỗ hết", "61 tuổi"… nếu nhập năm.
- **Đổi ngày** âm ↔ dương, có tháng nhuận.
- **Thêm vào lịch điện thoại (.ics)**: điện thoại tự báo lúc 8h sáng trước N ngày và 7h đúng ngày, kể cả khi không mở app. Ngày âm được tính sẵn ra ngày dương cho 10 năm tới.
- **Gia đình dùng chung** (cần cài Firebase, xem bên dưới): tạo gia đình, gửi mã mời 8 ký tự hoặc link cho người nhà. Ai thêm, sửa, xoá thì máy khác thấy ngay. Chủ nhóm đổi được mã mời và mời người ra.
- **Thông báo đẩy**: khoảng 7h–8h sáng mỗi ngày, máy chủ gửi danh sách việc cần nhớ tới mọi máy trong gia đình đã bật thông báo, kể cả khi app đang đóng.
- **Thông báo khi mở app** (khi chưa vào gia đình): lần đầu mở app mỗi ngày sẽ báo các việc cần nhớ.
- **Sao lưu / Khôi phục** ra file JSON.

## Cấu trúc

```
index.html             giao diện
engine.js              bộ máy nhắc việc (dùng chung cho app và máy chủ)
lunar.js               bộ đổi âm ↔ dương lịch (thuật toán thiên văn của Hồ Ngọc Đức, múi giờ +7)
cloud.js               kết nối Firebase: đăng nhập ẩn danh, Firestore, lấy mã nhận thông báo
firebase-config.js     cấu hình Firebase công khai của app (bạn điền)
firestore.rules        quy tắc bảo mật Firestore (dán vào Firebase Console)
api/family.js          tạo / vào / rời gia đình, đổi mã mời, mời ra
api/cron.js            chạy mỗi sáng: tính việc hôm nay, gửi thông báo đẩy
api/test-push.js       gửi thử thông báo đẩy tới máy của mình
vercel.json            lịch chạy cron (0h UTC = 7h sáng giờ VN)
manifest.webmanifest   thông tin cài app
sw.js                  service worker (offline + nhận thông báo đẩy)
icons/                 icon các cỡ
```

## Đưa lên web (GitHub + Vercel)

1. Đẩy thư mục này lên GitHub.
2. Trên Vercel: *Add New → Project*, import repo, **Framework Preset** chọn `Other`, Build Command và Output Directory để trống. Nếu app nằm trong thư mục con của repo, chọn đúng **Root Directory**.
3. Muốn dùng gia đình và thông báo đẩy: làm thêm mục **Cài Firebase** bên dưới. Không làm thì app vẫn chạy như cũ, chỉ lưu trên từng máy.
4. Khi sửa app: tăng `VERSION` trong `sw.js` (ví dụ `v1` → `v2`) trước khi push, để máy đã cài nhận bản mới.

## Cài Firebase (gia đình + thông báo đẩy)

Firebase gói miễn phí (Spark) là đủ, không cần thẻ. Làm một lần, khoảng 10 phút.

1. Vào [console.firebase.google.com](https://console.firebase.google.com) → **Create a project** (tắt Google Analytics cũng được).
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable.** App dùng đăng nhập ẩn danh nên người nhà không cần tài khoản Google.
3. **Build → Firestore Database → Create database**, chọn vùng `asia-southeast1` (Singapore), chế độ **production**. Sang tab **Rules**, xoá hết rồi dán toàn bộ nội dung file `firestore.rules` → **Publish**.
4. **Project settings (⚙️) → General → Your apps → biểu tượng Web `</>`**, đặt tên rồi bấm Register. Chép các giá trị trong `firebaseConfig` vào `firebase-config.js`. Đây là khoá công khai, được phép đẩy lên GitHub.
5. **Project settings → Cloud Messaging → Web Push certificates → Generate key pair.** Chép chuỗi khoá vào `VAPID_KEY` trong `firebase-config.js`.
6. **Project settings → Service accounts → Generate new private key**: tải về một file JSON. **File này là khoá bí mật: không đẩy lên GitHub, không gửi cho ai.**
7. Trên Vercel → project → **Settings → Environment Variables**, thêm 2 biến:
   - `FIREBASE_SERVICE_ACCOUNT`: mở file JSON ở bước 6, dán **toàn bộ nội dung** vào.
   - `CRON_SECRET`: một chuỗi ngẫu nhiên dài tuỳ ý (ví dụ gõ bừa 32 ký tự). Vercel dùng nó để chỉ mình Vercel gọi được cron.

   Xong thì xoá file JSON trên máy đi.
8. Commit, push `firebase-config.js` lên GitHub. Vercel tự build lại; nếu bạn thêm biến môi trường sau lần build cuối, vào **Deployments → Redeploy**.

**Kiểm tra:**
- Mở app từ biểu tượng trên màn hình chính → **Nhắc việc → Tạo gia đình**. Nhắc việc đang có trên máy được chuyển lên gia đình.
- Bấm **Bật thông báo đẩy**, cho phép. Bấm **Gửi thử thông báo đẩy** rồi thoát ngay ra màn hình chính: khoảng 8 giây sau sẽ có thông báo.
- Thử cron: Vercel → project → **Settings → Cron Jobs → Run**. Có việc hôm nay thì mọi máy đã bật sẽ nhận thông báo.
- Mời người nhà: **Gửi lời mời** (Zalo, Messenger…). Họ mở link, cài app ra màn hình chính rồi vào bằng mã mời, sau đó tự bấm **Bật thông báo đẩy** trên máy họ.

**Lưu ý:**
- iPhone cần iOS 16.4 trở lên và phải mở app từ biểu tượng trên màn hình chính thì mới nhận được thông báo đẩy.
- Gói miễn phí của Vercel chạy cron 1 lần mỗi ngày, có thể lệch trong vòng 1 giờ, nên thông báo đến trong khoảng 7h–8h sáng.
- Đăng nhập ẩn danh gắn với từng máy. Nếu xoá app hoặc xoá dữ liệu Safari, chỉ cần vào lại bằng mã mời; danh sách chung vẫn còn.
- Người cuối cùng rời gia đình thì danh sách chung bị xoá (app hỏi giữ lại 1 bản trên máy).

## Cài và dùng trên điện thoại

| Thiết bị | Cài app | Đưa nhắc việc vào lịch máy |
|---|---|---|
| iPhone | Safari → Chia sẻ ↑ → *Thêm vào MH chính* | Bấm *Thêm vào lịch điện thoại* → *Thêm tất cả* |
| Android | Chrome → menu ⋮ → *Cài đặt ứng dụng* | Bấm nút, mở file `.ics` bằng app Lịch. Nếu Google Calendar không mở được file, vào calendar.google.com trên máy tính → Cài đặt → *Nhập* |

Sau khi thêm hoặc sửa nhắc việc, xuất lại file `.ics`. Mỗi lịch nhắc có mã riêng, nhưng không phải ứng dụng lịch nào cũng dựa vào mã đó để cập nhật. Nếu thấy bị trùng, mẹo là nhập vào một lịch riêng (ví dụ tạo lịch tên "Lịch âm"); lần sau chỉ cần xoá lịch đó rồi nhập lại.

## Giới hạn

- Chưa vào gia đình thì dữ liệu chỉ lưu trên từng máy; dùng Sao lưu / Khôi phục để chuyển.
- Thông báo đẩy chỉ gửi 1 lần mỗi sáng, chưa chọn được giờ riêng cho từng nhắc việc. Muốn nhắc đúng giờ cụ thể thì dùng file `.ics`.
- Bộ tính âm lịch đúng trong khoảng năm 1900–2100.
