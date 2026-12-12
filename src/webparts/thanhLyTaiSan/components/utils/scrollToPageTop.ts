/**
 * Đưa người dùng về đầu trang. SharePoint cuộn trong một vùng riêng chứ không phải window,
 * nên phải đặt lại mọi phần tử cha thay vì chỉ gọi window.scrollTo.
 */
export function scrollToPageTop(element: HTMLElement | undefined): void {
  let current: HTMLElement | undefined = element;

  while (current) {
    current.scrollTop = 0;
    current = current.parentElement ?? undefined;
  }
}
