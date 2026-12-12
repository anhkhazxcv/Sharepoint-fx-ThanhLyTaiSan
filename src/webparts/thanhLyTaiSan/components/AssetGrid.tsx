import * as React from 'react';
import { AssetCard } from './AssetCard';
import { EmptyState } from './common';
import type { IAssetItem } from './types';
import styles from './AssetGrid.module.scss';

export interface IAssetGridProps {
  assets: IAssetItem[];
  quantityInputs: Record<string, string>;
  errors: Record<string, string>;
  remainingLimit: number;
  cartQuantities: Record<string, number>;
  hasAnyAsset: boolean;
  onClearFilters: () => void;
  submittingAssetIds?: Record<string, boolean>;
  isStopSellingEnabled?: boolean;
  onQuantityChange: (assetId: string, value: string) => void;
  onAddToCart: (asset: IAssetItem) => void;
  onBuyNow: (asset: IAssetItem) => void;
}

function hasSubmittingAsset(submittingAssetIds: Record<string, boolean> | undefined): boolean {
  const values: Record<string, boolean> = submittingAssetIds || {};
  return Object.keys(values).some((assetId: string): boolean => values[assetId]);
}

export function AssetGrid(props: IAssetGridProps): React.ReactElement {
  const isAnySubmitting: boolean = hasSubmittingAsset(props.submittingAssetIds);
  const { assets, quantityInputs, errors, remainingLimit, submittingAssetIds, onQuantityChange, onAddToCart } = props;

  // Hạn mức của một thẻ phải trừ phần các tài sản khác trong giỏ đã chiếm.
  const cartTotal: number = Object.keys(props.cartQuantities).reduce(
    (sum: number, productCode: string) => sum + props.cartQuantities[productCode],
    0
  );

  function getAssetLimit(asset: IAssetItem): number {
    const otherQuantity: number = cartTotal - (props.cartQuantities[asset.assetCode] || 0);
    return Math.max(remainingLimit - otherQuantity, 0);
  }

  if (!props.hasAnyAsset) {
    return (
      <EmptyState title="Chưa có tài sản nào được mở bán" description="Danh sách sẽ hiển thị tại đây khi có tài sản thanh lý." />
    );
  }

  if (!assets.length) {
    return (
      <EmptyState
        title="Không tìm thấy tài sản phù hợp"
        description="Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm để xem thêm kết quả phù hợp hơn."
        actionLabel="Xóa bộ lọc"
        onAction={props.onClearFilters}
      />
    );
  }

  return (
    <section className={styles.grid}>
      {assets.map((asset: IAssetItem) => (
        <AssetCard
          key={asset.id}
          asset={asset}
          cartQuantity={props.cartQuantities[asset.assetCode] || 0}
          quantityValue={quantityInputs[asset.id]}
          errorMessage={errors[asset.id]}
          remainingLimit={getAssetLimit(asset)}
          isSubmitting={!!(submittingAssetIds && submittingAssetIds[asset.id])}
          isAddBlocked={isAnySubmitting}
          isStopSellingEnabled={props.isStopSellingEnabled}
          onQuantityChange={onQuantityChange}
          onAddToCart={onAddToCart}
          onBuyNow={props.onBuyNow}
        />
      ))}
    </section>
  );
}
