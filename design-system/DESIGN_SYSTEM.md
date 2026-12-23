# MAG SPFx Design System — v1.0

> Quy tắc **kiến trúc / system design** dùng chung cho các dự án SharePoint Framework của MAG.
> **Nguồn chuẩn:** dự án **PHVB – Phát hành văn bản** (`src/webparts/phvbMag/`), đã lọc bỏ các điểm
> PHVB đang làm chưa tốt (xem mục "Bài học từ PHVB" cuối file).
> Đi cặp với [`DESIGN_UI.md`](./DESIGN_UI.md) (UI/visual). File này lo phần code, dữ liệu, quy trình.
>
> Cập nhật: 2026-11-05 · Áp dụng cho: SPFx 1.20 · React 17 · TypeScript 4.7 · `@fluentui/react` v8 · không PnPjs
>
> Quy ước: **PHẢI** = bắt buộc, **NÊN** = khuyến nghị, **KHÔNG** = cấm. `<P>` = prefix dự án (VD `PhvbMag`).

**Cách dùng**
- Copy thư mục `design-system/` vào gốc repo mới.
- Thêm vào `CLAUDE.md` / `.cursor/rules`:
  `Kiến trúc phải tuân thủ design-system/DESIGN_SYSTEM.md; UI tuân thủ design-system/DESIGN_UI.md.`

---

## 0. Nguyên tắc nền

1. **Một nguồn sự thật (SSOT).** Tên list/library, field, status, role, mail type, limit chỉ khai báo ở `config/`. Code khác chỉ import.
2. **Phụ thuộc một chiều.** UI → hooks → services → repositories → infrastructure. Không lớp nào import ngược lên.
3. **Trạng thái nghiệp vụ là state machine.** Mọi chuyển trạng thái đi qua đúng một chỗ, có bảng chuyển hợp lệ.
4. **Client không phải ranh giới bảo mật.** Kiểm tra quyền ở UI chỉ để ẩn/hiện nút.
5. **Browser không chạy việc nặng.** Việc dài, nhiều bước, cần quyền cao → Power Automate / Azure Function, trả 202.
6. **Không bịa domain.** Thiếu thông tin list/field/status → để TODO hoặc hỏi, không tự đặt tên.

---

## 1. Cấu trúc thư mục

```
src/webparts/<p>/
  <P>WebPart.ts            # bootstrap: context, font, env, render root. Không business logic.
  config/                  # SSOT: list titles, REQUEST_STATUS, ROLES, MAIL_TYPE, limits, TTL
  models/                  # interface/type thuần, không import runtime
  infrastructure/          # HTTP SharePoint/Graph, file upload, site resolve, error class, logger
  repositories/            # 1 repository / 1 list hoặc library: query + map raw → model
  domain/                  # (NÊN) state machine, permission rules, validation — hàm thuần
  services/                # use case: 1 service / 1 luồng nghiệp vụ, gọi repository
  hooks/                   # trạng thái async cho UI, gọi services
  context/                 # chỉ cho state xuyên suốt (busy, preview, saved, current user)
  components/
    primitives/            # Button, Dialog, Surface, Field — bọc Fluent theo design system
    mobile/                # biến thể mobile
    <Feature>*.tsx         # view / dialog / panel
  utils/                   # helper thuần, không gọi mạng
  loc/                     # string localize
```

### 1.1 Ma trận import (PHẢI)

| Lớp \ được import → | config | models | infrastructure | repositories | domain | services | hooks | context | components |
|---|---|---|---|---|---|---|---|---|---|
| **components** | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| **hooks / context** | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **services** | ✅ | ✅ | ✅ (logger, error) | ✅ | ✅ | ✅ (service khác, tránh vòng) | ❌ | ❌ | ❌ |
| **repositories** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **infrastructure** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **domain / utils** | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |

- `SharePointRequestError`, logger, retry **PHẢI** nằm trong `infrastructure/`, không trong `services/` (tránh vòng phụ thuộc infra → services).
- `utils/` và `domain/` **KHÔNG** gọi mạng, **KHÔNG** import service singleton → test được bằng Jest thuần.
- **NÊN** bật rule ESLint `import/no-restricted-paths` (hoặc `no-restricted-imports`) để máy chặn vi phạm.

### 1.2 Đặt tên
- File: `<P><Feature>.<layer>.ts` — VD `PhvbMagBanHanh.service.ts`, `PhvbMag.repository.ts`, `PhvbMagRole.utils.ts`.
- Service export **1 class + 1 singleton**: `export class XService {…}` / `export const xService = new XService();`.
- Hook: `use<P-short><Feature>` — VD `usePhvbLibrary`.
- Field SharePoint giữ nguyên internal name trong repository; model dùng camelCase tiếng Anh hoặc không dấu, map ở repository.

---

## 2. Config (SSOT)

- `config/<P>.configuration.ts` **PHẢI** chứa: tên list/library, `REQUEST_STATUS`, `ROLES`, `SEND_MAIL_TYPE`, field nhóm/option, page size, batch size, cache TTL, file accept.
- Hằng nghiệp vụ khai báo `as const` + export type union:
  ```ts
  export const REQUEST_STATUS = { BAN_NHAP: 'Bản nháp', DANG_PHE_DUYET: 'Đang phê duyệt', /*…*/ } as const;
  export type RequestStatus = typeof REQUEST_STATUS[keyof typeof REQUEST_STATUS];
  ```
- **KHÔNG** viết literal status/role/list name ở component hay service (`'Ban hành'`, `'InDoc_Release'`…). Label hiển thị khác giá trị lưu → tạo map `STATUS_LABEL` trong config.
- Config theo môi trường (site URL, flow URL, tenant) để ở `config/env/<env>.json`, chọn bằng script `use-env.js` trước khi build. **KHÔNG** hardcode tenant URL trong `src/`.
- Config nghiệp vụ admin cần sửa không cần deploy (nội dung mail, nhãn, số ngày) → đặt ở **list config** (`lstConfig*`), đọc qua service có cache; giá trị mặc định + min/max nằm trong file config.
- Script sinh data-model (`npm run export:data-model`) **NÊN** có từ ngày đầu để tài liệu list/field luôn khớp code.

---

## 3. Data access

### 3.1 Infrastructure — HTTP client duy nhất
- Mọi lời gọi `spHttpClient` / `aadHttpClient` / `MSGraphClient` **PHẢI** đi qua `infrastructure/`. Service và repository không gọi `context.spHttpClient.*` trực tiếp, không tự ghép `/_api/`.
- HTTP wrapper **PHẢI** có:
  - `ensureOk()` ném `SharePointRequestError { status, url, details, retryAfter }`.
  - Retry có backoff cho **429 / 503**, đọc `Retry-After`; tối đa 3 lần; chỉ retry GET hoặc request idempotent.
  - Header chuẩn `Accept: application/json;odata=nometadata`.
  - Hook log lỗi API (ghi list `Log` hoặc console ở dev).
  - Hỗ trợ `AbortSignal`.
- Upload file > 10MB **PHẢI** dùng chunked upload (`startUpload/continueUpload/finishUpload`).

### 3.2 Repository
- Một repository / một list (hoặc nhóm list cùng shape). Chỉ làm: build query OData, gọi infra, map raw → model.
- **PHẢI** luôn `$select` cột cần, `$top` có giới hạn, `$expand` chỉ khi dùng. **KHÔNG** `select *`.
- List có thể > 5.000 item: lọc trên **cột đã index**, phân trang bằng `@odata.nextLink` / `$skiptoken`, **KHÔNG** `$skip`.
- Đọc nhiều item theo ID → gộp `$filter=Id eq 1 or Id eq 2…` theo chunk (≤ 25) hoặc dùng `$batch`; **KHÔNG** N+1 trong vòng lặp.
- Ghi item **PHẢI** gửi `If-Match: <etag>` khi đổi trạng thái hoặc dữ liệu có thể bị nhiều người sửa; 412 → báo "Dữ liệu đã thay đổi, tải lại".

### 3.3 Cache
- Dữ liệu ít đổi (config list, role, danh mục) cache trong memory + `sessionStorage` với TTL khai báo ở config.
- Mọi đọc/ghi storage qua `utils/<P>Storage.utils.ts` có `try/catch` và key prefix theo site.
- Sau khi ghi, service **PHẢI** invalidate cache liên quan (tab count, list…).

---

## 4. Domain & workflow

### 4.1 State machine
- Khai báo **bảng chuyển trạng thái** một chỗ (`domain/<P>Workflow.machine.ts`):
  ```ts
  export const TRANSITIONS: Record<WorkflowAction, { from: RequestStatus[]; to: RequestStatus; roles: Role[] }> = {
    submit:  { from: [REQUEST_STATUS.BAN_NHAP], to: REQUEST_STATUS.DANG_GOP_Y, roles: ['owner'] },
    approve: { from: [REQUEST_STATUS.DANG_PHE_DUYET], to: REQUEST_STATUS.CHO_CAP_SO, roles: ['pheDuyet'] },
    // …
  };
  ```
- `canDo(action, item, user)` (UI dùng để hiện nút) và `transition(action, item)` (service dùng để ghi) **PHẢI** đọc cùng bảng này.
- **Chỉ một service** (`<P>WorkflowTransition.service.ts`) được ghi field trạng thái. Service khác muốn đổi trạng thái → gọi service này.
- Mỗi lần chuyển **PHẢI**: kiểm tra `from` hợp lệ → PATCH có ETag → ghi lịch sử (`LichSu*`) → gửi mail (nếu có). Thứ tự cố định, lỗi bước sau không rollback bước trước nhưng phải log + cho retry.

### 4.2 Biến thể nghiệp vụ
- Các loại yêu cầu khác nhau (VD Viết mới / Điều chỉnh) **PHẢI** tách bằng strategy hoặc `switch` tập trung, có hàm `is<Loại>()` trong `domain/`. **KHÔNG** rải `if (loai === 'Điều chỉnh')` khắp component.

### 4.3 Validation
- Rule validate form để trong `domain/` hoặc `utils/<P>…Validation.utils.ts`, hàm thuần, trả về `{ field, message }[]`. UI và service gọi cùng hàm.

---

## 5. Bảo mật

- Kiểm tra quyền ở client (`utils/<P>Role.utils.ts`, `…Permission.utils.ts`) **chỉ là UX**.
- Ràng buộc thật **PHẢI** nằm ở server, chọn ít nhất một:
  - Item-level permission / unique permission trên list/library (break inheritance theo giai đoạn).
  - Ghi trạng thái qua Power Automate / Azure Function chạy bằng account dịch vụ, flow tự kiểm tra role.
  - List chứa dữ liệu nhạy cảm (role, config) chỉ cho Admin Edit; user thường Read.
- **KHÔNG** để URL flow có SAS, secret, client secret trong bundle nếu flow có thể làm việc vượt quyền user; flow **PHẢI** tự xác thực người gọi (VD kiểm tra `itemId` + role trong list).
- Không lưu dữ liệu nhạy cảm trong `localStorage`.

---

## 6. Việc chạy lâu / nhiều bước

Chuyển ra backend (Power Automate HTTP trigger trả **202**, hoặc Azure Function) khi có ít nhất một điều sau:
- > ~20 lời gọi API, hoặc > ~10 giây.
- Copy/move nhiều file, tạo cây thư mục, gửi mail hàng loạt.
- Cần quyền cao hơn user hiện tại.

Yêu cầu:
- Request **idempotent** (gửi `itemId` + `operationId`; chạy lại không nhân đôi file/mail).
- Ghi tiến độ/kết quả vào field hoặc list để UI poll; UI hiển thị "Đang xử lý" thay vì chờ.
- Flow nằm trong `power-automate/` của repo, có `README.md` (body mẫu, license, connection), package zip và script đóng gói.

---

## 7. Services, hooks, components

### 7.1 Kích thước (NÊN, review phải giải thích nếu vượt)
| Loại | Ngưỡng |
|---|---|
| Service / repository | ≤ 500 dòng |
| Component `.tsx` | ≤ 400 dòng |
| Hook | ≤ 250 dòng |
| SCSS partial | ≤ 800 dòng |
| Root component (`<P>.tsx`) | chỉ routing + provider, ≤ 300 dòng |

Vượt ngưỡng → tách theo sub-feature (`…Detail.Header`, `…Detail.Documents`), không tách theo kỹ thuật.

### 7.2 Hooks
- Component **KHÔNG** gọi service trực tiếp; mọi async qua hook trả `{ data, loading, error, reload }`.
- Hook **PHẢI** hủy/bỏ qua kết quả khi unmount hoặc tham số đổi (AbortController hoặc cờ `cancelled`) để tránh race khi chuyển tab nhanh.
- Request song song độc lập dùng `Promise.all`; tránh `await` tuần tự không cần thiết.

### 7.3 Context
- Chỉ cho state xuyên suốt nhiều view. Value **PHẢI** `useMemo`; tách context đọc/ghi nếu re-render nhiều.
- **KHÔNG** dùng thêm thư viện state (Redux, Zustand…) khi chưa duyệt.

### 7.4 Routing
- `react-router-dom` v6 với `HashRouter`/`MemoryRouter` (không phá URL trang SharePoint). Route path khai báo hằng trong config.

---

## 8. Lỗi & log

- Một class lỗi chuẩn (`SharePointRequestError`) + helper `toUserMessage(error)` map status → câu tiếng Việt (403 → "Bạn không có quyền…", 404, 412, 429…).
- UI báo lỗi bằng toast (`react-toastify`) hoặc inline; **KHÔNG** `alert()`.
- **KHÔNG** `catch {}` rỗng. Catch rồi bỏ qua **PHẢI** có comment lý do.
- Log nghiệp vụ quan trọng (ban hành, thu hồi, xóa) ghi list `Log` với payload đã cắt theo giới hạn Note (≤ 63.999 ký tự).
- `console.*` chỉ trong logger; production bundle không có `console.log` rải rác.

---

## 9. Build, môi trường, repo

- Script chuẩn trong `package.json`: `serve`, `build`, `build:uat`, `build:prod`, `clean`, `test`, `lint`.
- `.gitignore` **PHẢI** bỏ: `node_modules`, `lib`, `dist`, `temp`, `release`, `*.sppkg`, `*.module.scss.ts`.
- `.nvmrc` khớp `engines.node`.
- Version `package-solution.json` tăng mỗi lần deploy; ghi changelog ngắn trong commit.
- **KHÔNG** thêm dependency mới (PnPjs, `@fluentui/react-icons`, date lib, state lib, CSS lib) khi chưa duyệt.

---

## 10. Kiểm thử

- **PHẢI** có Jest chạy được (`npm test`) cho `domain/` và `utils/` thuần: state machine, permission, validation, map dữ liệu, text lịch sử.
- File test đặt cạnh code: `X.utils.test.ts`.
- Không bắt buộc test component; thay bằng **ma trận test thủ công Role × Status** trong `docs/`, cập nhật khi thêm trạng thái/role.
- **NÊN** có pipeline tối thiểu (lint + test + `gulp bundle --ship`) chạy khi mở PR.

---

## 11. Tài liệu & AI agent

Mỗi repo **PHẢI** có:
- `CLAUDE.md` (và/hoặc `AGENTS.md`): stack, lệnh, kiến trúc, non-negotiables — trỏ tới 2 file rule này.
- `docs/<P>_Luong_TrangThai.md`: luồng trạng thái + vai trò bằng tiếng Việt, có sơ đồ.
- `docs/<P>_DataModel_Lists_Fields.xlsx`: sinh tự động từ manifest.
- `.claude/skills/` hoặc `.cursor/rules/`: skill dùng lại (`spfx-feature-implementer`, `safe-refactor`, `senior-se-review`, `spfx-enterprise-ui`).
- Tài liệu **PHẢI** khớp code (VD CLAUDE.md không được nói "không có test" khi đã có file test).

---

## 12. Checklist PR

- [ ] Không có literal list name / status / role / mail type ngoài `config/`.
- [ ] Không gọi `spHttpClient` hay ghép `/_api/` ngoài `infrastructure/`.
- [ ] Không import ngược lớp (infra/repo/utils → services; components → services/repo).
- [ ] Đổi trạng thái chỉ qua WorkflowTransition service, có ETag, có ghi lịch sử.
- [ ] Query có `$select`, `$top`, lọc cột index; không N+1.
- [ ] Hook có hủy request; có đủ state loading / empty / error / forbidden.
- [ ] Việc nặng đã đưa ra backend hoặc có lý do giữ ở client.
- [ ] File mới không vượt ngưỡng kích thước (hoặc giải thích).
- [ ] `npm test` pass; đã chạy `npm run serve` thử đúng role + trạng thái bị ảnh hưởng.
- [ ] UI tuân thủ `DESIGN_UI.md`.

---

## Phụ lục — Bài học từ PHVB (điểm rule này sửa so với code hiện tại)

| Vấn đề ở PHVB | Rule tương ứng |
|---|---|
| ~41 chỗ ghép `/_api/` và gọi `spHttpClient` trực tiếp trong services (Attachment, IssuancePublish, CommentAttachment…) | §3.1 |
| `infrastructure/`, `repositories/`, `utils/` import `services/PhvbMag.error`, `PhvbMagLog.service` | §1.1 |
| Field `StatusApproved` được ghi ở 5 service dù đã có `WorkflowTransition.service` | §4.1 |
| Không có ETag / `If-Match` → 2 người duyệt cùng lúc có thể ghi đè | §3.2, §4.1 |
| File lớn: IssuancePublish 1.6k, DocumentLibrary 1.4k, CreateModal 1.2k, `PhvbMag.tsx` 1.2k, `_detail.scss` 3.3k dòng | §7.1 |
| Copy ban hành chạy trên browser (đang chuyển sang PA 202 — đúng hướng) | §6 |
| Literal `'Ban hành'`, `'Đang phê duyệt'` trong component; emoji `📁` làm icon mặc định trong config | §2, DESIGN_UI |
| Có 4 file `.test.ts` nhưng chưa cấu hình Jest; CLAUDE.md ghi "không có test" | §10, §11 |
| Hook chưa có AbortController | §7.2 |
