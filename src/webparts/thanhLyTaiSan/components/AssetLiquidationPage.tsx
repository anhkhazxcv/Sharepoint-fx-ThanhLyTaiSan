import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AssetGrid } from './AssetGrid';
import { FilterBar } from './FilterBar';
import { ConfirmDialog, DialogSection, EmptyState, NoticeBanner, PaginationBar, StatCard } from './common';
import { LoadingOverlay } from './LoadingOverlay';
import type { IAssetItem, ICartItem, IOrderDetail } from './types';
import { DEFAULT_MAX_ORDER } from './constants/configDefaults';
import { getSortLabel, getUniqueValues, type TAssetSortOption } from './domain/assetCatalog';
import { useAddToCart } from './hooks/useAddToCart';
import { useAssetCatalogFilters } from './hooks/useAssetCatalogFilters';
import { useBuyNow } from './hooks/useBuyNow';
import { usePagination } from './hooks/usePagination';
import { formatCurrency } from './utils/format';
import { scrollToPageTop } from './utils/scrollToPageTop';
import styles from './AssetLiquidationPage.module.scss';

export interface IAssetLiquidationPageProps {
  userDisplayName?: string;
  userEmail: string;
  spHttpClient: SPHttpClient;
  siteUrl: string;
  purchasedCount: number;
  maxOrder?: number;
  isStopSellingEnabled: boolean;
  isUserBlacklisted?: boolean;
  assets: IAssetItem[];
  isLoadingAssets: boolean;
  assetLoadError: string;
  cartItems: ICartItem[];
  onRefreshCart: () => Promise<ICartItem[]>;
  onAssetsRefresh: () => Promise<IAssetItem[]>;
  onRetryLoadAssets: () => void;
  onPurchaseSuccess: (orderDetail: IOrderDetail) => void;
}

const PAGE_SIZE_OPTIONS: number[] = [12, 24, 48];

export function AssetLiquidationPage(props: IAssetLiquidationPageProps): React.ReactElement {
  const { assets, cartItems, isLoadingAssets, assetLoadError } = props;
  const buyerName: string = props.userDisplayName || 'Người dùng nội bộ';
  const pageRef = React.useRef<HTMLDivElement>(null);
  const {
    filters,
    searchInput,
    setSearchInput,
    searchValue,
    sortValue,
    setSortValue,
    visibleAssets,
    activeFilterChips,
    handleFilterChange,
    handleRemoveFilterChip,
    handleClearAllFilters
  } = useAssetCatalogFilters(assets);
  const { pageItems, paginationProps } = usePagination<IAssetItem>(
    visibleAssets,
    PAGE_SIZE_OPTIONS,
    [filters, searchValue, sortValue],
    (): void => {
      // Chờ trang mới hiển thị xong rồi mới cuộn.
      window.requestAnimationFrame((): void => scrollToPageTop(pageRef.current ?? undefined));
    }
  );

  // Bộ lọc và số liệu chỉ tính trên tài sản mở cho người mua.
  const buyerAssets: IAssetItem[] = React.useMemo(
    () => assets.filter((asset: IAssetItem) => asset.isVisibleToBuyer),
    [assets]
  );
  const conditions: string[] = React.useMemo(() => getUniqueValues(buyerAssets, 'condition'), [buyerAssets]);
  const sites: string[] = React.useMemo(() => getUniqueValues(buyerAssets, 'site'), [buyerAssets]);
  const addresses: string[] = React.useMemo(() => getUniqueValues(buyerAssets, 'address'), [buyerAssets]);

  const purchaseLimit: number = props.maxOrder ?? DEFAULT_MAX_ORDER;
  const remainingLimit: number = Math.max(purchaseLimit - props.purchasedCount, 0);
  const cartQuantity: number = React.useMemo(
    () => cartItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0),
    [cartItems]
  );
  const cartQuantities: Record<string, number> = React.useMemo(() => {
    const quantities: Record<string, number> = {};
    cartItems.forEach((item: ICartItem): void => {
      quantities[item.productCode] = item.quantity;
    });
    return quantities;
  }, [cartItems]);
  const availableAssetCount: number = React.useMemo(
    () => assets.filter((asset: IAssetItem) => asset.isVisibleToBuyer && asset.quantity > 0).length,
    [assets]
  );

  const { quantityInputs, quantityErrors, submittingAssetIds, handleQuantityChange, handleAddToCart } = useAddToCart({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    buyerName,
    userEmail: props.userEmail,
    assets,
    cartItems,
    cartQuantity,
    remainingLimit,
    isStopSellingEnabled: props.isStopSellingEnabled,
    isUserBlacklisted: props.isUserBlacklisted,
    onRefreshCart: props.onRefreshCart
  });
  const { buyNowRequest, isBuyingNow, handleRequestBuyNow, handleConfirmBuyNow, handleCancelBuyNow } = useBuyNow({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    buyerName,
    userEmail: props.userEmail,
    cartItems,
    quantityInputs,
    remainingLimit,
    onRefreshCart: props.onRefreshCart,
    onAssetsRefresh: props.onAssetsRefresh,
    onPurchaseSuccess: props.onPurchaseSuccess
  });

  return (
    <div className={styles.page} ref={pageRef}>
      <LoadingOverlay visible={isBuyingNow} message="Đang tạo đơn hàng..." />
      <ConfirmDialog
        isOpen={!!buyNowRequest}
        title="Xác nhận mua ngay"
        titleId="buy-now-dialog-title"
        isBlocking={isBuyingNow}
        onDismiss={handleCancelBuyNow}
        secondaryAction={{ label: 'Hủy', onClick: handleCancelBuyNow, disabled: isBuyingNow }}
        primaryAction={{
          label: 'Xác nhận mua',
          loadingLabel: 'Đang tạo đơn...',
          onClick: handleConfirmBuyNow,
          disabled: isBuyingNow
        }}
      >
        {buyNowRequest && (
          <>
            <DialogSection warning>Hàng đã xác nhận không thể hủy và đổi trả.</DialogSection>
            <DialogSection>
              {buyNowRequest.asset.assetName} × {buyNowRequest.quantity}. Tổng tiền:{' '}
              <strong>{formatCurrency(buyNowRequest.quantity * buyNowRequest.asset.price)}</strong>
            </DialogSection>
            {buyNowRequest.isInCart && (
              <DialogSection>Sản phẩm này sẽ được bỏ khỏi giỏ hàng sau khi tạo đơn.</DialogSection>
            )}
          </>
        )}
      </ConfirmDialog>

      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div className={styles.heroEyebrow}>Nền tảng thanh lý tài sản nội bộ</div>
          <h1 className={styles.pageTitle}>Đăng ký mua tài sản dành cho cán bộ nhân viên</h1>
          <div className={styles.heroActions}>
            <span className={styles.primaryChip}>Đang mở bán: {availableAssetCount} tài sản</span>
            <span className={styles.secondaryChip}>Giỏ hàng hiện có: {cartQuantity} sản phẩm</span>
          </div>
        </div>
      </section>

      <section className={styles.statsGrid}>
        <StatCard
          label="Tài sản phù hợp bộ lọc"
          value={visibleAssets.length}
          meta={`Trên tổng số ${buyerAssets.length} tài sản`}
        />
        <StatCard
          label="Giới hạn còn lại"
          value={remainingLimit}
          meta={`Đã mua ${props.purchasedCount}/${purchaseLimit} tài sản`}
        />
        <StatCard label="Giỏ hàng hiện tại" value={cartQuantity} meta="Số lượng sản phẩm đang được chọn mua" />
      </section>

      <FilterBar
        filters={filters}
        conditions={conditions}
        sites={sites}
        addresses={addresses}
        searchValue={searchInput}
        purchasedCount={props.purchasedCount}
        maxLimit={purchaseLimit}
        resultCount={visibleAssets.length}
        totalCount={buyerAssets.length}
        sortValue={sortValue}
        activeFilterChips={activeFilterChips}
        onRemoveFilterChip={handleRemoveFilterChip}
        onFilterChange={handleFilterChange}
        onSearchChange={setSearchInput}
        onSortChange={(value: string) => setSortValue(value as TAssetSortOption)}
        onClearFilters={handleClearAllFilters}
      />

      <section className={styles.contentArea}>
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Danh sách tài sản</h2>
          </div>

          <div className={styles.sectionHeaderMeta}>
            <span className={styles.resultPill}>Sắp xếp: {getSortLabel(sortValue)}</span>
          </div>
        </div>

        {props.isUserBlacklisted && (
          <NoticeBanner variant="warning">Tài khoản của bạn không được phép đăng ký mua hàng.</NoticeBanner>
        )}

        {props.isStopSellingEnabled && (
          <NoticeBanner variant="warning">Hệ thống đã tạm dừng đăng ký mua. Vui lòng quay lại sau.</NoticeBanner>
        )}

        {isLoadingAssets ? (
          <div className={styles.skeletonGrid} aria-label="Đang tải danh sách tài sản">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((item: number) => (
              <div key={item} className={styles.skeletonCard}>
                <div className={styles.skeletonImage} />
                <div className={styles.skeletonBody}>
                  <div className={styles.skeletonLineShort} />
                  <div className={styles.skeletonLine} />
                  <div className={styles.skeletonPrice} />
                  <div className={styles.skeletonInfoGrid}>
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : assetLoadError ? (
          <EmptyState title={assetLoadError} actionLabel="Thử lại" onAction={props.onRetryLoadAssets} />
        ) : (
          <AssetGrid
            assets={pageItems}
            hasAnyAsset={buyerAssets.length > 0}
            cartQuantities={cartQuantities}
            onClearFilters={handleClearAllFilters}
            quantityInputs={quantityInputs}
            errors={quantityErrors}
            remainingLimit={remainingLimit}
            submittingAssetIds={submittingAssetIds}
            isStopSellingEnabled={props.isStopSellingEnabled || !!props.isUserBlacklisted}
            onQuantityChange={handleQuantityChange}
            onAddToCart={handleAddToCart}
            onBuyNow={handleRequestBuyNow}
          />
        )}

        {!isLoadingAssets && !!visibleAssets.length && (
          <PaginationBar {...paginationProps} />
        )}
      </section>
    </div>
  );
}
