import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { checkoutItems } from '../services/checkoutService';
import { isPurchaseRuleError } from '../services/purchaseRuleService';
import { getStockReservationErrorMessage, isStockReservationError } from '../services/stockReservationService';
import { useToast } from '../ToastProvider';
import type { IAssetItem, ICartItem, IOrderDetail } from '../types';

export interface ICartCheckoutOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  userEmail: string;
  selectedCheckoutItems: ICartItem[];
  isUserBlacklisted?: boolean;
  onClearSelection: () => void;
  onRefreshCart: () => Promise<ICartItem[]>;
  onAssetsRefresh: () => Promise<IAssetItem[]>;
  onPurchaseSuccess?: (orderDetail: IOrderDetail) => void;
}

export interface ICartCheckoutResult {
  isCheckingOut: boolean;
  isCheckoutConfirmDialogOpen: boolean;
  handleRequestCheckout: () => void;
  handleCancelCheckoutConfirm: () => void;
  executeCheckout: () => void;
}

/** Tạo đơn từ các sản phẩm đã chọn trong giỏ. */
export function useCartCheckout(options: ICartCheckoutOptions): ICartCheckoutResult {
  const { showToast } = useToast();
  const { selectedCheckoutItems } = options;
  const [isCheckingOut, setIsCheckingOut] = React.useState<boolean>(false);
  const [isCheckoutConfirmDialogOpen, setIsCheckoutConfirmDialogOpen] = React.useState<boolean>(false);

  const handleCancelCheckoutConfirm = React.useCallback((): void => {
    if (isCheckingOut) {
      return;
    }

    setIsCheckoutConfirmDialogOpen(false);
  }, [isCheckingOut]);

  const handleRequestCheckout = React.useCallback((): void => {
    if (options.isUserBlacklisted) {
      showToast('Tài khoản của bạn không được phép đăng ký mua hàng.', 'error');
      return;
    }

    if (!selectedCheckoutItems.length) {
      showToast('Vui lòng chọn ít nhất một sản phẩm trong giỏ hàng.', 'error');
      return;
    }

    setIsCheckoutConfirmDialogOpen(true);
  }, [options.isUserBlacklisted, selectedCheckoutItems.length, showToast]);

  const executeCheckout = React.useCallback(() => {
    const selectedItems: ICartItem[] = selectedCheckoutItems;

    if (!selectedItems.length) {
      showToast('Vui lòng chọn ít nhất một sản phẩm trong giỏ hàng.', 'error');
      setIsCheckoutConfirmDialogOpen(false);
      return;
    }

    setIsCheckingOut(true);

    checkoutItems({
      siteUrl: options.siteUrl,
      spHttpClient: options.spHttpClient,
      buyerName: options.buyerName,
      buyerEmail: options.userEmail,
      items: selectedItems,
      cartProductCodes: selectedItems.map((item: ICartItem) => item.productCode)
    })
      .then((createdOrder: IOrderDetail) => {
        return Promise.all([options.onAssetsRefresh(), options.onRefreshCart()])
          .catch((refreshError: Error) => {
            // Đơn đã tạo xong: lỗi làm mới dữ liệu không được báo thành lỗi tạo đơn.
            // eslint-disable-next-line no-console
            console.error('Không thể làm mới dữ liệu sau khi tạo đơn', refreshError);
          })
          .then(() => createdOrder);
      })
      .then((createdOrder: IOrderDetail) => {
        options.onClearSelection();
        showToast('Tạo đơn hàng thành công! Mã đơn: ' + createdOrder.orderCode, 'success');

        if (options.onPurchaseSuccess) {
          options.onPurchaseSuccess(createdOrder);
        }
      })
      .catch((error: Error) => {
        // eslint-disable-next-line no-console
        console.error('Không thể tạo đơn mua trên SharePoint', error);

        if (isPurchaseRuleError(error)) {
          showToast(error.message, 'error');
          return;
        }

        if (isStockReservationError(error)) {
          options
            .onAssetsRefresh()
            .then(() => options.onRefreshCart())
            .catch((refreshError: Error) => {
              // eslint-disable-next-line no-console
              console.error('Không thể làm mới danh sách tài sản sau khi giữ tồn thất bại', refreshError);
            });

          showToast(getStockReservationErrorMessage(error), 'error');
          return;
        }

        showToast('Không thể tạo đơn mua. Tồn kho đã được hoàn tác nếu đã bị trừ.', 'error');
      })
      .then(
        () => {
          setIsCheckingOut(false);
          setIsCheckoutConfirmDialogOpen(false);
        },
        () => {
          setIsCheckingOut(false);
          setIsCheckoutConfirmDialogOpen(false);
        }
      );
  }, [options.buyerName, options.onClearSelection, options.onAssetsRefresh, options.onRefreshCart, options.onPurchaseSuccess, options.siteUrl, options.spHttpClient, options.userEmail, selectedCheckoutItems, showToast]);

  return {
    isCheckingOut,
    isCheckoutConfirmDialogOpen,
    handleRequestCheckout,
    handleCancelCheckoutConfirm,
    executeCheckout
  };
}
