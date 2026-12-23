jest.mock('../ToastProvider', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../hooks/useMediaQuery', () => ({ useMediaQuery: jest.fn(() => false) }));
jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import { OrderDetailPage } from './OrderDetailPage';
import type { IOrderDetail } from '../types';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

const order: IOrderDetail = {
  orderId: '123456789012',
  orderCode: '123456789012',
  buyerName: 'Nguyễn Văn A',
  purchaseDate: '2026-12-01T00:00:00Z',
  totalAmount: 100000,
  currentStep: 'Thanh toán',
  paymentStatus: 'Chờ xác nhận',
  handoverStatus: 'Chưa bàn giao',
  items: [
    {
      id: '1',
      assetId: '1',
      assetCode: 'TS01',
      assetName: 'Laptop',
      condition: 'Cũ',
      site: 'HN',
      legalEntity: 'MAG',
      quantity: 1,
      unitPrice: 100000,
      amount: 100000,
      imageUrl: '',
      barcode: '',
      bankAccountName: 'MAG',
      bankAccountNumber: '999888',
      transferContent: 'muathanhly 123456789012'
    }
  ]
};

describe('OrderDetailPage', () => {
  let container: HTMLDivElement;

  function clickButton(label: string, last: boolean = false): void {
    const buttons: HTMLButtonElement[] = Array.prototype.slice
      .call(document.querySelectorAll('button'))
      .filter((button: HTMLButtonElement) => button.textContent === label);

    act(() => {
      buttons[last ? buttons.length - 1 : 0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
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

  it('chỉ xác nhận thanh toán sau khi đồng ý trong hộp thoại', () => {
    const onConfirmPayment = jest.fn();

    act(() => {
      ReactDOM.render(<OrderDetailPage orderDetail={order} isAdmin onConfirmPayment={onConfirmPayment} />, container);
    });

    clickButton('Xác nhận thanh toán');
    expect(onConfirmPayment).not.toHaveBeenCalled();

    clickButton('Hủy');
    expect(onConfirmPayment).not.toHaveBeenCalled();

    clickButton('Xác nhận thanh toán');
    clickButton('Xác nhận thanh toán', true);
    expect(onConfirmPayment).toHaveBeenCalledTimes(1);
    expect(onConfirmPayment).toHaveBeenCalledWith('123456789012');
  });

  it('admin sửa đơn: chỉ lưu được khi thay đổi hợp lệ', () => {
    const onEditOrder = jest.fn();
    const editable: IOrderDetail = {
      ...order,
      totalAmount: 350000,
      items: [
        { ...order.items[0], quantity: 3, amount: 300000 },
        { ...order.items[0], id: '2', assetCode: 'TS02', assetName: 'Chuột', unitPrice: 50000, amount: 50000 }
      ]
    };
    const isSaveDisabled = (): boolean =>
      Array.prototype.slice
        .call(document.querySelectorAll('button'))
        .filter((button: HTMLButtonElement) => button.textContent === 'Lưu thay đổi')[0].disabled;
    const typeQuantity = (value: string): void => {
      const input = document.querySelector('input[aria-label="Số lượng Laptop"]') as HTMLInputElement;
      act(() => {
        Simulate.change(input, { target: { value } as unknown as EventTarget });
      });
    };

    act(() => {
      ReactDOM.render(<OrderDetailPage orderDetail={editable} isAdmin onEditOrder={onEditOrder} />, container);
    });
    expect(document.body.textContent).not.toContain('Sửa đơn');

    act(() => {
      ReactDOM.render(<OrderDetailPage orderDetail={editable} isAdmin isAdminView onEditOrder={onEditOrder} />, container);
    });
    clickButton('Sửa đơn');
    expect(isSaveDisabled()).toBe(true);

    typeQuantity('4');
    expect(isSaveDisabled()).toBe(true);

    typeQuantity('0');
    clickButton('Bỏ', true);
    expect(isSaveDisabled()).toBe(true);

    typeQuantity('1');
    expect(isSaveDisabled()).toBe(false);

    clickButton('Lưu thay đổi');
    expect(onEditOrder).toHaveBeenCalledWith('123456789012', [
      { productCode: 'TS01', currentQuantity: 3, nextQuantity: 1 },
      { productCode: 'TS02', currentQuantity: 1, nextQuantity: 0 }
    ]);
  });

  it('hiện thông tin chuyển khoản khi chưa thanh toán và ẩn khi đã thanh toán', () => {
    act(() => {
      ReactDOM.render(<OrderDetailPage orderDetail={order} />, container);
    });
    expect(document.querySelector('img[alt="QR MAG"]')).not.toBeNull();
    expect(document.body.textContent).toContain('muathanhly 123456789012');
    expect(document.querySelector('[aria-label="Sao chép số tài khoản"]')).not.toBeNull();

    act(() => {
      ReactDOM.render(
        <OrderDetailPage orderDetail={{ ...order, currentStep: 'Bàn giao', paymentStatus: 'Đã thanh toán' }} />,
        container
      );
    });
    expect(document.querySelector('img[alt="QR MAG"]')).toBeNull();
    expect(document.body.textContent).not.toContain('999888');
  });
});
