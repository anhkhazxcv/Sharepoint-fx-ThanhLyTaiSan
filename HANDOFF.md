# HANDOFF

Cập nhật: 24/12/2026

Làm việc ở thư mục gốc, nhánh `main`. Đọc `CLAUDE.md` để biết kiến trúc, lệnh, nghiệp vụ và quy ước.

## Mục tiêu

App SPFx cho nhân viên mua tài sản thanh lý: khoảng 1000 người cùng mua mà không bán vượt, admin có công cụ quản lý và đối chiếu. Đợt này: đưa giao diện về chuẩn enterprise, đóng gói để deploy lên PROD.

## Đã hoàn thành

Tất cả đã commit và push lên `origin/main` (code mới nhất: `db3330c`). `npx gulp test` exit 0, không cảnh báo lint.

- **Giao diện enterprise** (`db3330c`): mọi trang theo `docs/ENTERPRISE_UI.md`. Ô chọn, ngày, tích, hộp thoại, panel chi tiết dùng Fluent UI v8 bọc trong `components/common`. Bảng thành thẻ trên điện thoại.
- **Kiến trúc và xóa đơn hàng loạt** (`dbcc76a`): tách lớp `services` → `hooks` → component; chỉ xóa đơn chưa thanh toán, chạy lần lượt, hoàn tồn, có nhật ký.
- **Màn Cấu hình** (`e82b311`): sửa `lstConfig` và tài khoản nhận tiền; checkout kiểm tra lại điều kiện mua bằng dữ liệu mới nhất.
- **Màn Đối soát thanh toán** (`2ab3c20`): đọc sao kê Excel, ghép đơn, xác nhận kèm Số bút toán. Phần đọc file đã chạy với sao kê Techcombank thật (95 giao dịch).
- **Gói 1.0.0.20**: `sharepoint/solution/MAG-thanh-ly-tai-san.sppkg` (833 KB, git bỏ qua nên chỉ có trên máy này).

Giao diện đã xem trên trình duyệt bằng **dữ liệu giả**, vai trò admin và nhân viên, không tràn ngang ở 390, 768, 1024, 1280.

## Quyết định quan trọng (kèm lý do)

- **Người dùng yêu cầu:** không tạo worktree, không dùng advisor, code giao diện luôn đi qua `DESIGN_SYSTEM.md` và `DESIGN_UI.md` trước, ưu tiên thư viện đẹp chuẩn enterprise.
- **Fluent UI v8** thay vì thư viện mới: đã có sẵn trong dự án. Đánh đổi: file JS chính tăng từ 323 KB lên 551 KB (nén: 88 KB lên 154 KB).
- **Lớp nổi của Fluent** gắn style qua `layerProps.styles.root`, không dùng `className`: Modal ghi đè `className` làm mất màu và font.
- **Không đặt class SCSS trùng hàm của String** (`search`, `small`): Jest báo prop không hợp lệ.
- **Đối soát bằng file sao kê admin tải lên:** SPFx không có backend để nhận webhook hay giữ khóa API ngân hàng; dịch vụ trung gian làm lộ giao dịch.
- **`PaymentRef` đọc bằng request riêng** (`paymentRefService.ts`): đưa vào `$select` chung thì khi thiếu cột, mọi màn đơn hàng đều lỗi 400.
- **Không thêm `BankCode`:** ngân hàng QR cố định Techcombank.

## Trạng thái hiện tại (đang làm dở gì, lỗi nào chưa sửa)

Bản 1.0.0.19 bị hở nền trắng dưới app khi nội dung ngắn (thấy ở màn "Phiên thanh lý chưa bắt đầu"). Đã sửa trong code (`hooks/useAvailableHeight.ts`, `WaitingLiquidationPage`), có trong gói **1.0.0.20**, mới xem trong khung SharePoint giả. **Chưa deploy 1.0.0.20.**

**Chưa kiểm chứng**
- Trên site thật: xóa đơn, lưu cấu hình, xác nhận thanh toán kèm `PaymentRef`, ghép sao kê với đơn thật.
- Cột `PaymentRef` trên PROD: mới chạy thử (dry run), chưa biết đã chạy `-Apply` chưa.
- Admin từng bị 403 khi đọc `lstDonHang` trên PROD; chưa biết đã được cấp quyền chưa.
- `lstLog` trên PROD: lần cuối ghi nhận là chưa tạo. Chưa có thì không có nhật ký.
- Cột `Value` của `lstConfig` có đủ dài cho danh sách chặn không (nên là nhiều dòng).

**Hạn chế đã biết, chưa sửa**
- `updateTransactionStatus`, `updateOrderPaymentStatus` gọi `updateListItemById` không kèm ETag (mặc định `*`): hai admin cùng xử lý một đơn vẫn có thể ghi đè nhau.
- Nhập Excel ghi đè `Stock`.
- 8 file font IBM Plex trong `components/fonts/` không còn dùng, chưa xóa.

## File liên quan

Trong `src/webparts/thanhLyTaiSan/components/`:
- `common/`: UI dùng chung (`FilterPanel`, `DataTable`, `PageHeader`, `SelectField`, `DateField`, `ConfirmDialog`, `SidePanel`, `AssetThumb`...)
- `orderDetail/`: trang đơn hàng và các trang admin
- `services/orderTransactionService.ts`: hai hàm cập nhật trạng thái chưa kèm ETag
- `services/checkoutService.ts`, `services/stockChangeService.ts`, `domain/orderWorkflow.ts`: nghiệp vụ nhạy cảm

Khác: `docs/ENTERPRISE_UI.md` (chuẩn giao diện), `config/package-solution.json` (version).

**Không commit:** `powerAutomate/MOM_IssueMoM_PROD.zip`, thư mục `scriptSharePoint/` (có chứng chỉ), file sao kê thật.

## Bước tiếp theo (cụ thể, theo thứ tự)

1. Người dùng chạy `.\scriptSharePoint\Add-ThanhLyPaymentRefColumn.ps1 -Apply` trên PROD, nếu chưa chạy.
2. Kiểm tra quyền: admin đọc và sửa được `lstDonHang`, `lstChiTietDonHang`; nhân viên chỉ đọc `lstConfig`, `lstThongTinNganHang`. Kiểm tra `lstLog` đã có chưa.
3. Người dùng tải gói 1.0.0.20 lên App Catalog.
4. Thử trên site thật bằng đơn thử nghiệm: tạo đơn → xác nhận thanh toán; tạo đơn khác → xóa, xem tồn kho có hoàn lại; lưu một mục Cấu hình.
5. Đối soát: tải sao kê, xem các tab, xác nhận 1 đơn → kiểm tra `PaymentRef`, email, Nhật ký → tải lại cùng file, đơn đó phải nằm ở "Đã xử lý".
6. Hỏi người dùng có muốn chuyển hai hàm cập nhật trạng thái sang ETag không.

Không chạy thao tác ghi trên workbench (dữ liệu PROD) khi chưa được đồng ý.
