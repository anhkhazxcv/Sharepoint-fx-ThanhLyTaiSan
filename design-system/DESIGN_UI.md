# MAG SPFx Design UI — v1.4

> Bộ quy tắc thiết kế dùng chung cho các dự án SharePoint Framework của MAG.
> **Nguồn chuẩn:** code đang chạy của dự án **PHVB – Phát hành văn bản**
> (`Sharepoint-fx-PhatHanhVanBan`, thư mục `src/webparts/phvbMag/components/`).
> Token đi kèm: [`_mag-design-tokens.scss`](./_mag-design-tokens.scss), bản copy
> nguyên văn 3 file token của PHVB.
> **Phong cách bề mặt: phẳng, không đổ bóng.** Ở điểm này, rule được ưu tiên hơn code PHVB hiện tại.
>
> Cập nhật: 2026-12-23 · Áp dụng cho: SPFx 1.20 · React 17 · `@fluentui/react` v8

**Cách dùng file này**
- Đặt thư mục `design-system/` (file này + file token) vào gốc mỗi repo.
- Thêm một dòng vào `CLAUDE.md` / `.cursor/rules` của repo:
  `UI phải tuân thủ design-system/DESIGN_UI.md; token lấy từ design-system/_mag-design-tokens.scss.`
- Quy ước đọc: **PHẢI** là bắt buộc, **NÊN** là khuyến nghị, **KHÔNG** là cấm.

---

## 0. Tinh thần thiết kế

Giao diện enterprise **ấm, trầm, dày dữ liệu**, gồm nền kem, accent **nâu đồng**
và chữ màu mực nâu. Ứng dụng chạy **bên trong khung web part SharePoint**,
không phải một trang marketing toàn màn hình.

Sáu nguyên tắc:
1. **Token trước, giá trị sau.** Không có hex, px radius hay font-size "tự nghĩ ra".
2. **Màu mang ý nghĩa.** Nâu đồng dành cho hành động chính và trạng thái được chọn. Màu trạng thái chỉ dùng để báo trạng thái.
3. **Mật độ enterprise.** Chữ cơ sở 13px, hàng bảng 48px, không dùng khoảng trắng kiểu landing page.
4. **Một nguồn ánh xạ.** Mỗi kiểu map (status → màu/icon, breakpoint, icon) chỉ được định nghĩa ở **một** chỗ.
5. **Phẳng.** Phân cấp đến từ tone bề mặt + viền 1px, **không** đến từ đổ bóng, gradient hay blur. Shadow chỉ dành cho lớp nổi tạm thời: dropdown, pop-over/callout, toast.
6. **Không dùng Fluent blue.** Fluent v8 chỉ dùng cho hành vi (picker, tooltip, callout), còn giao diện phải theo palette MAG.

---

## 1. Non-negotiables (kiểm tra trước mỗi PR)

- [ ] Font **Plus Jakarta Sans** (300–800), nạp runtime trong `WebPart.ts` (xem §3.1).
- [ ] Màu chỉ lấy từ token (`$primary-color`, `$bg-*`, `$text-*`, `$border-color`, `--st-*`…). **KHÔNG** thêm hex mới.
- [ ] `border-radius` chỉ có **3 giá trị**: `$radius-control` 4px, `$radius-card` 8px, `$radius-pill` 100px.
- [ ] Icon chỉ dùng `react-icons/fa` qua file wrapper `<Prefix>Icons.tsx`. **KHÔNG** dùng emoji, ký tự unicode hay `@fluentui/react-icons`.
- [ ] Mọi spacing dùng `$space-1…6` (4/8/12/16/24/32).
- [ ] Copy tiếng Việt đủ dấu, sentence case.
- [ ] Đủ 4 state cho dữ liệu async: loading, empty, error, forbidden/disabled.
- [ ] **Phẳng, không đổ bóng** trên card, panel, section, metric, header, button, modal. Shadow (`$elevation-2`) chỉ cho dropdown, pop-over/callout, toast.
- [ ] **Không** gradient, blur, glass. Hover **không** nhấc (`translateY`) hay scale.
- [ ] Tôn trọng `prefers-reduced-motion`.
- [ ] Không thêm dependency UI mới (PnPjs, Fluent icons, thư viện CSS) khi chưa được duyệt.

---

## 2. Màu sắc

### 2.1 Brand & bề mặt
| Token | Giá trị | Dùng cho |
|---|---|---|
| `$primary-color` | `#7B4C2C` | Primary button, tab/nav active, focus border, document spine |
| `$primary-hover` | `#5C3D2E` | Hover/press của primary |
| `$primary-light` | `#F5EBE0` | Nền nav item active, wash của hàng được chọn |
| `$bg-content` | `#FCF9F5` | Nền vùng nội dung chính (container) |
| `$bg-folders` / `$surface-muted` | `#FAF6F0` | Nền phụ: footer dialog, empty state, panel cây thư mục |
| `$bg-sidebar` / `$surface-card` / `$surface-white` | `#FFFFFF` | Sidebar, card, dialog |
| `$border-color` / `$border-subtle` | `#EFECE6` | Viền 1px mặc định |
| `$folder-accent` | `#FFD700` | **Chỉ** cho icon thư mục |
| `$sidebar-help-bg` | `#B08558` | **Chỉ** cho khối trợ giúp ở sidebar |

### 2.2 Chữ
| Token | Giá trị | Vai trò |
|---|---|---|
| `$text-ink` | `#1C1510` | Chữ chính, tiêu đề |
| `$text-ink2` | `#6B5A4A` | Chữ phụ: ô bảng, nhãn form, nav item |
| `$text-ink3` | `#B0998A` | Eyebrow, header cột, nhãn uppercase, metadata |
| `$text-main` | `#2C2520` | Chữ trong component (button, empty state). Dùng tương đương `ink` |
| `$text-muted` | `#8C827A` | Placeholder, hint, icon mặc định |

> Quy tắc: tiêu đề dùng `ink`, nội dung dùng `ink2`, nhãn và metadata dùng `ink3`. Placeholder và hint dùng `$text-muted`.

### 2.3 Semantic (thông báo, metric, validation)
| Tone | Text | Nền |
|---|---|---|
| success | `$color-success` `#2E7D32` | `$color-success-bg` `#E2ECE5` |
| warning | `$color-warning` `#EF6C00` | `$color-warning-bg` `#FFF3E0` |
| error | `$color-error` `#D32F2F` | `$color-error-bg` `#FBEAEA` |
| info | `$color-info` `#6B4AA8` | `$color-info-bg` `#F3EEFC` |
| neutral | `$color-neutral-strong` `#7A6A57` | `$color-neutral-strong-bg` `#EDE6DA` |

Tone logic dùng chung type `StatusTone = 'draft' | 'info' | 'warning' | 'success' | 'error' | 'archived'`
(tham khảo `utils/PhvbMagStatusTone.utils.ts`). Mỗi dự án **PHẢI** map trạng thái nghiệp vụ của mình vào 6 tone này, không được tạo tone mới.

### 2.4 Trạng thái quy trình (status pill)
Định nghĩa bằng CSS custom property trong mixin `phvb-color-vars`, theo bộ ba `--st-<slug>-bg / -bd / -fg`:

| Trạng thái | bg | border | fg |
|---|---|---|---|
| Bản nháp | `#ECEAE7` | `#C9C4BE` | `#4A4540` |
| Đang góp ý | `#E8EFF8` | `#A8C0E0` | `#1A4B8B` |
| Đang thẩm định | `#F0EAF8` | `#C4A8E0` | `#5B2A8B` |
| Đang phê duyệt | `#FDEBDD` | `#F2B98A` | `#B4540A` |
| Chờ cấp số | `#FDF3E0` | `#E8C87A` | `#8B5A00` |
| Đã cấp số | `#F5D98C` | `#D9B24A` | `#6B4400` |
| Chờ ban hành | `#EEF8F1` | `#BFE3CC` | `#3D8B5F` |
| Ban hành (đặc) | `#2E7D4F` | `#2E7D4F` | `#FFFFFF` |
| Từ chối (TĐ/PD) | `#FBE8E8` | `#E0A8A8` | `#8B1A1A` |

Dự án mới có trạng thái khác thì **PHẢI** thêm bộ ba `--st-*` mới trong cùng mixin và chọn màu **cùng họ tone** với bảng trên. Trạng thái kết thúc thành công dùng pill nền đặc, các trạng thái khác dùng pill nền nhạt.

### 2.5 Overlay, alpha, gradient
- Overlay dialog: `$color-overlay` `rgba(44,37,32,.45)`; overlay mạnh: `$color-overlay-strong`.
- Alpha của primary: `$color-primary-alpha-05/08/10/15/35/45`, dùng cho ring, hover wash và scrollbar.
- Gradient: **KHÔNG** dùng. Nút submit và header dialog dùng nền đặc `$primary-color` (hover `$primary-hover`). Token `$gradient-submit` và `$dialog-header-gradient` không dùng cho UI mới.

---

## 3. Typography

### 3.1 Font
```ts
// WebPart.ts: nạp 1 lần, có guard để tránh nạp trùng
const href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap';
if (!document.querySelector('link[data-mag-font="plus-jakarta-sans"]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = href;
  link.setAttribute('data-mag-font', 'plus-jakarta-sans');
  document.head.appendChild(link);
}
```
Chữ cơ sở: **13px / 1.55 / 400**, màu `$text-ink`.

### 3.2 Mixin theo vai trò (**PHẢI** dùng mixin, không set size/weight rời)
| Mixin | Size / Weight | Dùng cho |
|---|---|---|
| `ty-body` | 13 / 400 / 1.55 | Nội dung chung |
| `ty-section-title` | 14 / 800 | Tiêu đề trang, tiêu đề section |
| `ty-detail-title` | 16 / 800 / 1.3 | Tên record ở trang chi tiết |
| `ty-modal-title` | 14.5 / 800 | Tiêu đề dialog |
| `ty-page-eyebrow` | 11.5 / 600, ink3 | Dòng nhỏ phía trên tiêu đề trang |
| `ty-label-upper(-wide)` | 9.5 / 800, UPPER, ls .07–.08em, ink3 | Nhãn nhóm |
| `ty-form-label` | 10 / 800, UPPER, ink2 | Nhãn field |
| `ty-input` | 12.5 / 400 | Input, select, textarea |
| `ty-button` | 12 / 700 | Nút trong dialog |
| `ty-table-head` | 9.5 / 800, UPPER, ink3 | Header cột |
| `ty-table-cell` | 12.5 / 400 | Ô bảng |
| `ty-badge` | 10 / 700 | Status pill |
| `ty-chip` | 11 / 700 | Filter chip |
| `ty-stat-value` / `ty-stat-label` | 26 / 800 và 9.5 / 800 UPPER | Thẻ metric |
| `ty-inbox-title` / `ty-inbox-sub` | 12.5 / 700 và 11.5 / 400 | Danh sách việc cần làm |

- Font-size **chỉ** được lấy từ thang `$font-size-2xs…stat` (9 → 26px).
- Nhãn uppercase luôn đi kèm letter-spacing token (`$letter-spacing-label`).

---

## 4. Spacing, kích thước, layout

| Nhóm | Token |
|---|---|
| Spacing | `$space-1` 4 · `$space-2` 8 · `$space-3` 12 · `$space-4` 16 · `$space-5` 24 · `$space-6` 32 |
| Padding content pane | top 28 · ngang 30 · bottom 36 (`$content-pane-padding-*`) |
| Control | `$input-height` 42 · `$btn-min-height` 36 · `$table-row-height` 48 |
| Touch | `$btn-min-height-touch` 44 (tối thiểu cho mọi target trên mobile) |
| Shell | sidebar 280 (mở) / 68 (thu gọn) |
| Mobile chrome | app bar 52 · bottom nav 58 · gutter 12 |

**Breakpoint** (chỉ có 3 mốc):
| Tên | px | Ý nghĩa |
|---|---|---|
| `$bp-mobile` | 768 | Chuyển sang mobile chrome (app bar, bottom nav, dialog dạng bottom sheet) |
| `$bp-tablet` | 1024 | Thu gọn layout |
| `$bp-narrow` | 1180 | Bỏ preview pane cạnh bên |

- SCSS dùng mixin `@include on-mobile` / `on-tablet-down`. **KHÔNG** viết `@media (max-width: 767px)` thủ công.
- TS dùng `PHVB_VIEWPORT_BREAKPOINTS` + hook `usePhvbViewport(tier)` (matchMedia). Hai bên **PHẢI** được sửa cùng lúc.

**Shell desktop:** `Sidebar (280, nền trắng, viền phải 1px) | ContentPane (nền $bg-content, flex column, gap 22)`.
**Shell mobile:** 3 tầng gồm app bar, body cuộn và bottom nav. Sidebar bị ẩn.
**Cuộn:** mỗi màn hình chỉ có một vùng cuộn chính, chọn theo kiểu trang ở §4.1. Scrollbar tùy biến rộng 6px, thumb `rgba(139,90,57,.35)`, radius pill.

### 4.1 Chiều cao trang: `flow` hoặc `fit`
Khung ngoài (sidebar, app bar) luôn cố định theo chiều cao web part. Vùng nội dung bên phải **không** bắt buộc vừa một màn hình: mỗi trang **PHẢI** chọn một trong hai kiểu, dựa vào việc người dùng làm trên trang đó.

| Kiểu | Hành vi | Chọn khi | Ví dụ |
|---|---|---|---|
| **`flow`** (mặc định) | Nội dung cao tự nhiên. Cả vùng bên phải cuộn. | Người dùng đọc hoặc điền tuần tự từ trên xuống | Xem/sửa email mẫu, form cấu hình, dashboard, báo cáo tổng hợp |
| **`fit`** | Trang cao đúng bằng vùng hiển thị. Panel bên trong tự cuộn. | Người dùng cần thấy nhiều vùng cùng lúc, hoặc duyệt danh sách dài mà vẫn giữ bộ lọc, header cột, phân trang | Thư viện (cây + danh sách + preview), danh sách việc cần làm, chi tiết văn bản có preview |

Phân vân thì chọn `flow`.

**Trang `flow`:**
- Chỉ vùng nội dung bên phải được cuộn dọc. Card, form, khung xem trước bên trong **KHÔNG** đặt `height` / `max-height` cố định để tạo thêm vùng cuộn.
- Khung xem trước nội dung (email, HTML) **PHẢI** cao theo nội dung. Preview PDF/Office là ngoại lệ vì trình xem tự cuộn: đặt chiều cao cố định, tối thiểu 480px.
- `textarea` nhập nội dung dài **NÊN** tự cao theo nội dung và có chiều cao tối thiểu.
- Trang dài có nút Lưu/Gửi thì thanh action **PHẢI** `sticky` ở đáy vùng cuộn, và không che field đang focus (`scroll-padding-bottom`).
- Danh sách điều hướng cạnh nội dung (ví dụ danh sách loại mail) **NÊN** `sticky` ở đỉnh. Đây là vùng cuộn phụ duy nhất được phép, và chỉ khi danh sách cao hơn vùng hiển thị.
- Đoạn văn đọc liên tục rộng tối đa khoảng 80 ký tự (`max-width: 80ch`). Bảng và form không áp dụng giới hạn này.

**Trang `fit`:**
- Mọi flex/grid item trên đường tới vùng cuộn phải có `min-height: 0`.
- Tối đa **một** vùng cuộn dọc trong mỗi cột, không lồng vùng cuộn trong cùng một cột.
- Trang **PHẢI** có chiều cao tối thiểu: `$fit-page-min-height` (560px) cho cả trang, `$fit-body-min-height` (440px) cho riêng bảng/danh sách. Màn hình thấp hơn mức này (màn nhỏ, zoom lớn) thì cả vùng bên phải cuộn, nội dung không bị ép hay cắt.
- Khi các cột xếp chồng (≤1024), trang chuyển sang `flow`.

**Cả hai kiểu:**
- **KHÔNG** dùng `100vh` cho trang, vì web part nằm trong khung SharePoint. Lấy chiều cao từ `--phvb-available-height`.
- Đổi trang hoặc đổi mục đang xem thì cuộn về đầu. Bấm Back từ chi tiết về danh sách thì giữ vị trí cuộn cũ.
- Mobile (≤768): mặc định `flow`, trừ màn hình chỉ có danh sách hoặc preview.

---

## 5. Radius, elevation, motion, z-index

**Radius** (không có ngoại lệ):
- `$radius-control` **4px**: button, input, select, textarea, icon-button, nav item
- `$radius-card` **8px**: card, container, modal, dropdown, list row, metric, empty state
- `$radius-pill` **100px**: status pill, badge, tag, filter chip, avatar, nút header bo tròn
- Bo một phía thì ghép từ token: `$radius-card $radius-card 0 0` (bottom sheet mobile).

**Bề mặt & elevation** (phẳng):
- Phân cấp chỉ bằng **tone nền + viền 1px**: nền trang `$bg-content` → card/panel `$surface-card` + viền `$border-color` → vùng phụ `$surface-muted`.
- **KHÔNG** dùng `box-shadow` cho: card, surface, section, panel, metric card, page header, sidebar, button (kể cả CTA chính), modal/dialog, bottom sheet.
- Shadow **chỉ** dùng cho lớp nổi tạm thời: dropdown, pop-over/callout, toast. Dùng `$elevation-2` (`0 8px 24px rgba(123,76,44,.05)`), không có bậc nào khác.
- Modal/dialog tách khỏi nền bằng overlay `$color-overlay` + viền 1px `$border-color`, **không** dùng bóng.
- Focus ring (`phvb-focus-ring`) là ngoại lệ, vì đây là chỉ báo a11y chứ không phải đổ bóng.
- `$shadow-card`, `$shadow-sm`, `$shadow-lg`, `$elevation-1`, `$elevation-3` vẫn còn trong file token nhưng **không** dùng cho UI mới.

**Motion:**
- `$transition-fast` .15s · `$transition-base` .18s · `$transition-slow` .2s (ease)
- Dialog vào: `fadeIn` .2s cho overlay và nội dung. Không dùng `scaleUp` hay bounce (cubic-bezier vượt ngưỡng).
- Hover chỉ đổi **màu nền, viền hoặc chữ** (`$transition-fast`). **KHÔNG** `translateY`, scale hay tăng shadow.
- Skeleton shimmer 1.2s. **PHẢI** có `@include phvb-reduced-motion` hoặc rule reduced-motion ở container.

**Z-index:** `$z-dropdown` 100 · `$z-sticky` 200 · `$z-overlay` 600 · `$z-modal` 1300 (global loading = `$z-modal + 1`).

**Focus:** mọi control dùng `&:focus-visible { @include phvb-focus-ring; }` (ring 2px `rgba(123,76,44,.35)`). Input khi focus: viền `$primary-color` + ring 3px `$color-primary-alpha-08`.

---

## 6. Icon

- Thư viện: **`react-icons/fa` v4** (Font Awesome 5).
- **PHẢI** đi qua file wrapper `components/<Prefix>Icons.tsx`. Mỗi icon là một component đặt tên theo **ngữ nghĩa** (`SidebarHomeIcon`, `StatusRejectedIcon`, `CloseIcon`), không đặt theo tên glyph.
- Mọi icon có `aria-hidden`. Nhận `className` và `style`.
- Kích thước: `.iconSizeSm` 14 · `.iconSizeMd` 18 · `.iconSizeLg` 22; icon trong pill 10px.
- Màu mặc định qua CSS var: `var(--phvb-primary)`, `var(--phvb-text-muted)`, `var(--phvb-folder-accent)`.
- File Office (Word/Excel/PDF/PPT) dùng SVG asset trong `assets/`, đây là ngoại lệ duy nhất cho SVG.

---

## 7. Công thức component

### 7.1 Button
| Biến thể | Class / mixin | Spec |
|---|---|---|
| **Header primary** (CTA chính của trang) | `phvb-btn-header-primary` | Pill, nền `$primary-color`, chữ trắng 13.5/700, padding 10×22, **không shadow**; hover nền `$primary-hover`, không nhấc |
| **Header outline** | `phvb-btn-header-outline` | Pill, nền trắng, viền `$border-color`, chữ `$text-main` 13.5/600, **không shadow**; hover nền `$bg-folders` |
| **Submit** (trong dialog) | `.btnSubmit` / `phvb-btn-submit` | Radius 4, nền đặc `$primary-color`, chữ trắng, min-h 36, không gradient, không shadow; hover `$primary-hover`; disabled opacity .6 |
| **Secondary** (Hủy/Đóng) | `.btnSecondary` | Radius 4, nền trắng, viền `$border-color`, chữ `$text-main`; hover nền `$bg-folders`, không nhấc, không shadow |
| **Ghost / icon** | `.btnIcon` | Không nền, icon 18px |

- Mỗi màn hình chỉ có **một** primary. Mỗi dialog chỉ có **một** submit.
- Dùng component `<Prefix>Button variant="submit|secondary|ghost">`, mặc định `type="button"`.
- Thứ tự trong footer dialog: `[Secondary] [Submit]`, căn phải, gap 12.

### 7.2 Dialog / Modal
- Dùng primitive `<Prefix>Dialog isOpen title size="sm|md|lg" variant="modal|confirm" footer onDismiss>`.
- Overlay fixed, `100dvh`, nền `$color-overlay`, **không blur**, padding 24, z 600.
- Nội dung: trắng, radius 8, viền 1px `$border-color`, **không shadow**, rộng 760 (md) / `min(920px,100%)` (lg), max-height 94vh.
- Header: layout theo `phvb-dialog-header`, nền đặc `$primary-color` (không gradient), tiêu đề trắng `ty-modal-title`, padding 16×22. Nút đóng dùng `phvb-dialog-header-close` + `CloseIcon` + `aria-label="Đóng"`.
- Footer: nền `$bg-folders`, viền trên 1px, padding 24×32, căn phải.
- A11y: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`. Click overlay để đóng, click nội dung thì `stopPropagation`.
- Mobile (≤768): modal full màn hình, radius 0. Dialog confirm hiện dạng **bottom sheet** (radius trên 8, `max-height: 92dvh`, padding đáy cộng `env(safe-area-inset-bottom)`), hai nút chia đôi bề ngang.

### 7.3 Card / Surface / Section
- `<Prefix>Surface>`: trắng, viền 1px `$border-subtle`, radius 8, **không shadow**. Card click được thì hover đổi viền sang `$color-primary-alpha-35`, không nhấc, không bóng.
- `<Prefix>SectionShell title icon action>`: Surface + padding 16×24, margin-bottom 24, header flex có tiêu đề `ty-section-title` và action ở bên phải.
- **Document spine** (dấu hiệu nhận diện MAG): `@include phvb-document-spine`, viền trái 3px `$primary-color`, padding-left trừ đi 3px. Chỉ dùng cho card đại diện **văn bản/hồ sơ** và metric card, **không** dùng làm trang trí chung.

### 7.4 Page header
`<Prefix>PageHeader eyebrow title subtitle count headerActions>`
- Bố cục: eyebrow (`ty-page-eyebrow`), title h2 (`ty-section-title`, ink), subtitle; khu action nằm bên phải.
- Padding 24/24/12, viền dưới 1px `$border-subtle`, nền trắng.
- Thứ tự action từ trái sang phải: phụ (outline) rồi đến primary ngoài cùng bên phải.

### 7.5 Bảng
- `th`: `ty-table-head`, padding 8×13, nền `#FAFAF8`, viền dưới `#F0EBE4`.
- `td`: `ty-table-cell`, màu `$text-ink2`, padding 10×13, viền dưới `#F0EBE4`, `vertical-align: middle`.
- Chiều cao hàng ≥ `$table-row-height` 48. Hàng click được có `cursor: pointer`, hover nền `#FFFCF8` và `focus-visible` ring. Hàng được chọn dùng `$primary-light`.
- Wrapper có `overflow-x: auto`. Từ tablet trở xuống, **NÊN** chuyển sang dạng card (xem `MobileRequestCard`).
- Phân trang bằng `<Prefix>ListPager>` đặt dưới bảng.

### 7.6 Status pill
- `inline-flex`, gap 4, padding `2px 8px`, viền 1px, radius pill, `ty-badge`, icon 10px.
- Màu lấy **chỉ** từ `--st-*-bg/bd/fg`.
- **PHẢI** có một component duy nhất `<Prefix>RequestStatusBadge>` cùng các hàm `resolve…ClassName` / `resolve…Icon`, được dùng chung cho bảng desktop và card mobile. Pill luôn có **icon + chữ**, không truyền tải trạng thái chỉ bằng màu.

### 7.7 Form
- Nhóm field: flex column, gap 6. Nhãn dùng `ty-form-label` (UPPER 10/800 ink2). Subtitle 10.5 ink3.
- Input/Select/Textarea: padding 8×11, viền 1.5px `$input-border`, radius 4, nền trắng, `ty-input`, placeholder `$text-muted`.
- Focus: viền `$primary-color` + ring 3px alpha 08. Lỗi: viền `$color-error` + helper text `$color-error` ngay dưới field.
- Field bắt buộc: thêm `<span class="required">*</span>` sau nhãn, màu `$color-error`, margin-left 2px.
- Picker người dùng/ngày dùng Fluent v8 (`PeoplePicker`, `DatePicker`) được bọc lại để override style theo token.

### 7.8 Tab
- Thanh tab: viền dưới 1px `$border-subtle`, padding ngang 16.
- Tab: padding 14×16, 12.5/700, `$text-ink2`, gạch dưới 2px trong suốt. Tab **active**: chữ và gạch dưới `$primary-color`.
- Bộ đếm cạnh tab dùng pill nhỏ. Không lặp lại tiêu đề tab thành heading ngay bên dưới.

### 7.9 Sidebar nav
- Item: padding 7×10, radius 4, gap 12, 12.5/500, `$text-ink2`.
- **Active**: nền `$primary-light`, chữ và icon `$primary-color`, 700, kèm thanh chỉ báo bên trái (`::before`, cao 50%).
- Thu gọn còn 68px: chỉ hiện icon, nhãn hiện qua tooltip.

### 7.10 Feedback states
| State | Component | Spec |
|---|---|---|
| Loading (khối) | `<Prefix>Skeleton variant="line|card|tile|tableRow" count>` | Shimmer 1.2s, `aria-hidden` |
| Loading (thao tác) | `<Prefix>LoadingOverlay variant="local|global" message>` | Nền kem `rgba(252,249,245,.78)`, không blur, GIF thương hiệu, `role="status" aria-live="polite"` |
| Empty | `<Prefix>EmptyState message hint actionLabel onAction>` | Nền `$surface-muted`, viền **dashed** 1px, radius 8, padding 32×24; message 14/600; hint 13 muted (max 36ch); tối đa 1 action (primary, radius 4) |
| Error | `EmptyState role="alert"` + nút "Thử lại" | Nội dung nêu rõ việc gì đã thất bại |
| Banner kết nối/hệ thống | `.connectionBanner` | Nền `$surface-muted`, viền `$border-subtle`, radius 8, chữ đậm màu primary |
| Toast | `ToastService.success/error/info/warning` | `react-toastify`, top-right, 3000ms, theme light. **KHÔNG** gọi `toast()` trực tiếp |

---

## 8. Nội dung & ngôn ngữ

- Tiếng Việt đủ dấu. **Sentence case** cho nhãn và nút (`Tạo văn bản`, `Tải template`). Chữ UPPERCASE chỉ tạo bằng CSS (`text-transform`), không gõ hoa trong chuỗi.
- Nhãn field là danh từ. Nút là động từ mệnh lệnh (`Tạo`, `Gửi`, `Ban hành`, `Thu hồi`, `Đóng`).
- Giọng trung tính: không dùng "tôi/bạn", không dùng emoji, không dùng giọng marketing.
- Chuỗi trạng thái, vai trò và tên list **PHẢI** lấy từ hằng trong `config/<Prefix>.configuration.ts`, không hard-code.
- Ngày giờ chỉ được format qua util dùng chung (`<Prefix>DateTime.utils.ts`), không format tại component.

---

## 9. Cấu trúc code UI

```
src/webparts/<name>/components/
  <Prefix>.module.scss            ← entry DUY NHẤT của CSS Module
  _<Prefix>.typography.scss  ┐
  _<Prefix>.colors.scss      ├─ hoặc 1 file _mag-design-tokens.scss (copy từ design-system/)
  _<Prefix>.design-tokens.scss┘
  _<Prefix>.shell.scss / content / modals / tables / detail / home / preview / animations
  _<Prefix>.mobile.scss           ← import CUỐI CÙNG (ghi đè @media)
  primitives/  Button · Dialog · Surface · DateOnlyField
  <Prefix>Icons.tsx · <Prefix>EmptyState.tsx · <Prefix>Skeleton.tsx · <Prefix>LoadingOverlay.tsx
  <Prefix>PageHeader.tsx · <Prefix>SectionShell.tsx · <Prefix>RequestStatusBadge.tsx
```
- Thứ tự import trong module: `typography → colors → design-tokens`, sau đó các mixin button, root container, rồi đến các partial, `mobile` đặt cuối.
- Root container **PHẢI** `@include phvb-typography-vars; @include phvb-color-vars;` để CSS var có hiệu lực, đồng thời set `font-family`, `box-sizing: border-box` cho `*` và rule reduced-motion.
- Tên class viết camelCase. Các partial giữ chung một CSS Module (không tách nhiều module).
- Giữ nguyên tên token SCSS và tiền tố CSS var `--phvb-*` / `--st-*` ở **mọi** dự án, để file token copy qua lại mà không phải sửa.
- Primitive dùng chung (Button, Dialog, Surface, EmptyState, Skeleton, LoadingOverlay, PageHeader, SectionShell, StatusBadge) **NÊN** được copy nguyên logic, chỉ đổi tiền tố tên component.

---

## 10. Quy trình đồng bộ giữa các dự án

1. **PHVB là nguồn chuẩn.** Mọi thay đổi token phải được làm ở PHVB trước và được review.
2. Sau khi merge, chạy lại lệnh ghép 3 partial thành `design-system/_mag-design-tokens.scss`, tăng version ở đầu file và ở tiêu đề tài liệu này.
3. Copy thư mục `design-system/` sang từng repo. **KHÔNG** sửa token tại repo đích.
4. Cần token mới (màu, radius, size)? Ghi nhận khoảng trống đó và đề xuất cho PHVB, **không** tự tạo giá trị cục bộ.
5. Ghi lại thay đổi ở mục **Changelog** cuối file.

---

## 11. Anti-pattern (từ chối khi review)

- Dùng Fluent blue `#0078D4` hoặc theme Fluent mặc định thay cho palette MAG.
- Dùng radius 6/10/12/16/20/24px, `999px` hoặc `50%`. Phải dùng `$radius-pill`.
- Viết hex trực tiếp trong partial (ví dụ `#E5D6C7`, `#B54033`) thay vì token.
- Font-size lẻ ngoài thang (13.5px ngoài mixin button, 22px…).
- Có hai nút cùng trông như primary trong một màn hình hoặc một dialog.
- Có hai bảng ánh xạ status → màu (một cho bảng, một cho mobile).
- Breakpoint hard-code lệch với `PHVB_VIEWPORT_BREAKPOINTS`.
- Hero toàn khung, ảnh trang trí, sticker, badge nổi, gradient, blur, glass.
- Hover có nhấc (`translateY`), scale hoặc bounce. Animation loop trang trí.
- Dùng emoji hoặc ký tự (✓ ✕ ▶) làm icon. Ghép chữ viết tắt trong vòng tròn thay icon.
- Ép trang đọc/điền nội dung dài vừa một màn hình, khiến người dùng phải cuộn trong khung nhỏ (xem §4.1).
- Vùng cuộn dọc lồng nhau trong cùng một cột. Scrollbar mặc định to và luôn hiện.
- Dùng document spine (viền trái nâu) làm trang trí cho card không phải văn bản.
- Đổ bóng trên card, panel, metric, button, header hoặc modal. Shadow chỉ được dùng cho dropdown, pop-over và toast.

---

## 12. Checklist PR (UI)

**Token & layout**
- [ ] Không có hex, radius px hay font-size mới ngoài token
- [ ] Spacing theo `$space-*`; breakpoint theo mixin hoặc hook
- [ ] Trang đã chọn kiểu `flow` hoặc `fit` đúng nghiệp vụ (§4.1); không có vùng cuộn dọc lồng nhau
- [ ] Bố cục phân cấp: tiêu đề → toolbar/filter → nội dung; mỗi màn hình chỉ có một primary

**Component**
- [ ] Đã dùng lại primitive và pattern có sẵn (Dialog, Button, Surface, StatusBadge…)
- [ ] Icon đi qua wrapper, có `aria-hidden`
- [ ] Fluent v8 đã được override theo token
- [ ] Bề mặt phẳng: không có `box-shadow` ngoài dropdown, pop-over và toast; không gradient, blur; hover không nhấc

**State & a11y**
- [ ] Có đủ loading / empty / error / forbidden
- [ ] Field có label; có `focus-visible`; dialog có `aria-modal` và `aria-labelledby`
- [ ] Trạng thái không truyền tải chỉ bằng màu
- [ ] Touch target ≥ 44px ở mobile; chạy đúng ở 768 / 1024 / 1180
- [ ] Reduced-motion hoạt động

---

## Changelog
- **v1.4 (2026-12-23):** Áp dụng vào PHVB. Thêm token `$input-border`, `$table-head-bg`, `$table-border`, `$row-hover-bg`, `$icon-size-sm/md/lg`, `$font-size-btn-header`, `$fit-page-min-height`, `$fit-body-min-height`. Mixin `phvb-dialog-header` dùng nền đặc. Trang `fit` có chiều cao tối thiểu thay cho ngưỡng 600px. Đổi tên file: `DESIGN_UI.md` (giao diện), `DESIGN_SYSTEM.md` (kiến trúc, code).
- **v1.3 (2026-12-23):** Thêm §4.1 chiều cao trang: chọn `flow` (dài theo nội dung) hoặc `fit` (vừa màn hình) theo nghiệp vụ. Token không đổi.
- **v1.2 (2026-11-05):** Chuyển sang phong cách phẳng: không đổ bóng, không gradient, blur hay hover nhấc. Bỏ Phụ lục A (nợ thiết kế PHVB).
- **v1.1 (2026-11-05):** Bắt buộc đổ bóng (đã hoàn tác ở v1.2).
- **v1.0 (2026-11-05):** Khởi tạo từ PHVB (`_PhvbMag.colors.scss`, `_PhvbMag.typography.scss`, `_PhvbMag.design-tokens.scss`, các primitive và component dùng chung).
