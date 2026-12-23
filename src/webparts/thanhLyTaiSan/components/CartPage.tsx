import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { CartPanel } from './CartPanel';
import { ConfirmDialog, DataGate, DialogSection, NoticeBanner, PageHeader } from './common';
import type { IAssetItem, ICartItem, IOrderDetail } from './types';
import { LoadingOverlay } from './LoadingOverlay';
import { useCartCheckout } from './hooks/useCartCheckout';
import { useCartEditing } from './hooks/useCartEditing';
import { DEFAULT_MAX_ORDER } from './constants/configDefaults';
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
  const buyerName: string = props.userDisplayName || '';
  const cartItems: ICartItem[] = props.cartItems;
  const [selectedCartProductCodes, setSelectedCartProductCodes] = React.useState<string[]>([]);
  const knownProductCodes = React.useRef<string[]>([]);
  const remainingLimit: number = Math.max((props.maxOrder ?? DEFAULT_MAX_ORDER) - props.purchasedCount, 0);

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

  const selectedCheckoutItems: ICartItem[] = React.useMemo(
    () => cartItems.filter((item: ICartItem) => selectedCartProductCodes.indexOf(item.productCode) >= 0),
    [cartItems, selectedCartProductCodes]
  );

  const selectedQuantity: number = selectedCheckoutItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0);
  const selectedAmount: number = selectedCheckoutItems.reduce((sum: number, item: ICartItem) => sum + item.lineTotal, 0);

  const { updatingProductCodes, removingProductCodes, handleCartQuantityChange, handleRemoveCartItem } = useCartEditing({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    buyerName,
    userEmail: props.userEmail,
    cartItems,
    remainingLimit,
    onRefreshCart: props.onRefreshCart
  });
  const clearSelection = React.useCallback((): void => setSelectedCartProductCodes([]), []);
  const {
    isCheckingOut,
    isCheckoutConfirmDialogOpen,
    handleRequestCheckout,
    handleCancelCheckoutConfirm,
    executeCheckout
  } = useCartCheckout({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    buyerName,
    userEmail: props.userEmail,
    selectedCheckoutItems,
    isUserBlacklisted: props.isUserBlacklisted,
    onClearSelection: clearSelection,
    onRefreshCart: props.onRefreshCart,
    onAssetsRefresh: props.onAssetsRefresh,
    onPurchaseSuccess: props.onPurchaseSuccess
  });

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
