# Gia phả: Supabase (Database + Storage)

Trang: `gia-pha-dong-ho.html`. Xem thử với dữ liệu mẫu (không cần database): `gia-pha-dong-ho.html?demo=1`.

## 1. Tạo bảng và kho ảnh trên Supabase

1. Mở Supabase → project `gapskgtvhqwrfgmelhgc` → **SQL Editor**.
2. Dán toàn bộ [`db/gia-pha-schema.sql`](../db/gia-pha-schema.sql) và bấm **Run**. File chạy lại nhiều lần vẫn an toàn — nó tạo luôn 6 bảng `gp_*` và bucket ảnh `gia-pha-media`.
3. Mở trang gia phả, đăng nhập bằng một tài khoản `admin` (bảng `accounts`), rồi bấm **Thêm cụ tổ (đời 1)**. Muốn thử nhanh thì bấm **Nạp dữ liệu mẫu**.

| Bảng | Nội dung |
|---|---|
| `gp_persons` | Mỗi người một dòng: tên, giới tính, thứ trong nhà, ngày sinh/mất, **ngày giỗ âm lịch**, quê quán, nghề nghiệp, tiểu sử, ảnh chân dung |
| `gp_unions` | Một cặp vợ chồng, hoặc một người làm cha/mẹ đơn thân. Một người có nhiều vợ/chồng thì có nhiều dòng |
| `gp_persons.parent_union_id` | Cho biết người này là con của cặp nào. Kéo thả trên cây chính là đổi cột này |
| `gp_events` + `gp_event_people` | Các mốc trên dòng thời gian và những người có mặt |
| `gp_photos` | Ảnh của mốc (`event_id`) hoặc album của một người (`person_id`). Ở đây chỉ lưu URL, file ảnh nằm trên Supabase Storage (`gia-pha-media`) |
| `gp_settings` | Tiêu đề trang, ảnh bìa |

Các giá trị như đời, chi, vai vế ("Cháu nội trai", "Con dâu"…), anh chị em và quan hệ họ hàng **không lưu trong database**. Trang tự tính lại mỗi lần tải, nên sửa cha mẹ của một người thì cả nhánh bên dưới tự cập nhật theo.

## 2. Kho ảnh Supabase Storage (mặc định, miễn phí 1 GB, không cần thẻ)

Bucket `gia-pha-media` đã được tạo tự động khi chạy `db/gia-pha-schema.sql`, không cần cấu hình thêm. Ảnh được nén ngay trên trình duyệt trước khi tải lên: ảnh lớn ≤1600px (~200–300 KB), ảnh nhỏ ≤480px (~40 KB), chân dung 512px (~50 KB). Gói free 1 GB chứa được khoảng 3.000 ảnh.

*(Tuỳ chọn nâng cao)* Nếu sau này ảnh nhiều vượt 1 GB và muốn chuyển sang Cloudflare R2 (10 GB free, yêu cầu thẻ thanh toán), có sẵn code Worker ở `cloudflare/gia-pha-media` — deploy rồi điền URL vào `mediaUrl` trong [`gia-pha/js/config.js`](js/config.js).

## 3. Thao tác của admin

- **Quản trị** (nút nổi ở đáy trang) → đăng nhập. Chỉ tài khoản có `role = 'admin'` mới vào được.
- **✎ Sửa cây**: mỗi thẻ người hiện thêm:
  - **⠿**: kéo thả vào thẻ cha hoặc mẹ để đổi cha mẹ. Dùng được cả chuột lẫn cảm ứng; trang chặn trường hợp kéo vào con cháu của chính mình. Người có nhiều vợ/chồng thì trang hỏi là con của cặp nào.
  - **+**: thêm con ngay tại thẻ đó.
- **Panel hồ sơ** (bấm vào một người): Sửa thông tin · Thêm con · Thêm vợ/chồng · Thêm cha/mẹ (cho người gốc) · Đổi ảnh chân dung · Tách khỏi cha mẹ · Xoá. Tab "Hình ảnh gia đình" có nút thêm nhiều ảnh vào album.
- **Form người** có 4 tab: Cơ bản · Ngày sinh/mất/giỗ (có nút *tính ngày giỗ âm lịch từ ngày mất dương lịch*) · Quê quán/nghề · Tiểu sử.
- **Dòng thời gian**: Thêm mốc, sửa, xoá. Mỗi mốc chọn được người có mặt (gõ tìm tên, hoặc "cả chi") và tải nhiều ảnh. Xem ảnh lớn có lật trái/phải, vuốt được trên điện thoại.
- Xoá một người thì con cái **không bị mất**: con vẫn thuộc người vợ/chồng còn lại, hoặc tách thành "nhánh chưa gắn vào cây chính" để kéo thả gắn lại.

## 4. Bảo mật: điều cần biết

Phân quyền hiện tại **chỉ kiểm tra ở giao diện**, dùng bảng `accounts` giống các trang E-WorkSheet khác. Anon key nằm công khai trong `js/supabase-config.js`, mà các policy RLS của bảng `gp_*` lại cho anon ghi. Vì vậy người biết kỹ thuật vẫn có thể gọi API để sửa hoặc xoá dữ liệu. Bảng `accounts` cũng đang lưu mật khẩu dạng chữ thường và ai cũng đọc được.

### Nâng cấp bảo mật (khuyến nghị khi đưa dữ liệu thật lên)

1. Tạo tài khoản admin bằng **Supabase Auth** (Authentication → Users).
2. Tạo bảng `gp_admins(user_id uuid primary key references auth.users)` và thêm user admin vào đó.
3. Thay policy ghi của các bảng `gp_*`:
   ```sql
   drop policy gp_persons_write on public.gp_persons;
   create policy gp_persons_write on public.gp_persons for all
     using (exists (select 1 from public.gp_admins a where a.user_id = auth.uid()))
     with check (exists (select 1 from public.gp_admins a where a.user_id = auth.uid()));
   -- lặp lại cho gp_unions, gp_events, gp_event_people, gp_photos, gp_settings
   ```
4. Trong `admin.js`, thay `authLogin()` bằng `supabaseClient.auth.signInWithPassword()`.
5. Ở Worker R2, kiểm tra JWT của Supabase (header `Authorization`) trước khi cho tải hoặc xoá ảnh.

## 5. Cấu trúc file

| File | Vai trò |
|---|---|
| `js/config.js` | URL kho ảnh, kích thước nén, màu các chi, các loại sự kiện |
| `js/store.js` | Đọc/ghi Supabase, dựng cây (đời, chi, vai vế), nén và tải ảnh lên R2 |
| `js/sample-data.js` | Dữ liệu mẫu cho `?demo=1` và nút "Nạp dữ liệu mẫu" |
| `js/admin.js` | Đăng nhập, thanh quản trị, form người, form mốc, kéo thả |
| `js/tree.js` | Vẽ cây đệ quy, không giới hạn số đời, nhiều vợ/chồng |
| `js/detail.js` | Hồ sơ, tiểu sử, album, xem ảnh lớn |
| `js/timeline.js` | Dòng thời gian |
| `js/export.js` | Xuất PDF/PNG A3/A2 (bố cục đệ quy) |
