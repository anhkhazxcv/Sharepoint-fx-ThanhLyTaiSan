import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import type { IOrderDetail } from '../types';
import { AdminTransactionPage } from './AdminTransactionPage';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

function order(orderId: string, paymentStatus: string, handoverStatus: string): IOrderDetail {
  return {
    orderId,
    orderCode: 'DH' + orderId,
    buyerName: 'Người mua ' + orderId,
    purchaseDate: '2026-01-01T00:00:00Z',
    totalAmount: 100000,
    currentStep: 'Thanh toán',
    paymentStatus,
    handoverStatus,
    items: []
  };
}

const orders: IOrderDetail[] = [
  order('1', 'Chờ xác nhận', 'Chưa bàn giao'),
  order('2', 'Đã thanh toán', 'Chờ bàn giao'),
  order('3', 'Đã thanh toán', 'Đã bàn giao')
];

describe('AdminTransactionPage', () => {
  let container: HTMLDivElement;
  const onDeleteOrders = jest.fn();

  function button(label: string): HTMLButtonElement {
    const matches: HTMLButtonElement[] = Array.prototype.slice
      .call(document.querySelectorAll('button'))
      .filter((item: HTMLButtonElement) => (item.textContent || '').trim() === label);
    if (!matches.length) {
      throw new Error('Không thấy nút ' + label);
    }
    return matches[0];
  }

  function checkbox(label: string): HTMLInputElement {
    return container.querySelector('input[aria-label="' + label + '"]') as HTMLInputElement;
  }

  beforeEach(() => {
    onDeleteOrders.mockReset();
    onDeleteOrders.mockResolvedValue(['1']);
    container = document.createElement('div');
    document.body.appendChild(container);
    act(() => {
      ReactDOM.render(
        <AdminTransactionPage
          orders={orders}
          onOpenOrder={jest.fn()}
          onConfirmBulkPayment={jest.fn()}
          onConfirmBulkHandover={jest.fn()}
          onDeleteOrders={onDeleteOrders}
        />,
        container
      );
    });
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('chọn tất cả rồi xóa: chỉ xóa đơn chưa thanh toán, sau khi xác nhận', async () => {
    expect(button('Xóa đơn').disabled).toBe(true);

    act(() => checkbox('Chọn tất cả đơn hợp lệ').click());
    expect(checkbox('Chọn đơn DH1').checked).toBe(true);
    expect(checkbox('Chọn đơn DH3').disabled).toBe(true);

    act(() => button('Xóa đơn').click());
    expect(onDeleteOrders).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('1 đơn đã thanh toán');

    await act(async () => button('Xóa 1 đơn').click());
    expect(onDeleteOrders).toHaveBeenCalledWith(['1']);
    expect(checkbox('Chọn đơn DH1').checked).toBe(false);
    expect(checkbox('Chọn đơn DH2').checked).toBe(true);
  });
});
