jest.mock('./ToastProvider', () => ({ useToast: () => ({ showToast: jest.fn() }) }));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import { CartPanel, type ICartPanelProps } from './CartPanel';
import type { ICartItem } from './types';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

const item: ICartItem = {
  productCode: 'TS01',
  assetId: '1',
  assetName: 'Laptop',
  condition: 'Cũ',
  site: 'HN',
  legalEntity: 'MAG',
  quantity: 2,
  unitPrice: 100,
  lineTotal: 200,
  imageUrl: '',
  barcode: '',
  maxQuantity: 5
};

describe('CartPanel', () => {
  let container: HTMLDivElement;
  const onQuantityChange = jest.fn((_code: string, quantity: number): number => Math.min(quantity, 5));

  function render(overrides: Partial<ICartPanelProps> = {}): void {
    act(() => {
      ReactDOM.render(
        <CartPanel
          items={[item]}
          selectedProductCodes={['TS01']}
          maxSelectableQuantity={10}
          isCheckingOut={false}
          onToggleAll={jest.fn()}
          onBrowseAssets={jest.fn()}
          onToggleSelection={jest.fn()}
          onQuantityChange={onQuantityChange}
          onRemove={jest.fn()}
          onCheckoutSelected={jest.fn()}
          {...overrides}
        />,
        container
      );
    });
  }

  function getInput(): HTMLInputElement {
    return container.querySelector('input[type="number"]') as HTMLInputElement;
  }

  function getCheckoutButton(): HTMLButtonElement {
    return container.querySelector('aside button') as HTMLButtonElement;
  }

  function type(value: string): void {
    act(() => {
      const input: HTMLInputElement = getInput();
      input.value = value;
      Simulate.change(input);
    });
  }

  beforeEach(() => {
    onQuantityChange.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('chỉ ghi số lượng khi rời ô, không ghi theo từng phím gõ', () => {
    render();
    type('1');
    type('12');
    expect(onQuantityChange).not.toHaveBeenCalled();

    act(() => Simulate.blur(getInput()));
    expect(onQuantityChange).toHaveBeenCalledTimes(1);
    expect(onQuantityChange).toHaveBeenCalledWith('TS01', 12);
    expect(getInput().value).toBe('5');
  });

  it('khôi phục số lượng cũ khi giá trị nhập không hợp lệ', () => {
    render();
    type('');
    act(() => Simulate.blur(getInput()));
    expect(onQuantityChange).not.toHaveBeenCalled();
    expect(getInput().value).toBe('2');
  });

  it('khóa tạo đơn khi vượt hạn mức hoặc đang lưu giỏ', () => {
    render();
    expect(getCheckoutButton().disabled).toBe(false);

    render({ maxSelectableQuantity: 1 });
    expect(getCheckoutButton().disabled).toBe(true);
    expect(container.textContent).toContain('Vượt hạn mức');

    render({ updatingProductCodes: ['TS01'] });
    expect(getCheckoutButton().disabled).toBe(true);
  });
});
