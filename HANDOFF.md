# HANDOFF

Cập nhật: 11/12/2026

Làm việc ở thư mục gốc, nhánh `main`. Người dùng yêu cầu **không tạo worktree**. Đọc `CLAUDE.md` để biết kiến trúc, lệnh, quy ước.

## Mục tiêu

Chuẩn bị app cho khoảng 1000 nhân viên cùng mua: không bán vượt, không báo hết hàng oan, admin có log để đối chiếu (SharePoint không có transaction). Giao gói `.sppkg`.

## Đã hoàn thành

`npx gulp test` exit 0, 21 file test pass. Gói hiện tại: **1.0.0.11** (`sharepoint/solution/MAG-thanh-ly-tai-san.sppkg`), đã kiểm tra version, nội dung, không trỏ localhost.

- **Mua ngay:** nút trên thẻ sản phẩm → hộp xác nhận → tạo đơn → mở chi tiết đơn. Giỏ hàng và Mua ngay dùng chung `checkoutItems`.
- **Sửa bán vượt và tranh chấp:** mọi lần đổi tồn khi mua/xóa/sửa đơn qua `applyStockChanges` (cộng/trừ trên số mới nhất + ETag, thử tối đa 12 lần).
- **Xóa đơn:** kiểm tra lại trạng thái thanh toán, xóa đầu đơn trước rồi mới hoàn tồn.
- **Log:** ghi vào list `lstLog`; trang admin **Nhật ký** (`/nhat-ky`) xem, lọc, tìm theo mã, xóa dòng.
- **Cuộn về đầu trang** khi chuyển trang ở phần đăng ký mua (người dùng yêu cầu chỉ trang này).
- **Script** trong `scriptSharePoint/` (dry run mặc định, `-Apply` mới ghi): `New-ThanhLyLogList.ps1` tạo bảng log + index; `Update-ThanhLyIndexes.ps1` đánh index 6 cột các list cũ. Đã thử với PnP giả lập.
- **Bản 1.0.0.9 trở về trước:** nâng UX, admin sửa đơn chưa thanh toán, cột Số lượng, `DataGate`, sửa import Excel.

**Mô phỏng 1000 người** (code thật, SharePoint giả lập, độ trễ giả định): mọi tình huống bán vượt = 0, kể cả khi lỗi ghi tồn/tạo đơn 5%. Một món tồn 50 bán đủ 50 dù dồn trong 1 giây (trước: 4–5).

## Quyết định quan trọng (kèm lý do)

- **Thà thiếu tồn còn hơn bán vượt:** kết quả ghi tồn không rõ thì không thử lại; đơn tạo dở không dọn được thì KHÔNG hoàn tồn. Cả hai ghi log "Cần kiểm tra" để admin xử lý.
- **Log ghi ở nền, lỗi log không làm hỏng thao tác chính;** list chưa có (404) thì ngừng ghi trong phiên. Không ghi log khi chưa đổi gì (hết hàng, tranh chấp) để không tăng tải.
- **Xóa log không ghi thêm dòng log:** người dùng yêu cầu. Log bị xóa vào Thùng rác.
- **Trang Nhật ký chỉ lọc theo cột có index,** khớp đúng toàn bộ mã: list log sẽ vượt 5000 dòng.
- **Không load test SharePoint Online:** Microsoft không cho phép; dùng mô phỏng và mở bán theo đợt.
- **Sửa đơn chỉ cho giảm/bỏ, chỉ đơn chưa thanh toán;** tính tiền theo `UnitPrice` trong đơn; không gửi email.
- **Trước khi đóng gói phải xóa `release/assets` và `release/manifests`** (nếu không gói lẫn file cũ), sao lưu gói cũ và tăng `solution.version`.

## Trạng thái hiện tại

Không có việc code dở dang. **Chưa commit. Claude chưa deploy, chưa chạy script nào trên site thật; chưa rõ người dùng đã làm chưa.**

**Chưa kiểm chứng:**
- Mọi thứ từ 1.0.0.10 trở đi, và sửa đơn (1.0.0.8): chưa chạy trên SharePoint, chưa xem giao diện trên trình duyệt.
- Quyền: người mua cần thêm dòng vào `lstLog` (thiếu thì mất log mà không báo); admin cần quyền xóa. Người mua thiếu quyền xóa ở `lstDonHang`/`lstChiTietDonHang` thì không dọn được đơn tạo dở.
- Chứng chỉ trong `scriptSharePoint/` có quyền trên site này không (nếu không, dùng `-Interactive`).
- `recycle()` trong `$batch`: chưa chạy thật.
- Mọi pháp nhân có dùng Techcombank không (giao diện cố định tên này).

**Hạn chế đã biết, chưa sửa:**
- Giỏ nhiều món lúc cao điểm: hàng bị giữ trong lúc thử lại nên người khác tạm thấy hết. Mô phỏng 1000 người/10 giây còn 25–28/100 cái sau lượt đầu.
- Thử lại làm tăng request lúc cao điểm (khoảng 2.000 → 16.000); mô phỏng chưa tính SharePoint giới hạn tốc độ.
- `StopSelling` không chặn tạo đơn từ hàng đã có trong giỏ.
- Import Excel ghi đè `Stock`: không import khi đang bán.
- 429/503: mới xử lý ở batch, ghi đơn, ghi tồn; các lệnh đọc khác chưa.
- Xóa giỏ tốn 3 request/sản phẩm; tải lại cả danh mục sau mỗi đơn (kế hoạch giai đoạn 2).
- Admin xác nhận từ `/don-hang/:id` lỗi nếu chưa vào tab quản trị; blacklist so khớp chuỗi con; `parseImportBoolean` không hiểu "Có"/"Không".

## File liên quan

Trong `src/webparts/thanhLyTaiSan/components/`:
- **Tồn kho, đặt hàng:** `services/stockChangeService.ts`, `services/checkoutService.ts`, `services/orderTransactionService.ts`, `services/orderEditService.ts` (test cạnh file; test giữ tồn: `services/stockReservation.test.ts`)
- **Log:** `services/auditLogService.ts`, `orderDetail/AdminAuditLogPage.*`, `workspace/routePaths.ts`, `workspace/WorkspaceSidebar.tsx`, `OrderWorkspace.tsx`
- **Mua ngay, cuộn trang:** `AssetLiquidationPage.tsx` (+ test), `AssetCard.tsx`, `AssetGrid.tsx`, `CartPage.tsx`, `utils/scrollToPageTop.ts`
- **Hành động admin:** `workspace/orderActions.ts`

Ở gốc: `config/package-solution.json` (version), `CLAUDE.md` (đã cập nhật quy tắc tồn kho và log). `scriptSharePoint/` chứa chứng chỉ và mật khẩu, đã thêm vào `.gitignore`: **không commit**. `.sf/.../catalog.json` có thay đổi không phải của các phiên này: đừng commit kèm khi chưa hỏi.

Gói dự phòng trong `sharepoint/solution/` (không vào git): `..._backup-1.0.0.6` đến `-1.0.0.10`. Muốn quay lại trước khi đổi cách trừ tồn thì dùng 1.0.0.9.

## Bước tiếp theo

1. Người dùng chạy `scriptSharePoint/New-ThanhLyLogList.ps1` rồi `Update-ThanhLyIndexes.ps1` (xem trước, sau đó `-Apply`), **trước khi deploy**.
2. Người dùng kiểm tra quyền `lstLog`, `lstDonHang`, `lstChiTietDonHang`, `lstSanPham`, `Role`.
3. Người dùng deploy 1.0.0.11 (App Catalog → Replace, Ctrl+F5). Claude không tự deploy.
4. Người dùng thử: mua 1 món bằng Mua ngay → admin xóa đơn → tồn kho về như cũ, Nhật ký đủ 4 dòng (trừ tồn, tạo đơn, xóa đơn, hoàn tồn). Thử thêm sửa đơn trên đơn của chính mình.
5. Trước khi mở bán: hỏi người dùng có sửa `StopSelling` và làm giai đoạn 2 (giảm request, mở bán theo đợt) không.
6. Commit khi người dùng yêu cầu.

Không chạy thao tác ghi trên workbench (dữ liệu PROD) khi chưa được đồng ý.
