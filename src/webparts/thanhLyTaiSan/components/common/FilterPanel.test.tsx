import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import { FilterPanel, type IFilterPanelProps } from './FilterPanel';

describe('FilterPanel', () => {
  let container: HTMLDivElement;

  function render(overrides: Partial<IFilterPanelProps> = {}): void {
    act(() => {
      ReactDOM.render(
        <FilterPanel searchValue="" searchPlaceholder="Tìm" activeCount={0} onSearchChange={jest.fn()} onClear={jest.fn()} {...overrides}>
          <span>Ô lọc</span>
        </FilterPanel>,
        container
      );
    });
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.prototype.slice
      .call(container.querySelectorAll('button'))
      .filter((item: HTMLButtonElement) => item.textContent === label)[0];
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('chỉ hiện "Xóa bộ lọc" khi đang lọc hoặc đang tìm', () => {
    const onClear = jest.fn();
    render();
    expect(button('Xóa bộ lọc')).toBeUndefined();

    render({ searchValue: 'abc' });
    expect(button('Xóa bộ lọc')).toBeDefined();

    render({ activeCount: 2, onClear });
    expect(button('Bộ lọc (2)')).toBeDefined();
    act(() => (button('Xóa bộ lọc') as HTMLButtonElement).click());
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('mở và thu gọn các ô lọc', () => {
    render();
    const toggle: HTMLButtonElement = button('Bộ lọc') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('chỉ có nút Tìm khi tìm kiếm phải gọi máy chủ', () => {
    const onSearchSubmit = jest.fn();
    render();
    expect(button('Tìm')).toBeUndefined();

    render({ onSearchSubmit });
    act(() => (button('Tìm') as HTMLButtonElement).click());
    expect(onSearchSubmit).toHaveBeenCalledTimes(1);
  });
});
