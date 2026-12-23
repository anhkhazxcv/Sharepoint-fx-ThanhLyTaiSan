# Chuẩn giao diện: Thanh lý tài sản

Quy tắc riêng của app này, dựng trên `design-system/DESIGN_UI.md` (token, màu, chữ, bo góc). Trái nhau thì theo `DESIGN_UI.md`, trừ các ngoại lệ ghi rõ ở mục 9.

Hai nhóm người dùng, hai mục tiêu:

| Nhóm | Việc chính | Giao diện phải |
| --- | --- | --- |
| Nhân viên | Tìm, mua, chuyển khoản, nhận tài sản | Đưa việc cần làm lên trước, ít chữ, dùng tốt trên điện thoại |
| Admin | Theo dõi, đối soát, xử lý hàng loạt | Dày dữ liệu, lọc nhanh, khó bấm nhầm |

## 1. Khung trang

Thứ tự cố định từ trên xuống: **tiêu đề → thông báo → số liệu → bộ lọc → thao tác hàng loạt → dữ liệu → phân trang**. Phần nào không cần thì bỏ, không đổi chỗ.

- Khung app phủ kín tới đáy trang SharePoint bằng `--phvb-available-height` (đo ở `hooks/useAvailableHeight.ts`). Không đặt chiều cao cố định hay `100vh` cho trang.
- Mọi trang dùng `PageHeader`. Tiêu đề **trùng tên trong menu**. Mô tả tối đa một câu.
- Trang một danh sách: nằm trong một card. Trang ghép nhiều khối (đăng ký, giỏ, chi tiết đơn): tiêu đề nằm trên nền, mỗi khối một card.
- Trang chi tiết có link quay lại nằm trên tiêu đề (`onBack`), trạng thái và nút xử lý ở bên phải tiêu đề.
- Không lặp cùng một số liệu ở hai nơi trên một trang.
- Trên điện thoại, nội dung chính (danh sách) phải thấy được ngay ở màn đầu.

## 2. Nút và thao tác

- Mỗi màn hình tối đa một nút `primary`, nằm ngoài cùng bên phải. Thẻ tài sản được tính riêng từng thẻ.
- Thao tác hàng loạt chỉ hiện nút khi đã chọn dòng, kèm số dòng đã chọn.
- Xóa: nút `danger`, luôn qua `ConfirmDialog` nêu rõ xóa gì và có khôi phục được không. Xóa trong từng dòng dùng nút icon có `aria-label`.
- Đang xử lý: khóa nút và đổi chữ ("Đang lưu..."), không để bấm hai lần.
- Nhãn nút là động từ + đối tượng: "Xuất Excel", "Xóa đơn". Không dùng "OK", "Submit", "Import".

## 3. Bộ lọc

- Dùng `FilterPanel`: ô tìm kiếm đứng đầu, rộng gấp đôi, các ô lọc nối tiếp.
- Máy tính: hiện đủ. Điện thoại: chỉ hiện ô tìm kiếm và nút "Bộ lọc (n)".
- Dưới bộ lọc luôn có số kết quả. "Xóa bộ lọc" chỉ hiện khi đang lọc.
- Lọc áp dụng ngay, trừ khi mỗi lần lọc là một lần gọi máy chủ (nhật ký) thì có nút "Tìm".

## 4. Bảng

- Dùng `DataTable`. Tiêu đề cột một dòng, thẳng hàng với dữ liệu.
- Số và tiền canh phải. Chữ, ngày, trạng thái canh trái.
- Cột quan trọng đứng trước; thông tin phụ để cuối hoặc đưa vào màn chi tiết.
- Chữ dài dùng `isLongText`: tối đa 2 dòng, rê chuột xem đủ. Không cắt mã, tiền, ngày.
- Mã và tên mở chi tiết là nút dạng link.
- Điện thoại: mỗi dòng tự thành một thẻ "nhãn: giá trị". Không bắt cuộn ngang.

## 5. Số liệu

- Dùng `StatGrid` + `StatCard`, tối đa 5 ô, một hàng trên máy tính, 2 cột trên điện thoại.
- Số tiền không được xuống dòng. Chỉ hiện số giúp ra quyết định.

## 6. Form và hộp thoại

- Chọn: `SelectField`, `MultiSelectField`. Ngày: `DateField`. Tích: `CheckboxField`. Không dùng `<select>`, `<input type="date">`, `<input type="checkbox">` trực tiếp.
- Lỗi hiện ngay dưới ô, nói cách sửa. Nút lưu khóa khi chưa có thay đổi.
- Hộp thoại: `ConfirmDialog`. Xem nhanh một bản ghi mà vẫn giữ danh sách: `SidePanel`.
- Đang xử lý thì không cho đóng bằng Esc hoặc bấm ra ngoài.

## 7. Trạng thái

Trang nào có dữ liệu cũng phải đủ: đang tải, trống, không khớp bộ lọc, lỗi (kèm "Thử lại"), bị khóa (nói lý do).

- Trống vẫn giữ tiêu đề trang, kèm một việc nên làm tiếp.
- Lỗi khi tải lại: giữ dữ liệu cũ, báo bằng `NoticeBanner`.
- Trạng thái đơn, tồn kho chỉ dùng `StatusBadge` (icon + chữ).
- Ảnh tài sản nhỏ dùng `AssetThumb`: thiếu hoặc lỗi ảnh thì hiện icon, không hiện ảnh vỡ.

## 8. Điện thoại và tiếp cận

- Kiểm tra ở 390, 768, 1024, 1366: trang không cuộn ngang.
- Vùng bấm tối thiểu 44px. Thông báo nổi không che thanh trên cùng.
- Mọi nút icon có `aria-label`. Dùng được bằng bàn phím, thấy rõ focus.
- Chữ mang thông tin phải đạt tương phản 4,5:1; viền ô nhập và ô tích 3:1.

## 9. Ngoại lệ so với `DESIGN_UI.md`

- Tiêu đề cột bảng và nhãn số liệu dùng `$text-ink2` thay cho `$text-ink3`: màu gốc chỉ đạt khoảng 2,7:1, khó đọc ở cỡ 9,5px.

## Kiểm tra trước khi xong

- [ ] Tiêu đề trùng menu, tối đa một nút chính
- [ ] Đủ các trạng thái ở mục 7
- [ ] Bảng: tiêu đề một dòng, số canh phải, điện thoại thành thẻ
- [ ] Bộ lọc có số kết quả và "Xóa bộ lọc"
- [ ] Không cuộn ngang ở 390, 768, 1024, 1366
- [ ] Dùng được bằng bàn phím
