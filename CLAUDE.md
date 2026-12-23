# CLAUDE.md

Web part SharePoint Framework (SPFx) cho nhân viên đăng ký mua tài sản thanh lý nội bộ: xem tài sản → giỏ hàng → tạo đơn → chuyển khoản → bàn giao. Admin quản lý tài sản và giao dịch. Không có backend riêng: client gọi thẳng SharePoint REST, email gửi qua webhook Power Automate.

Stack: SPFx 1.20, React 17.0.1, TypeScript 4.7, Fluent UI v8, react-router-dom 6 (HashRouter), SCSS modules, Jest. **Node 18** (`>=18.17.1 <19`).

## Lệnh

```bash
npm ci                                 # bắt buộc ở clone/worktree mới
npx gulp serve                         # dev server https://localhost:4321, mở hosted workbench
npx gulp test                          # sass + lint + tsc + webpack + jest (~1 phút): chạy trước khi báo xong
npx gulp bundle --ship && npx gulp package-solution --ship   # ra sharepoint/solution/MAG-thanh-ly-tai-san.sppkg
```

Kiểm tra nhanh (cần đã chạy `gulp test` hoặc `gulp bundle` ít nhất một lần, để có `lib/` và type của SCSS):

```bash
npx tsc --noEmit -p .                                           # chỉ kiểm tra kiểu
npx tsc -p . && npx jest --config config/jest/jest.config.json orderMappers   # chạy một file test
```

- Jest chạy trên JS đã biên dịch trong `lib/`, **không** phải `src/`. Sửa `.ts` mà chưa biên dịch lại là đang test code cũ.
- `gulp serve` chạy trên workbench thật và mặc định trỏ vào dữ liệu **PROD** (xem dưới).
- `gulp bundle --ship` thường in `The build failed because a task wrote output to stderr` do cảnh báo Browserslist nhưng vẫn trả về 0. Bỏ qua nếu log không có lỗi nào khác.
- Khi phát hành: tăng `solution.version` (4 số) trong `config/package-solution.json`. Không đổi các GUID trong đó và trong manifest.

## Cấu trúc

Mọi thứ nằm trong `src/webparts/thanhLyTaiSan/`:

```
ThanhLyTaiSanWebPart.ts     entry, property pane (siteUrl, powerAutomateEmailUrl)
styles/                     _liquidation-theme.scss (token $mag-*), _fluent-mag-controls.scss
components/
  OrderWorkspace.tsx        shell: routing, lazy-load trang, guard RequireAdmin
  workspace/                useWorkspaceData (state + tải dữ liệu), orderActions (hành động admin),
                            orderMappers, routePaths, context
  orderDetail/              trang đơn hàng và các trang Admin*
  common/                   UI dùng chung: AppButton, ConfirmDialog, DataTable, StatusBadge...
  services/                 nơi duy nhất gọi SharePoint / Power Automate
  constants/sharePointLists.ts   tên list
```

Luồng: `services/*` → `useWorkspaceData` → props/context → trang. Component không tự gọi REST.

## Dữ liệu SharePoint

Tên list luôn lấy từ `constants/sharePointLists.ts`:

| List | Vai trò | Khóa |
| --- | --- | --- |
| `lstSanPham` | Tài sản, tồn kho (`Stock`) | `ProductCode` |
| `lstDonHang` / `lstChiTietDonHang` | Đơn hàng / dòng đơn | `OrderId` (12 chữ số) |
| `lstGioHang` / `lstChiTietGioHang` | Giỏ hàng / dòng giỏ | `CartId` + `ProductCode` |
| `lstThongTinNganHang` | Tài khoản nhận tiền theo pháp nhân | |
| `lstConfig` | Cấu hình: `StartOrder`, `StopSelling`, `MaxOrder`, `BlackListUser`, `LowStockThreshold`. Admin sửa ở màn Cấu hình | `Title`, dự phòng `Label` |
| `lstLog` | Nhật ký tồn kho và đơn hàng để admin đối chiếu | `OperationId` |
| `Role` | Phân quyền admin | `EmailUser` |
| `TaiSanImage` | Thư viện ảnh | |

- Dùng helper trong `sharePointListUtils.ts` (`getListItems` đã tự phân trang) và `sharePointBatchUtils.ts` thay vì viết lại fetch.
- Mọi giá trị đưa vào `$filter` phải qua `escapeODataValue` hoặc `buildOrFilter`.
- `executeSharePointBatch` không tự chia nhỏ và không throw khi thao tác con lỗi: tối đa 100 thao tác mỗi lần, luôn kiểm tra `failedCount`.
- `lstConfig` được cache 60 giây. Ghi qua `saveConfigValue` (kèm ETag, tự xóa cache và ghi log). Tài khoản nhận tiền ghi qua `bankAccountService.ts`.

## Nghiệp vụ không được phá vỡ

- **Đổi tồn kho** (trừ khi mua, hoàn khi xóa/sửa đơn) chỉ qua `applyStockChanges` trong `stockChangeService.ts`: cộng/trừ trên số mới nhất kèm ETag, gặp 412 thì đọc lại và thử tiếp. Không ghi số tồn tuyệt đối với `IF-MATCH: *`: sẽ đè lượt mua của người khác và gây bán vượt.
- **Thứ tự checkout** (`checkoutService.ts`, dùng chung cho giỏ hàng và Mua ngay): đọc lại cấu hình và kiểm tra điều kiện mua (`purchaseRuleService.ts`) → giữ tồn kho → sinh mã đơn → tạo đơn và chi tiết → xóa giỏ. Tạo đơn lỗi thì dọn đơn tạo dở rồi mới `restoreStockDeductions`; không dọn được thì KHÔNG hoàn tồn, ghi log `Cần kiểm tra`.
- **Log** (`auditLogService.ts`, list `lstLog`): ghi ở nền, lỗi ghi log không được làm hỏng thao tác chính.
- **Trạng thái là chuỗi tiếng Việt lưu trong SharePoint**, so khớp chính xác ở nhiều file. Thanh toán: `Chờ xác nhận` → `Đã thanh toán`. Bàn giao: `Chưa bàn giao` → `Chờ bàn giao` → `Đã bàn giao`. Đổi chữ là hỏng dữ liệu cũ.
- Chỉ xóa đơn chưa `Đã thanh toán`; xóa đầu đơn trước rồi mới hoàn tồn kho.
- Nội dung chuyển khoản là `muathanhly <mã đơn>` (dùng để đối soát).
- Gửi email lỗi không được làm hỏng thao tác chính.
- Kiểm tra admin, blacklist, hạn mức đều ở client, chỉ phục vụ UX; bảo mật thật nằm ở quyền trên SharePoint list.

## Quy ước code

- TypeScript: khai báo kiểu tường minh, không `any`; interface tiền tố `I`, type alias tiền tố `T`. Dùng `undefined` thay cho `null`.
- Target ES5, `lib` hạn chế: không dùng `Array.includes/find`, `Object.values/entries`, `Promise.finally`, `for...of` trên Map/Set. Code hiện có dùng `indexOf`, `filter()[0]`, `forEach`.
- React 17: function component, chưa có `createRoot`, `useId`, `useTransition`. Trang mới và thư viện nặng (`xlsx`) phải lazy-load kèm `webpackChunkName`.
- UI lấy từ `components/common`; thông báo qua `useToast`; định dạng tiền/ngày qua `utils/format.ts`; đường dẫn qua `ROUTE_PATHS`.
- SCSS: `*.module.scss`, `@import` `liquidation-theme`, dùng token `$mag-*` thay vì hardcode màu.
- Chữ hiển thị cho người dùng bằng tiếng Việt có dấu. `console` cần `// eslint-disable-next-line no-console`.
- Test đặt cạnh file, tên `*.test.ts(x)`; test service thì `jest.mock('@microsoft/sp-http')` (mẫu: `services/stockReservation.test.ts`).
- Không thêm dependency hay nâng version SPFx/React/TypeScript khi chưa hỏi.

## An toàn

- `siteUrl` mặc định là site **PROD** (`ThanhLyTaiSanPROD`). Không chạy thử thao tác ghi (tạo/xóa đơn, import Excel, mở phiên) khi chưa được đồng ý.
- Không commit URL webhook Power Automate hay access key. Không sửa tay thư mục sinh ra: `lib/`, `dist/`, `temp/`, `release/`, `sharepoint/solution/`.
- `.cursor/rules/` mô tả cấu trúc thư mục lý tưởng (`src/common`, `src/domain`), **không** phải thực tế; theo file này.
