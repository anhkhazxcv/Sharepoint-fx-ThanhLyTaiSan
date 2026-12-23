import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { upsertCartItem } from '../services/cartService';
import { useToast } from '../ToastProvider';
import type { IAssetItem, ICartItem } from '../types';

export interface IAddToCartOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  userEmail: string;
  assets: IAssetItem[];
  cartItems: ICartItem[];
  cartQuantity: number;
  remainingLimit: number;
  isStopSellingEnabled: boolean;
  isUserBlacklisted?: boolean;
  onRefreshCart: () => Promise<ICartItem[]>;
}

export interface IAddToCartResult {
  quantityInputs: Record<string, string>;
  quantityErrors: Record<string, string>;
  submittingAssetIds: Record<string, boolean>;
  handleQuantityChange: (assetId: string, rawValue: string) => void;
  handleAddToCart: (asset: IAssetItem) => void;
}

/** Ô số lượng trên thẻ tài sản và nút Thêm vào giỏ. */
export function useAddToCart(options: IAddToCartOptions): IAddToCartResult {
  const { showToast } = useToast();
  const { assets, cartItems, cartQuantity, remainingLimit } = options;
  const [quantityInputs, setQuantityInputs] = React.useState<Record<string, string>>({});
  const [quantityErrors, setQuantityErrors] = React.useState<Record<string, string>>({});
  const [submittingAssetIds, setSubmittingAssetIds] = React.useState<Record<string, boolean>>({});

  const updateQuantityState = React.useCallback(
    (asset: IAssetItem, rawValue: string) => {
      let nextValue: string = rawValue.replace(/[^\d]/g, '');
      let errorMessage: string = '';
      const currentCartItem: ICartItem | undefined = cartItems.filter((item: ICartItem) => item.productCode === asset.assetCode)[0];
      const quantityOutsideCurrentItem: number = cartQuantity - (currentCartItem ? currentCartItem.quantity : 0);
      const maxAllowedForAsset: number = Math.max(remainingLimit - quantityOutsideCurrentItem, 0);

      if (nextValue === '') {
        setQuantityInputs((prevState) => ({
          ...prevState,
          [asset.id]: ''
        }));
        setQuantityErrors((prevState) => ({
          ...prevState,
          [asset.id]: ''
        }));
        return;
      }

      const parsedValue: number = Number(nextValue);

      if (parsedValue === 0) {
        errorMessage = 'Số lượng mua phải lớn hơn 0.';
      }

      if (parsedValue > asset.quantity) {
        nextValue = String(asset.quantity);
      }

      if (Number(nextValue) > maxAllowedForAsset) {
        nextValue = String(maxAllowedForAsset);

        if (maxAllowedForAsset > 0) {
          showToast('Bạn chỉ còn được mua tối đa ' + String(maxAllowedForAsset) + ' sản phẩm này.', 'warning');
        }
      }

      if (parsedValue > 0 && Number(nextValue) <= 0) {
        errorMessage = 'Bạn đã đạt giới hạn mua tối đa.';
      }

      setQuantityInputs((prevState) => ({
        ...prevState,
        [asset.id]: nextValue
      }));
      setQuantityErrors((prevState) => ({
        ...prevState,
        [asset.id]: errorMessage
      }));
    },
    [cartItems, cartQuantity, remainingLimit, showToast]
  );

  const handleQuantityChange = React.useCallback(
    (assetId: string, rawValue: string) => {
      const targetAsset: IAssetItem | undefined = assets.filter((asset: IAssetItem) => asset.id === assetId)[0];

      if (!targetAsset) {
        return;
      }

      updateQuantityState(targetAsset, rawValue);
    },
    [assets, updateQuantityState]
  );

  const setAssetSubmittingState = React.useCallback((assetId: string, isSubmitting: boolean) => {
    setSubmittingAssetIds((prevState) => ({
      ...prevState,
      [assetId]: isSubmitting
    }));
  }, []);

  const handleAddToCart = React.useCallback(
    (asset: IAssetItem) => {
      if (options.isUserBlacklisted) {
        showToast('Tài khoản của bạn không được phép đăng ký mua hàng.', 'error');
        return;
      }

      if (options.isStopSellingEnabled) {
        showToast('Hệ thống đã tạm dừng đăng ký mua.', 'info');
        return;
      }

      const currentCartItem: ICartItem | undefined = cartItems.filter((item: ICartItem) => item.productCode === asset.assetCode)[0];
      const quantityInput: string | undefined = quantityInputs[asset.id];
      // Khớp giá trị mặc định hiển thị trên thẻ: chưa nhập thì lấy số lượng trong giỏ, hoặc 1.
      const quantity: number =
        quantityInput === undefined ? (currentCartItem ? currentCartItem.quantity : 1) : Number(quantityInput);
      const hasError: boolean = !!quantityErrors[asset.id];
      const quantityOutsideCurrentItem: number = cartQuantity - (currentCartItem ? currentCartItem.quantity : 0);
      const nextCartQuantity: number = quantityOutsideCurrentItem + quantity;

      if (!quantity || quantity <= 0 || quantity > asset.quantity || hasError) {
        setQuantityErrors((prevState) => ({
          ...prevState,
          [asset.id]: 'Vui lòng nhập số lượng hợp lệ.'
        }));
        return;
      }

      if (nextCartQuantity > remainingLimit) {
        setQuantityErrors((prevState) => ({
          ...prevState,
          [asset.id]: 'Tổng số lượng đăng ký đã vượt quá giới hạn còn lại.'
        }));
        showToast('Bạn đã đăng ký vượt quá giới hạn mua. Vui lòng giảm số lượng.', 'error');
        return;
      }

      setAssetSubmittingState(asset.id, true);

      upsertCartItem({
        siteUrl: options.siteUrl,
        spHttpClient: options.spHttpClient,
        buyerName: options.buyerName,
        buyerEmail: options.userEmail,
        productCode: asset.assetCode,
        quantity,
        unitPrice: asset.price
      })
        .then(() => options.onRefreshCart())
        .then(() => {
          showToast(
            (currentCartItem ? 'Đã cập nhật giỏ hàng: ' : 'Đã thêm vào giỏ hàng: ') + asset.assetName,
            'success'
          );
          setQuantityInputs((prevState) => {
            const nextState: Record<string, string> = { ...prevState };
            delete nextState[asset.id];
            return nextState;
          });
          setQuantityErrors((prevState) => ({
            ...prevState,
            [asset.id]: ''
          }));
        })
        .catch((error: Error) => {
          // eslint-disable-next-line no-console
          console.error('Không thể thêm vào giỏ hàng', error);
          showToast('Không thể thêm sản phẩm vào giỏ hàng.', 'error');
        })
        .then(
          () => {
            setAssetSubmittingState(asset.id, false);
          },
          () => {
            setAssetSubmittingState(asset.id, false);
          }
        );
    },
    [
      cartItems,
      cartQuantity,
      options.buyerName,
      options.onRefreshCart,
      options.siteUrl,
      options.spHttpClient,
      options.userEmail,
      options.isStopSellingEnabled,
      options.isUserBlacklisted,
      quantityErrors,
      quantityInputs,
      remainingLimit,
      setAssetSubmittingState,
      showToast
    ]
  );

  return { quantityInputs, quantityErrors, submittingAssetIds, handleQuantityChange, handleAddToCart };
}
