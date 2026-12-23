import { measureAvailableHeight } from './useAvailableHeight';

describe('measureAvailableHeight', () => {
  let scroller: HTMLDivElement;
  let element: HTMLDivElement;

  beforeEach(() => {
    scroller = document.createElement('div');
    element = document.createElement('div');
    scroller.appendChild(element);
    document.body.appendChild(scroller);
    Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
  });

  afterEach(() => scroller.remove());

  function placeAt(top: number): void {
    element.getBoundingClientRect = () => ({ top } as DOMRect);
  }

  it('lấy phần còn lại dưới web part, trừ khoảng đệm của khung ngoài', () => {
    scroller.style.paddingBottom = '24px';
    placeAt(150);
    expect(measureAvailableHeight(element)).toBe(826);
  });

  it('không đổi khi trang đang cuộn', () => {
    placeAt(-250);
    scroller.scrollTop = 400;
    expect(measureAvailableHeight(element)).toBe(850);
  });

  it('không thấp hơn mức tối thiểu khi web part nằm cuối trang', () => {
    placeAt(950);
    expect(measureAvailableHeight(element)).toBe(480);
  });
});
