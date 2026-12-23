import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { MobileBottomNav } from './MobileNavigation';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

describe('MobileBottomNav', () => {
  let container: HTMLDivElement;

  function render(hasAdminRole: boolean): void {
    act(() => {
      ReactDOM.render(
        <MemoryRouter initialEntries={['/dang-ky']}>
          <MobileBottomNav hasAdminRole={hasAdminRole} cartCount={2} ordersCount={0} adminOrdersCount={120} />
        </MemoryRouter>,
        container
      );
    });
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('nhân viên chỉ thấy ba mục, không có Quản trị', () => {
    render(false);
    expect(container.querySelectorAll('a')).toHaveLength(3);
    expect(container.querySelector('button')).toBeNull();
  });

  it('admin mở bảng quản trị, chọn mục thì bảng đóng lại', () => {
    render(true);
    act(() => (container.querySelector('button[aria-controls="mobile-admin-menu"]') as HTMLButtonElement).click());
    const menu: Element = container.querySelector('#mobile-admin-menu') as Element;
    expect(menu.querySelectorAll('a')).toHaveLength(6);
    expect(menu.textContent).toContain('99+');

    act(() => (menu.querySelector('a[href="/doi-soat"]') as HTMLAnchorElement).click());
    expect(container.querySelector('#mobile-admin-menu')).toBeNull();
  });
});
