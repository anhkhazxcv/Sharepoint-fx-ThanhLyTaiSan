const mockShowToast = jest.fn();

jest.mock('./ToastProvider', () => ({ useToast: () => ({ showToast: mockShowToast }) }));
jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));
jest.mock('./services/checkoutService', () => ({ checkoutItems: jest.fn() }));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AssetLiquidationPage, type IAssetLiquidationPageProps } from './AssetLiquidationPage';
import { checkoutItems } from './services/checkoutService';
import { StockReservationError } from './services/orderTransactionService';
import type { IAssetItem, ICartItem } from './types';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

const asset: IAssetItem = {
  id: '1',
  assetCode: 'TS01',
  assetName: 'Laptop',
  condition: 'Cũ',
  site: 'HN',
  address: '',
  legalEntity: 'MAG',
  quantity: 5,
  unitOfMeasure: 'Cái',
  price: 100,
  priceBefore: 0,
  imageUrl: '',
  barcode: '',
  inServiceDate: '',
  statusText: 'Còn hàng',
  isVisibleToBuyer: true
};
const cartItem: ICartItem = {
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

describe('AssetLiquidationPage: mua ngay', () => {
  let container: HTMLDivElement;
  const onPurchaseSuccess = jest.fn();
  const onAssetsRefresh = jest.fn();

  function render(overrides: Partial<IAssetLiquidationPageProps> = {}): void {
    act(() => {
      ReactDOM.render(
        <AssetLiquidationPage
          userDisplayName="Nguyễn Văn A"
          userEmail="a@example.com"
          spHttpClient={({} as unknown) as SPHttpClient}
          siteUrl="https://contoso.sharepoint.com"
          purchasedCount={0}
          maxOrder={10}
          isStopSellingEnabled={false}
          assets={[asset]}
          isLoadingAssets={false}
          assetLoadError=""
          cartItems={[]}
          onRefreshCart={jest.fn().mockResolvedValue([])}
          onAssetsRefresh={onAssetsRefresh}
          onRetryLoadAssets={jest.fn()}
          onPurchaseSuccess={onPurchaseSuccess}
          {...overrides}
        />,
        container
      );
    });
  }

  function getButton(label: string): HTMLButtonElement {
    return Array.prototype.slice
      .call(container.querySelectorAll('button'))
      .filter((button: HTMLButtonElement) => button.textContent === label)[0];
  }

  async function click(label: string): Promise<void> {
    await act(async () => {
      getButton(label).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    onAssetsRefresh.mockResolvedValue([]);
    (checkoutItems as jest.Mock).mockResolvedValue({ orderId: '123', orderCode: '123' });
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('chỉ tạo đơn sau khi xác nhận, rồi mở đơn vừa tạo', async () => {
    render();
    await click('Mua ngay');
    expect(checkoutItems).not.toHaveBeenCalled();

    await click('Hủy');
    expect(checkoutItems).not.toHaveBeenCalled();

    await click('Mua ngay');
    await click('Xác nhận mua');

    expect(checkoutItems).toHaveBeenCalledTimes(1);
    expect((checkoutItems as jest.Mock).mock.calls[0][0]).toMatchObject({
      buyerEmail: 'a@example.com',
      items: [{ productCode: 'TS01', quantity: 1, unitPrice: 100, lineTotal: 100 }],
      cartProductCodes: []
    });
    expect(onPurchaseSuccess).toHaveBeenCalledWith({ orderId: '123', orderCode: '123' });
  });

  it('sản phẩm đã trong giỏ: mua theo số lượng trong giỏ và bỏ khỏi giỏ', async () => {
    render({ cartItems: [cartItem] });
    expect(getButton('Đã trong giỏ').disabled).toBe(true);

    await click('Mua ngay');
    await click('Xác nhận mua');

    expect((checkoutItems as jest.Mock).mock.calls[0][0]).toMatchObject({
      items: [{ productCode: 'TS01', quantity: 2, lineTotal: 200 }],
      cartProductCodes: ['TS01']
    });
  });

  it.each([
    ['hết hàng', { assets: [{ ...asset, quantity: 0 }] }],
    ['dừng bán', { isStopSellingEnabled: true }],
    ['bị chặn mua', { isUserBlacklisted: true }],
    ['hết hạn mức', { purchasedCount: 10 }]
  ])('khóa nút khi %s', (_label: string, overrides: Partial<IAssetLiquidationPageProps>) => {
    render(overrides);
    expect(getButton('Mua ngay').disabled).toBe(true);
  });

  it('chuyển trang thì cuộn về đầu trang', async () => {
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback: FrameRequestCallback): number => {
      callback(0);
      return 0;
    });
    const assets: IAssetItem[] = [];
    for (let index: number = 0; index < 60; index++) {
      assets.push({ ...asset, id: String(index), assetCode: 'TS' + index });
    }
    render({ assets });

    for (const label of ['Sau', 'Trước']) {
      container.scrollTop = 900;
      await click(label);
      expect(container.scrollTop).toBe(0);
    }
  });

  it('báo lỗi và tải lại tài sản khi vừa có người khác mua mất', async () => {
    (checkoutItems as jest.Mock).mockRejectedValue(new StockReservationError('INSUFFICIENT', ['Laptop']));
    render();

    await click('Mua ngay');
    await click('Xác nhận mua');

    expect(mockShowToast).toHaveBeenCalledWith('Sản phẩm không còn đủ số lượng: Laptop', 'error');
    expect(onAssetsRefresh).toHaveBeenCalled();
    expect(onPurchaseSuccess).not.toHaveBeenCalled();
  });
});
