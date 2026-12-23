import * as React from 'react';

const MIN_HEIGHT: number = 480;

function toNumber(value: string): number {
  return parseFloat(value) || 0;
}

/**
 * Chiều cao từ đỉnh web part tới đáy màn hình, tính ở vị trí chưa cuộn.
 * Trừ khoảng đệm phía dưới của các khung SharePoint bao ngoài để không sinh thanh cuộn thừa.
 */
export function measureAvailableHeight(element: HTMLElement): number {
  let top: number = element.getBoundingClientRect().top + window.pageYOffset;
  let bottomSpace: number = 0;
  let parent: HTMLElement | null = element.parentElement;

  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style: CSSStyleDeclaration = window.getComputedStyle(parent);
    top += parent.scrollTop;
    bottomSpace += toNumber(style.paddingBottom) + toNumber(style.marginBottom) + toNumber(style.borderBottomWidth);
    parent = parent.parentElement;
  }

  return Math.max(MIN_HEIGHT, Math.floor(window.innerHeight - top - bottomSpace));
}

/** Chiều cao để khung app phủ kín vùng còn lại của trang SharePoint. */
export function useAvailableHeight(ref: React.RefObject<HTMLElement>): number {
  const [height, setHeight] = React.useState<number>(MIN_HEIGHT);

  React.useLayoutEffect(() => {
    const element: HTMLElement | null = ref.current;
    if (!element) {
      return undefined;
    }

    const update = (): void => setHeight(measureAvailableHeight(element));
    update();
    window.addEventListener('resize', update);

    // Phần đầu trang SharePoint có thể hiện sau web part và đẩy web part xuống.
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      let parent: HTMLElement | null = element.parentElement;
      while (parent) {
        observer.observe(parent);
        parent = parent.parentElement;
      }
    }

    return () => {
      window.removeEventListener('resize', update);
      if (observer) {
        observer.disconnect();
      }
    };
  }, [ref]);

  return height;
}
