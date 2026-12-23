# HANDOFF

Cập nhật: 23/12/2026

Làm việc ở thư mục gốc, nhánh `main`. Người dùng yêu cầu **không tạo worktree**. Đọc `CLAUDE.md` để biết kiến trúc, lệnh, quy ước.

## Mới nhất (23/12/2026): giao diện enterprise, chuyển sang Fluent UI

- Đã commit, chưa push. Đã đóng gói **1.0.0.19** (833 KB), chưa deploy, chưa chạy trên SharePoint thật.
- Chuẩn giao diện riêng của app: `docs/ENTERPRISE_UI.md`. Mọi trang đã sửa theo đó.
- Ô chọn, ô ngày, ô tích, hộp thoại, panel chi tiết dùng Fluent UI v8, bọc trong `components/common` (`SelectField`, `DateField`, `CheckboxField`, `ConfirmDialog`, `SidePanel`). Thêm `FilterPanel`, `AssetThumb`.
- Lớp nổi của Fluent nằm ngoài khung app: gắn style qua `layerProps.styles.root`, không dùng `className` (Modal ghi đè).
- Không đặt tên class SCSS trùng hàm của String (`search`, `small`): Jest báo prop không hợp lệ.
- Đã xem bằng dữ liệu giả, không tràn ngang ở 390, 768, 1024, 1280. File JS chính tăng từ 323 KB lên 551 KB (nén: 88 KB lên 154 KB) do Fluent UI.
- **Bước tiếp theo:** push → chạy `Add-ThanhLyPaymentRefColumn.ps1 -Apply` nếu chưa chạy, kiểm tra quyền các list → deploy gói 1.0.0.19.

## Trước đó (23/12/2026): kiến trúc, menu mobile, xóa đơn hàng loạt

- **Kiến trúc theo `DESIGN_SYSTEM.md`:** component không còn gọi `services/`, đi qua `hooks/`; hàm thuần ở `domain/`; trạng thái đơn gom về `constants/orderStatus.ts` và `domain/orderWorkflow.ts`; các file dài đã tách. ESLint chặn import sai chiều.
- **Giao diện:** mobile có menu đáy, mục quản trị nằm trong bảng trượt lên; bảng không còn vùng cuộn dọc riêng; tablet thu menu còn icon.
- **Xóa đơn hàng loạt** ở Quản lý giao dịch: chỉ xóa đơn chưa thanh toán, chạy lần lượt, hoàn tồn, có nhật ký, báo rõ đơn lỗi và tồn chưa hoàn được.
- Lệnh đọc danh sách tự thử lại khi gặp 429/503. Riêng đọc tồn kho đã có vòng thử lại riêng.
- Đã thử trên trình duyệt với dữ liệu giả ở 390, 768, 1024, 1366. Đã commit cùng phần giao diện, chưa push. **Chưa chạy trên SharePoint thật, chưa deploy.** Đã đóng gói 1.0.0.18.
- **Còn lệch với rule:** `updateTransactionStatus`, `updateOrderPaymentStatus` vẫn ghi với `IF-MATCH: *` (đọc lại rồi mới ghi), hai admin thao tác cùng lúc trên một đơn vẫn có thể ghi đè nhau.
- **Bước tiếp theo:** sau khi deploy gói 1.0.0.19, thử xóa một đơn thử nghiệm trên site thật.

## Giao diện theo DESIGN_UI của phvb (23/12/2026)

- Màn Cấu hình bên dưới **đã commit** (`e82b311`, chưa push).
- **Đã đổi toàn bộ giao diện theo `design-system/DESIGN_UI.md`, đã commit, chưa deploy, chưa chạy trên SharePoint thật.** Chỉ đổi giao diện, không đổi nghiệp vụ.
- Quyết định: giữ tên `$mag-*`, giá trị trỏ sang token phvb; font Plus Jakarta Sans nạp từ Google Fonts; icon qua `MagIcons.tsx`; `StatusBadge` thêm kiểu `done` cho Đã thanh toán, Đã bàn giao; mốc màn hình 768/1024/1180.
- 8 file font IBM Plex trong `components/fonts/` không còn dùng, chưa xóa.
- Người dùng yêu cầu: khi code giao diện luôn đi qua `DESIGN_SYSTEM.md` và `DESIGN_UI.md` trước.

## Màn Cấu hình (23/12/2026)

- Phần Đối soát thanh toán bên dưới **đã commit** (`2ab3c20`, chưa push). Các chỗ ghi "chưa commit" và version 1.0.0.13 bên dưới là cũ; version hiện là 1.0.0.15.
- **Màn Cấu hình (`#/cau-hinh`) đã xong code, CHƯA commit, chưa chạy trên SharePoint thật.** Mới thử bằng dữ liệu giả.
  - `StartOrder`, `StopSelling`, `MaxOrder`, `BlackListUser`, `LowStockThreshold` (key mới, tự tạo dòng khi lưu lần đầu) trong `lstConfig`.
  - Tài khoản nhận tiền trong `lstThongTinNganHang`: chỉ Pháp nhân và Số tài khoản. Người dùng đã quyết định **không thêm `BankCode`**, ngân hàng QR cố định Techcombank.
  - Ghi kèm ETag, có nhật ký. Không cho xóa hay đổi pháp nhân còn đơn chưa thanh toán (đơn không lưu số tài khoản).
- **Checkout kiểm tra lại** phiên, dừng bán, danh sách chặn, hạn mức bằng dữ liệu mới nhất; không đọc được thì không cho đặt.
- File chính: `orderDetail/AdminSettingsPage.tsx`, `orderDetail/BankAccountSettings.tsx`, `services/configService.ts`, `services/bankAccountService.ts`, `services/purchaseRuleService.ts`.
- **Bước tiếp theo:** commit → kiểm tra quyền `lstConfig` và `lstThongTinNganHang` (nhân viên chỉ đọc, admin sửa) → kiểm tra cột `Value` có đủ dài cho danh sách chặn (nên là nhiều dòng) → đóng gói, thử lưu một mục trên PROD. `lstLog` chưa có trên PROD thì chưa có nhật ký.
- Người dùng yêu cầu không dùng advisor.

## Mục tiêu

Phiên này: màn admin **Đối soát thanh toán**. Admin tải file sao kê ngân hàng (Excel), app ghép giao dịch với đơn và xác nhận thanh toán kèm Số bút toán. Lý do: không hứng được webhook ngân hàng, SPFx không có backend.

Mục tiêu chung của dự án: khoảng 1000 nhân viên cùng mua mà không bán vượt; admin có công cụ đối chiếu.

## Đã hoàn thành

- **Commit `b3a1207` đã push lên `origin/main`:** màn Sản phẩm đã mua, nút Quay lại về đúng trang, version 1.0.0.13.
- **Màn Đối soát thanh toán (`#/doi-soat`, menu Quản trị). CHƯA commit.**
  - **Đọc file theo tên cột** (`bankStatementParser.ts`):
    - Tìm dòng tiêu đề trong 40 dòng đầu. Nhận tên cột tiếng Việt và tiếng Anh, so sau khi bỏ dấu, so từng vế "Có / Credit".
    - Ba cột bắt buộc: Diễn giải, Số bút toán, Có. Cột bắt buộc bị trùng nghĩa thì báo lỗi. Cột phụ (ngày, nợ) trùng nghĩa thì lấy cột đầu.
    - Bỏ tiêu đề lặp giữa bảng và dòng trùng Số bút toán. Chỉ lấy tiền vào.
    - Số tiền nhận được dạng `1.000.000`, `300,000.00`. Ngày nhận dạng `dd/MM/yyyy HH:mm:ss` hoặc số ngày kiểu Excel.
    - **Đã chạy trên file sao kê thật** (Techcombank, 96 dòng): ra 95 giao dịch, 1 dòng trùng, đọc được ngày của cả 95 dòng, tìm thấy số tài khoản.
  - **Ghép giao dịch với đơn** (`paymentReconciliationUtils.ts`):
    - Bỏ dấu cách trong nội dung, ưu tiên mã sau `muathanhly`. Nếu không có thì trượt cửa sổ 12 chữ số và **chỉ nhận mã có thật**.
    - Cộng các giao dịch cùng một đơn.
    - Số tiền cần so = phần của đơn chuyển vào tài khoản trong file. Đơn chuyển vào nhiều tài khoản thì không xác nhận ở đây.
    - Có 6 tab: Khớp (tick sẵn), Lệch tiền (thừa thì cho xác nhận, thiếu thì không), Cần chọn đơn (gợi ý theo email và phần đầu mã), Đã xử lý, Không liên quan, Đơn chưa thấy tiền.
  - **Xác nhận** dùng lại `handleConfirmBulkPayment` (đổi trạng thái, gửi email, ghi log) với Số bút toán tùy chọn:
    - `updateOrderPaymentStatus` ghi `PaymentStatus` và `PaymentRef` trong **cùng một lần cập nhật**.
    - Ngay trước khi ghi, đọc lại đơn: không còn `Chờ xác nhận` hoặc `TotalAmount` đã đổi thì từ chối.
    - Được thử lại nếu đơn đã thanh toán với đúng Số bút toán đó (trường hợp lần trước lỗi giữa chừng).
  - Tài khoản trong file không khớp `lstThongTinNganHang` thì chặn xác nhận. Thiếu cột `PaymentRef` thì màn hình chỉ cho xem.
- **Script `scriptSharePoint/Add-ThanhLyPaymentRefColumn.ps1`**: thêm cột Text `PaymentRef` ("Số bút toán") vào `lstDonHang`, không thêm vào view.
  - Người dùng **đã chạy dry run** trên PROD: kết nối được, cột chưa có. **Chưa chạy `-Apply`.**
- **Kiểm chứng:** `npx gulp test` exit 0, không cảnh báo lint, **26 suite / 168 test pass**.

## Quyết định quan trọng (kèm lý do)

- **Chọn hướng "admin tải sao kê lên".** Đã loại: Power Automate đọc email (cần hộp thư tài khoản công ty, mẫu email hay đổi); dịch vụ trung gian kiểu Casso/SePay (lộ toàn bộ giao dịch của Tập đoàn, tốn phí); API ngân hàng (SPFx không giữ được khóa bí mật).
- **So khớp trên giao diện, chỉ thêm 1 cột `PaymentRef`.** Phương án dùng `lstLog` bị loại vì log ghi kiểu không bắt buộc, xóa được, và `lstLog` chưa có trên PROD. Ngày và số tiền không lưu, vì tra lại được từ sao kê.
- **`PaymentRef` chỉ đọc bằng request riêng ở màn Đối soát** (`paymentRefService.ts`). Không đưa vào `$select` chung, vì thiếu cột thì SharePoint trả 400 và sẽ làm hỏng việc tải đơn ở mọi màn.
- **Năm điểm người dùng chưa trả lời, đã dùng mặc định:** chuyển thừa cho xác nhận nhưng không tick sẵn; giữ tab Cần chọn đơn; giữ tab Đơn chưa thấy tiền; tài khoản lệch thì chặn; tên cột `PaymentRef`.
- **Không làm** (so với bản trải nghiệm đã review): bước admin tự chọn cột, tô đậm mã đơn, thanh tiến độ, nhãn lỗi từng dòng. Cảnh báo rời trang chỉ bật khi đóng hoặc tải lại trình duyệt (HashRouter v6 không chặn được điều hướng trong app).
- **Test chỉ dùng dữ liệu giả.** File sao kê thật có email nhân viên: không chép vào repo, không commit.

## Trạng thái hiện tại (đang làm dở gì, lỗi nào chưa sửa)

Code xong, test qua. **Chưa commit, chưa tăng version (vẫn 1.0.0.13), chưa đóng gói.**

**Chưa kiểm chứng:**
- Màn Đối soát **chưa mở trên trình duyệt** (không có test component).
- Xác nhận kèm `PaymentRef` **chưa chạy trên SharePoint**.
- `-Apply` của script chưa chạy.
- Việc ghép **chưa thử với đơn thật** (cần dữ liệu `lstDonHang`; admin còn bị 403, xem dưới).
- Kiểm tra lại đơn lúc ghi là đọc rồi mới ghi (`IF-MATCH: *`): thu hẹp rủi ro hai người cùng thao tác, **không loại bỏ hoàn toàn**.

**Còn treo từ trước:**
- Admin bị 403 khi đọc `lstDonHang` trên PROD do thiếu quyền list. Chưa biết đã được cấp chưa.
- Gói 1.0.0.13 chưa deploy.
- `lstLog` và index chưa tạo trên PROD.
- Hạn chế đã biết: giữ hàng lúc thử lại khi giỏ nhiều món; `StopSelling` không chặn đơn từ giỏ; import Excel ghi đè `Stock`.

## File liên quan

Trong `src/webparts/thanhLyTaiSan/components/`:
- **Mới:**
  - `services/bankStatementParser.ts` + `.test.ts`
  - `services/paymentRefService.ts`
  - `orderDetail/utils/paymentReconciliationUtils.ts` + `.test.ts`
  - `orderDetail/AdminPaymentReconciliationPage.tsx` + `.module.scss`
- **Sửa:**
  - `services/orderTransactionService.ts`: `updateOrderPaymentStatus` có `paymentRef` và `expectedTotalAmount`; test trong `.test.ts`
  - `workspace/orderActions.ts`: `IPaymentConfirmation`
  - `OrderWorkspace.tsx`, `workspace/WorkspaceSidebar.tsx`, `workspace/useWorkspaceData.ts` (tab `reconciliation`), `workspace/routePaths.ts` (`adminReconciliation`)

Ngoài repo hoặc bị git bỏ qua:
- `scriptSharePoint/Add-ThanhLyPaymentRefColumn.ps1` (cả thư mục có chứng chỉ, **không commit**).
- File sao kê mẫu ở `Downloads/MAG sao kê.xls` (**không commit**).
- `powerAutomate/MOM_IssueMoM_PROD.zip`: untracked, không commit.

## Bước tiếp theo (cụ thể, theo thứ tự)

1. Hỏi người dùng có commit và push lên `main` không. Commit 7 file sửa + 7 file mới ở trên, không kèm MOM zip.
2. Người dùng chạy `.\scriptSharePoint\Add-ThanhLyPaymentRefColumn.ps1 -Apply` trên PROD. **Phải làm trước khi deploy.**
3. Đảm bảo admin đã có quyền đọc và sửa `lstDonHang` / `lstChiTietDonHang` (lỗi 403).
4. Đóng gói: xóa `release/assets` và `release/manifests` → tăng `solution.version` lên 1.0.0.14 → `gulp bundle --ship` → `gulp package-solution --ship` → kiểm tra version và kích thước gói (khoảng 0,9 MB). Người dùng deploy.
5. Người dùng thử đọc file trước: tải sao kê → kiểm tra số giao dịch, các tab, gợi ý ở "Cần chọn đơn". Sau đó xác nhận **1 đơn thật** → kiểm tra `PaymentRef`, trạng thái, email, Nhật ký → tải lại cùng file thì đơn đó phải nằm ở "Đã xử lý".
6. Hỏi người dùng có cần bước tự chọn cột, thanh tiến độ, hay cảnh báo khi chuyển màn trong app không.

Không chạy thao tác ghi trên workbench (dữ liệu PROD) khi chưa được đồng ý.
