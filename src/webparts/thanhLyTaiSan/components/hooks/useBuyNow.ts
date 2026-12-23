import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { checkoutItems } from '../services/checkoutService';
import { isPurchaseRuleError } from '../services/purchaseRuleService';
import { getStockReservationErrorMessage, isStockReservationError } from '../services/stockReservationService';
import { useToast } from '../ToastProvider';
import type { IAssetItem, ICartItem, IOrderDetail } from '../types';

export interface IBuyNowRequest {
  asset: IAssetItem;
  quantity: number;
  isInCart: boolean;
}

export interface IBuyNowOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  userEmail: string;
  cartItems: ICartItem[];
  quantityInputs: Record<string, string>;
  remainingLimit: number;
  onRefreshCart: () => Promise<ICartItem[]>;
  onAssetsRefresh: () => Promise<IAssetItem[]>;
  onPurchaseSuccess: (orderDetail: IOrderDetail) => void;
}

export interface IBuyNowResult {
  buyNowRequest: IBuyNowRequest | undefined;
  isBuyingNow: boolean;
  handleRequestBuyNow: (asset: IAssetItem) => void;
  handleConfirmBuyNow: () => void;
  handleCancelBuyNow: () => void;
}

/** Mua ngay một tài sản, không qua giỏ hàng. */
export function useBuyNow(options: IBuyNowOptions): IBuyNowResult {
  const { showToast } = useToast();
  const { cartItems, quantityInputs, remainingLimit } = options;
  const [buyNowRequest, setBuyNowRequest] = React.useState<IBuyNowRequest | undefined>(undefined);
  const [isBuyingNow, setIsBuyingNow] = React.useState<boolean>(false);

  const handleRequestBuyNow = React.useCallback(
    (asset: IAssetItem): void => {
      const currentCartItem: ICartItem | undefined = cartItems.filter((item: ICartItem) => item.productCode === asset.assetCode)[0];
      const quantityInput: string | undefined = quantityInputs[asset.id];
      const quantity: number =
        quantityInput === undefined ? (currentCartItem ? currentCartItem.quantity : 1) : Number(quantityInput);

      if (!quantity || quantity < 1 || quantity > asset.quantity || quantity > remainingLimit) {
        showToast('Vui lòng nhập số lượng hợp lệ.', 'error');
        return;
      }

      setBuyNowRequest({ asset, quantity, isInCart: !!currentCartItem });
    },
    [cartItems, quantityInputs, remainingLimit, showToast]
  );

  function refreshAfterBuyNow(): void {
    Promise.all([options.onAssetsRefresh(), options.onRefreshCart()]).catch((error: Error) => {
      // eslint-disable-next-line no-console
      console.error('Không thể làm mới dữ liệu sau khi mua ngay', error);
    });
  }

  function handleConfirmBuyNow(): void {
    if (!buyNowRequest || isBuyingNow) {
      return;
    }

    const { asset, quantity, isInCart } = buyNowRequest;
    setIsBuyingNow(true);

    checkoutItems({
      siteUrl: options.siteUrl,
      spHttpClient: options.spHttpClient,
      buyerName: options.buyerName,
      buyerEmail: options.userEmail,
      items: [
        {
          productCode: asset.assetCode,
          assetId: asset.id,
          assetName: asset.assetName,
          condition: asset.condition,
          site: asset.site,
          legalEntity: asset.legalEntity,
          quantity,
          unitPrice: asset.price,
          lineTotal: quantity * asset.price,
          imageUrl: asset.imageUrl,
          barcode: asset.barcode,
          maxQuantity: asset.quantity
        }
      ],
      cartProductCodes: isInCart ? [asset.assetCode] : []
    })
      .then((order: IOrderDetail): void => {
        setIsBuyingNow(false);
        setBuyNowRequest(undefined);
        showToast('Tạo đơn hàng thành công! Mã đơn: ' + order.orderCode, 'success');
        refreshAfterBuyNow();
        options.onPurchaseSuccess(order);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể mua ngay', error);
        setIsBuyingNow(false);
        setBuyNowRequest(undefined);

        if (isPurchaseRuleError(error)) {
          showToast(error.message, 'error');
          return;
        }

        refreshAfterBuyNow();
        showToast(
          isStockReservationError(error)
            ? error.code === 'CONFLICT'
              ? 'Sản phẩm vừa được người khác đăng ký. Vui lòng thử lại.'
              : getStockReservationErrorMessage(error)
            : 'Không thể tạo đơn mua. Vui lòng kiểm tra danh sách giao dịch trước khi thử lại.',
          'error'
        );
      });
  }

  function handleCancelBuyNow(): void {
    if (!isBuyingNow) {
      setBuyNowRequest(undefined);
    }
  }

  return { buyNowRequest, isBuyingNow, handleRequestBuyNow, handleConfirmBuyNow, handleCancelBuyNow };
}
