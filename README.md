# Lịch âm & Nhắc việc gia đình (PWA)

Lịch âm Việt Nam kèm nhắc giỗ, sinh nhật, kỷ niệm, hạn giấy tờ và hoá đơn định kỳ. Cài được ra màn hình chính và chạy khi không có mạng. App tự tính âm lịch, không gọi máy chủ nào.

## Tính năng

- **Hôm nay**: tờ lịch dương và âm, can chi ngày/tháng/năm, giờ hoàng đạo, ngày lễ; danh sách việc sắp tới kèm đếm ngược.
- **Lịch tháng**: ngày âm dưới mỗi ngày dương, mùng 1 và rằm tô đỏ, ngày lễ, biểu tượng nhắc việc. Bấm vào một ngày để xem chi tiết hoặc thêm nhắc việc.
- **Nhắc việc**: Giỗ, Sinh nhật, Kỷ niệm, Hạn giấy tờ, Hoá đơn, Cúng lễ… theo âm hoặc dương lịch; lặp hằng năm, hằng tháng hoặc một lần.
  - Giỗ ngày 30 mà năm đó tháng thiếu thì tự dời về ngày 29. Không tính tháng nhuận.
  - Ghi "giỗ đầu", "giỗ hết", "61 tuổi"… nếu nhập năm.
- **Đổi ngày** âm ↔ dương, có tháng nhuận.
- **Thêm vào lịch điện thoại (.ics)**: điện thoại tự báo lúc 8h sáng trước N ngày và 7h đúng ngày, kể cả khi không mở app. Ngày âm được tính sẵn ra ngày dương cho 10 năm tới.
- **Thông báo khi mở app**: lần đầu mở app mỗi ngày sẽ báo các việc cần nhớ.
- **Sao lưu / Khôi phục**: gửi file cho người nhà để gộp danh sách.

## Cấu trúc

```
index.html             giao diện + logic nhắc việc
lunar.js               bộ đổi âm ↔ dương lịch (thuật toán thiên văn của Hồ Ngọc Đức, múi giờ +7)
manifest.webmanifest   thông tin cài app
sw.js                  service worker (chạy offline)
icons/                 icon các cỡ
```

## Đưa lên web (GitHub + Vercel)

1. Đẩy thư mục này lên GitHub.
2. Trên Vercel: *Add New → Project*, import repo, **Framework Preset** chọn `Other`, Build Command và Output Directory để trống. Nếu app nằm trong thư mục con của repo, chọn đúng **Root Directory**.
3. Khi sửa app: tăng `VERSION` trong `sw.js` (ví dụ `v1` → `v2`) trước khi push, để máy đã cài nhận bản mới.

## Cài và dùng trên điện thoại

| Thiết bị | Cài app | Đưa nhắc việc vào lịch máy |
|---|---|---|
| iPhone | Safari → Chia sẻ ↑ → *Thêm vào MH chính* | Bấm *Thêm vào lịch điện thoại* → *Thêm tất cả* |
| Android | Chrome → menu ⋮ → *Cài đặt ứng dụng* | Bấm nút, mở file `.ics` bằng app Lịch. Nếu Google Calendar không mở được file, vào calendar.google.com trên máy tính → Cài đặt → *Nhập* |

Sau khi thêm hoặc sửa nhắc việc, xuất lại file `.ics`. Mỗi lịch nhắc có mã riêng, nhưng không phải ứng dụng lịch nào cũng dựa vào mã đó để cập nhật. Nếu thấy bị trùng, mẹo là nhập vào một lịch riêng (ví dụ tạo lịch tên "Lịch âm"); lần sau chỉ cần xoá lịch đó rồi nhập lại.

## Giới hạn

- Dữ liệu lưu trên từng thiết bị, không tự đồng bộ giữa các máy. Dùng Sao lưu / Khôi phục để chuyển.
- Thông báo trong app chỉ hiện khi mở app. Muốn được nhắc đúng giờ thì dùng file `.ics`.
- Bộ tính âm lịch đúng trong khoảng năm 1900–2100.
