import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { clearCartItems, upsertCartItem } from '../services/cartService';
import { useToast } from '../ToastProvider';
import type { ICartItem } from '../types';

export interface ICartEditingOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  userEmail: string;
  cartItems: ICartItem[];
  remainingLimit: number;
  onRefreshCart: () => Promise<ICartItem[]>;
}

export interface ICartEditingResult {
  updatingProductCodes: string[];
  removingProductCodes: string[];
  handleCartQuantityChange: (productCode: string, quantity: number) => number;
  handleRemoveCartItem: (productCode: string) => void;
}

/** Đổi số lượng và xóa sản phẩm trong giỏ. */
export function useCartEditing(options: ICartEditingOptions): ICartEditingResult {
  const { showToast } = useToast();
  const { cartItems, remainingLimit } = options;
  const [updatingProductCodes, setUpdatingProductCodes] = React.useState<string[]>([]);
  const [removingProductCodes, setRemovingProductCodes] = React.useState<string[]>([]);
  const cartQuantity: number = React.useMemo(
    () => cartItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0),
    [cartItems]
  );

  // Trả về số lượng được chấp nhận để ô nhập hiển thị lại đúng giá trị.
  const handleCartQuantityChange = React.useCallback(
    (productCode: string, quantity: number): number => {
      const cartItem: ICartItem | undefined = cartItems.filter((item: ICartItem) => item.productCode === productCode)[0];

      if (!cartItem) {
        return quantity;
      }

      const sanitizedQuantity: number = Math.max(1, Math.min(quantity || 1, cartItem.maxQuantity));
      const otherQuantity: number = cartQuantity - cartItem.quantity;
      const maxAvailableForItem: number = Math.max(remainingLimit - otherQuantity, 0);

      if (maxAvailableForItem < 1) {
        showToast('Bạn đã đạt giới hạn mua tối đa.', 'error');
        return cartItem.quantity;
      }

      if (sanitizedQuantity > maxAvailableForItem) {
        showToast('Bạn đã đăng ký vượt quá giới hạn mua. Vui lòng giảm số lượng.', 'error');
      }

      const allowedQuantity: number = Math.min(sanitizedQuantity, maxAvailableForItem);

      if (quantity > cartItem.maxQuantity && sanitizedQuantity <= maxAvailableForItem) {
        showToast('Sản phẩm chỉ còn ' + String(cartItem.maxQuantity) + ' trong kho.', 'warning');
      }

      if (allowedQuantity === cartItem.quantity) {
        return cartItem.quantity;
      }

      const clearUpdating = (): void => {
        setUpdatingProductCodes((prev: string[]) => prev.filter((code: string) => code !== productCode));
      };

      setUpdatingProductCodes((prev: string[]) => prev.concat(productCode));

      upsertCartItem({
        siteUrl: options.siteUrl,
        spHttpClient: options.spHttpClient,
        buyerName: options.buyerName,
        buyerEmail: options.userEmail,
        productCode,
        quantity: allowedQuantity,
        unitPrice: cartItem.unitPrice
      })
        .then(() => options.onRefreshCart())
        .catch((error: Error) => {
          // eslint-disable-next-line no-console
          console.error('Không thể cập nhật giỏ hàng', error);
          showToast('Không thể cập nhật giỏ hàng trên SharePoint.', 'error');
        })
        .then(clearUpdating, clearUpdating);

      return allowedQuantity;
    },
    [cartItems, cartQuantity, options.buyerName, options.onRefreshCart, options.siteUrl, options.spHttpClient, options.userEmail, remainingLimit, showToast]
  );

  const handleRemoveCartItem = React.useCallback(
    (productCode: string) => {
      setRemovingProductCodes((prev: string[]) => prev.concat(productCode));

      clearCartItems({
        siteUrl: options.siteUrl,
        spHttpClient: options.spHttpClient,
        buyerEmail: options.userEmail,
        productCodes: [productCode]
      })
        .then(() => options.onRefreshCart())
        .catch((error: Error) => {
          // eslint-disable-next-line no-console
          console.error('Không thể xóa khỏi giỏ hàng', error);
          showToast('Không thể xóa sản phẩm khỏi giỏ hàng.', 'error');
        })
        .then(
          () => {
            setRemovingProductCodes((prev: string[]) => prev.filter((c: string) => c !== productCode));
          },
          () => {
            setRemovingProductCodes((prev: string[]) => prev.filter((c: string) => c !== productCode));
          }
        );
    },
    [options.onRefreshCart, options.siteUrl, options.spHttpClient, options.userEmail, showToast]
  );

  return { updatingProductCodes, removingProductCodes, handleCartQuantityChange, handleRemoveCartItem };
}
