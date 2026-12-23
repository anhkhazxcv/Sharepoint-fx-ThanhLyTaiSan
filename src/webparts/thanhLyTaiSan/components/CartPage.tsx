import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { CartPanel } from './CartPanel';
import { ConfirmDialog, DataGate, DialogSection, NoticeBanner, PageHeader } from './common';
import type { IAssetItem, ICartItem } from './types';
import type { IOrderDetail } from './orderDetail/types';
import { clearCartItems, upsertCartItem } from './services/cartService';
import { LoadingOverlay } from './LoadingOverlay';
import { useToast } from './ToastProvider';
import { checkoutItems } from './services/checkoutService';
import { isPurchaseRuleError } from './services/purchaseRuleService';
import { DEFAULT_MAX_ORDER } from './constants/configDefaults';
import { getStockReservationErrorMessage, isStockReservationError } from './services/orderTransactionService';
import { formatCurrency } from './utils/format';
import styles from './CartPage.module.scss';

export interface ICartPageProps {
  userDisplayName?: string;
  userEmail: string;
  spHttpClient: SPHttpClient;
  siteUrl: string;
  purchasedCount: number;
  maxOrder?: number;
  assets: IAssetItem[];
  isLoading: boolean;
  loadError: string;
  onRetryLoad: () => void;
  onBrowseAssets: () => void;
  isUserBlacklisted?: boolean;
  cartItems: ICartItem[];
  onRefreshCart: () => Promise<ICartItem[]>;
  onAssetsRefresh: () => Promise<IAssetItem[]>;
  onPurchaseSuccess?: (orderDetail: IOrderDetail) => void;
}

export function CartPage(props: ICartPageProps): React.ReactElement {
  const displayName: string = props.userDisplayName || '';
  const { showToast } = useToast();
  const cartItems: ICartItem[] = props.cartItems;
  const [selectedCartProductCodes, setSelectedCartProductCodes] = React.useState<string[]>([]);
  const [isCheckingOut, setIsCheckingOut] = React.useState<boolean>(false);
  const [isCheckoutConfirmDialogOpen, setIsCheckoutConfirmDialogOpen] = React.useState<boolean>(false);
  const [updatingProductCodes, setUpdatingProductCodes] = React.useState<string[]>([]);
  const knownProductCodes = React.useRef<string[]>([]);
  const [removingProductCodes, setRemovingProductCodes] = React.useState<string[]>([]);
  const remainingLimit: number = Math.max((props.maxOrder ?? DEFAULT_MAX_ORDER) - props.purchasedCount, 0);
  const cartQuantity: number = React.useMemo(
    () => cartItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0),
    [cartItems]
  );

  React.useEffect(() => {
    const nextCodes: string[] = cartItems.map((item: ICartItem) => item.productCode);
    // Chọn sẵn sản phẩm mới xuất hiện trong giỏ (còn đủ hàng), giữ nguyên lựa chọn của người dùng với sản phẩm cũ.
    const newSelectableCodes: string[] = cartItems
      .filter(
        (item: ICartItem) =>
          knownProductCodes.current.indexOf(item.productCode) < 0 && item.quantity <= item.maxQuantity
      )
      .map((item: ICartItem) => item.productCode);
    knownProductCodes.current = nextCodes;

    setSelectedCartProductCodes((prevSelected: string[]) => {
      return prevSelected
        .filter((code: string) => nextCodes.indexOf(code) >= 0)
        .concat(newSelectableCodes.filter((code: string) => prevSelected.indexOf(code) < 0));
    });
  }, [cartItems]);

  const handleToggleCartSelection = React.useCallback((productCode: string, checked: boolean) => {
    setSelectedCartProductCodes((prevState: string[]) => {
      if (checked) {
        return prevState.indexOf(productCode) >= 0 ? prevState : prevState.concat(productCode);
      }

      return prevState.filter((code: string) => code !== productCode);
    });
  }, []);

  const handleToggleAllCartSelection = React.useCallback(
    (checked: boolean) => {
      setSelectedCartProductCodes(checked ? cartItems.map((item: ICartItem) => item.productCode) : []);
    },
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
        siteUrl: props.siteUrl,
        spHttpClient: props.spHttpClient,
        buyerName: displayName,
        buyerEmail: props.userEmail,
        productCode,
        quantity: allowedQuantity,
        unitPrice: cartItem.unitPrice
      })
        .then(() => props.onRefreshCart())
        .catch((error: Error) => {
          // eslint-disable-next-line no-console
          console.error('Không thể cập nhật giỏ hàng', error);
          showToast('Không thể cập nhật giỏ hàng trên SharePoint.', 'error');
        })
        .then(clearUpdating, clearUpdating);

      return allowedQuantity;
    },
    [cartItems, cartQuantity, displayName, props.onRefreshCart, props.siteUrl, props.spHttpClient, props.userEmail, remainingLimit, showToast]
  );

  const handleRemoveCartItem = React.useCallback(
    (productCode: string) => {
      setRemovingProductCodes((prev: string[]) => prev.concat(productCode));

      clearCartItems({
        siteUrl: props.siteUrl,
        spHttpClient: props.spHttpClient,
        buyerEmail: props.userEmail,
        productCodes: [productCode]
      })
        .then(() => props.onRefreshCart())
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
    [props.onRefreshCart, props.siteUrl, props.spHttpClient, props.userEmail, showToast]
  );

  const selectedCheckoutItems: ICartItem[] = React.useMemo(
    () => cartItems.filter((item: ICartItem) => selectedCartProductCodes.indexOf(item.productCode) >= 0),
    [cartItems, selectedCartProductCodes]
  );

  const selectedQuantity: number = selectedCheckoutItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0);
  const selectedAmount: number = selectedCheckoutItems.reduce((sum: number, item: ICartItem) => sum + item.lineTotal, 0);

  const handleCancelCheckoutConfirm = React.useCallback((): void => {
    if (isCheckingOut) {
      return;
    }

    setIsCheckoutConfirmDialogOpen(false);
  }, [isCheckingOut]);

  const handleRequestCheckout = React.useCallback((): void => {
    if (props.isUserBlacklisted) {
      showToast('Tài khoản của bạn không được phép đăng ký mua hàng.', 'error');
      return;
    }

    if (!selectedCheckoutItems.length) {
      showToast('Vui lòng chọn ít nhất một sản phẩm trong giỏ hàng.', 'error');
      return;
    }

    setIsCheckoutConfirmDialogOpen(true);
  }, [props.isUserBlacklisted, selectedCheckoutItems.length, showToast]);

  const executeCheckout = React.useCallback(() => {
    const selectedItems: ICartItem[] = selectedCheckoutItems;

    if (!selectedItems.length) {
      showToast('Vui lòng chọn ít nhất một sản phẩm trong giỏ hàng.', 'error');
      setIsCheckoutConfirmDialogOpen(false);
      return;
    }

    setIsCheckingOut(true);

    checkoutItems({
      siteUrl: props.siteUrl,
      spHttpClient: props.spHttpClient,
      buyerName: displayName,
      buyerEmail: props.userEmail,
      items: selectedItems,
      cartProductCodes: selectedItems.map((item: ICartItem) => item.productCode)
    })
      .then((createdOrder: IOrderDetail) => {
        return Promise.all([props.onAssetsRefresh(), props.onRefreshCart()])
          .catch((refreshError: Error) => {
            // Đơn đã tạo xong: lỗi làm mới dữ liệu không được báo thành lỗi tạo đơn.
            // eslint-disable-next-line no-console
            console.error('Không thể làm mới dữ liệu sau khi tạo đơn', refreshError);
          })
          .then(() => createdOrder);
      })
      .then((createdOrder: IOrderDetail) => {
        setSelectedCartProductCodes([]);
        showToast('Tạo đơn hàng thành công! Mã đơn: ' + createdOrder.orderCode, 'success');

        if (props.onPurchaseSuccess) {
          props.onPurchaseSuccess(createdOrder);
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
          props
            .onAssetsRefresh()
            .then(() => props.onRefreshCart())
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
  }, [displayName, props.onAssetsRefresh, props.onRefreshCart, props.onPurchaseSuccess, props.siteUrl, props.spHttpClient, props.userEmail, selectedCheckoutItems, showToast]);

  return (
    <div className={styles.page}>
      <LoadingOverlay
        visible={isCheckingOut}
        message="Đang tạo đơn hàng..."
      />
      <PageHeader
        title="Quản lý giỏ hàng"
        subtitle="Cập nhật số lượng, xóa sản phẩm và tạo đơn mua từ các mục đã chọn."
      />

      {props.isUserBlacklisted && (
        <NoticeBanner variant="warning">Tài khoản của bạn không được phép đăng ký mua hàng.</NoticeBanner>
      )}

      <DataGate
        isLoading={props.isLoading}
        errorMessage={props.loadError}
        hasData={cartItems.length > 0}
        loadingMessage="Đang tải giỏ hàng..."
        onRetry={props.onRetryLoad}
      >
        <CartPanel
          items={cartItems}
          selectedProductCodes={selectedCartProductCodes}
          maxSelectableQuantity={remainingLimit}
          isCheckingOut={isCheckingOut}
          isCheckoutDisabled={!!props.isUserBlacklisted}
          removingProductCodes={removingProductCodes}
          updatingProductCodes={updatingProductCodes}
          onToggleAll={handleToggleAllCartSelection}
          onBrowseAssets={props.onBrowseAssets}
          onToggleSelection={handleToggleCartSelection}
          onQuantityChange={handleCartQuantityChange}
          onRemove={handleRemoveCartItem}
          onCheckoutSelected={handleRequestCheckout}
        />
      </DataGate>
      <ConfirmDialog
        isOpen={isCheckoutConfirmDialogOpen}
        title="Xác nhận tạo đơn hàng"
        titleId="cart-checkout-dialog-title"
        isBlocking={isCheckingOut}
        onDismiss={handleCancelCheckoutConfirm}
        secondaryAction={{
          label: 'Hủy',
          onClick: handleCancelCheckoutConfirm,
          disabled: isCheckingOut
        }}
        primaryAction={{
          label: 'Xác nhận tạo đơn',
          loadingLabel: 'Đang tạo đơn...',
          onClick: executeCheckout,
          disabled: isCheckingOut
        }}
      >
        <DialogSection warning>Hàng đã xác nhận không thể hủy và đổi trả.</DialogSection>
        <DialogSection>
          <ul className={styles.confirmList}>
            {selectedCheckoutItems.map((item: ICartItem) => (
              <li key={item.productCode}>
                <span>
                  {item.assetName} × {item.quantity}
                </span>
                <strong>{formatCurrency(item.lineTotal)}</strong>
              </li>
            ))}
          </ul>
          <div className={styles.confirmTotal}>
            <span>Tổng cộng {selectedQuantity} sản phẩm</span>
            <strong>{formatCurrency(selectedAmount)}</strong>
          </div>
        </DialogSection>
      </ConfirmDialog>
    </div>
  );
}
