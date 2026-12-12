import * as React from 'react';
import type { ICartItem } from './types';
import { formatCurrency } from './utils/format';
import { AppButton, EmptyState } from './common';
import styles from './CartPanel.module.scss';

export interface ICartPanelProps {
  items: ICartItem[];
  selectedProductCodes: string[];
  maxSelectableQuantity: number;
  isCheckingOut: boolean;
  isCheckoutDisabled?: boolean;
  removingProductCodes?: string[];
  updatingProductCodes?: string[];
  onToggleAll: (checked: boolean) => void;
  onBrowseAssets: () => void;
  onToggleSelection: (productCode: string, checked: boolean) => void;
  onQuantityChange: (productCode: string, quantity: number) => number;
  onRemove: (productCode: string) => void;
  onCheckoutSelected: () => void;
}

interface IQuantityInputProps {
  item: ICartItem;
  disabled: boolean;
  onCommit: (productCode: string, quantity: number) => number;
}

// Giữ giá trị đang gõ ở local, chỉ ghi lên SharePoint khi rời ô hoặc nhấn Enter.
function QuantityInput(props: IQuantityInputProps): React.ReactElement {
  const { item } = props;
  const [draft, setDraft] = React.useState<string>(String(item.quantity));

  React.useEffect(() => {
    if (!props.disabled) {
      setDraft(String(item.quantity));
    }
  }, [item.quantity, props.disabled]);

  function commit(): void {
    const nextQuantity: number = Math.floor(Number(draft));

    if (!draft.trim() || isNaN(nextQuantity) || nextQuantity < 1 || nextQuantity === item.quantity) {
      setDraft(String(item.quantity));
      return;
    }

    setDraft(String(props.onCommit(item.productCode, nextQuantity)));
  }

  return (
    <label className={styles.quantityBox}>
      <span>SL</span>
      <input
        type="number"
        min={1}
        max={item.maxQuantity}
        value={draft}
        disabled={props.disabled}
        aria-label={'Số lượng ' + item.assetName}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

export function CartPanel(props: ICartPanelProps): React.ReactElement {
  const selectedItems: ICartItem[] = props.items.filter((item: ICartItem) => props.selectedProductCodes.indexOf(item.productCode) >= 0);
  const selectedQuantity: number = selectedItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0);
  const selectedAmount: number = selectedItems.reduce((sum: number, item: ICartItem) => sum + item.lineTotal, 0);
  const removingProductCodes: string[] = props.removingProductCodes || [];
  const updatingProductCodes: string[] = props.updatingProductCodes || [];
  const isSaving: boolean = removingProductCodes.length > 0 || updatingProductCodes.length > 0;
  const isOverLimit: boolean = selectedQuantity > props.maxSelectableQuantity;
  const isAllSelected: boolean = props.items.length > 0 && selectedItems.length === props.items.length;

  return (
    <section className={styles.panel}>
      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <div className={styles.header}>
            <div>
              <strong className={styles.title}>Danh sách sản phẩm</strong>
              <span className={styles.subtitle}>Chọn sản phẩm, cập nhật số lượng hoặc xóa khỏi giỏ trước khi tạo đơn.</span>
            </div>
            <div className={styles.summary}>
              {props.items.length > 0 && (
                <label className={styles.selectAll}>
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    disabled={isSaving || props.isCheckingOut}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>): void => props.onToggleAll(event.target.checked)}
                  />
                  <span>Chọn tất cả ({props.items.length})</span>
                </label>
              )}
            </div>
          </div>

          {!props.items.length ? (
            <EmptyState
              title="Chưa có sản phẩm nào trong giỏ hàng"
              description="Thêm tài sản từ màn đăng ký mua để bắt đầu tạo đơn."
              actionLabel="Xem tài sản đang bán"
              onAction={props.onBrowseAssets}
            />
          ) : (
            <div className={styles.list}>
              {props.items.map((item: ICartItem) => {
                const isSelected: boolean = props.selectedProductCodes.indexOf(item.productCode) >= 0;
                const isRemoving: boolean = removingProductCodes.indexOf(item.productCode) >= 0;
                const isUpdating: boolean = updatingProductCodes.indexOf(item.productCode) >= 0;

                return (
                  <div key={item.productCode} className={styles.row}>
                    <label className={styles.checkboxWrap}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        aria-label={'Chọn ' + item.assetName}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                          props.onToggleSelection(item.productCode, event.target.checked)
                        }
                      />
                      <span />
                    </label>

                    <div className={styles.thumb} aria-hidden="true">
                      {item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className={styles.thumbPlaceholder} />}
                    </div>

                    <div className={styles.itemInfo}>
                      <strong>{item.assetName}</strong>
                      <span>
                        {item.productCode} | {item.site} | {item.condition}
                      </span>
                      {item.quantity > item.maxQuantity && (
                        <span className={styles.stockWarning}>
                          {item.maxQuantity > 0 ? 'Chỉ còn ' + String(item.maxQuantity) + ' trong kho' : 'Đã hết hàng'}
                        </span>
                      )}
                    </div>

                    <QuantityInput
                      item={item}
                      disabled={isUpdating || isRemoving}
                      onCommit={props.onQuantityChange}
                    />

                    <div className={styles.priceCol}>
                      <span>{formatCurrency(item.unitPrice)}</span>
                      <strong>{formatCurrency(item.lineTotal)}</strong>
                    </div>

                    <AppButton
                      variant="danger"
                      disabled={isRemoving || isUpdating}
                      onClick={() => props.onRemove(item.productCode)}
                    >
                      {isRemoving ? 'Đang xóa...' : 'Xóa'}
                    </AppButton>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside className={styles.summaryColumn}>
          <div className={styles.summaryCard}>
            <strong className={styles.summaryTitle}>Tóm tắt đơn</strong>
            <div className={styles.summaryRow}>
              <span>Số lượng đã chọn</span>
              <strong>
                {selectedQuantity}/{props.maxSelectableQuantity}
              </strong>
            </div>
            <div className={styles.summaryRow}>
              <span>Dòng được chọn</span>
              <strong>{selectedItems.length}</strong>
            </div>
            <div className={styles.summaryTotal}>
              <span>Tổng tạm tính</span>
              <strong>{formatCurrency(selectedAmount)}</strong>
            </div>
            <AppButton
              variant="primary"
              className={styles.checkoutButton}
              disabled={
                !selectedItems.length || isOverLimit || isSaving || props.isCheckingOut || !!props.isCheckoutDisabled
              }
              onClick={props.onCheckoutSelected}
            >
              {props.isCheckingOut ? 'Đang tạo đơn...' : isSaving ? 'Đang cập nhật giỏ...' : 'Tạo đơn từ mục đã chọn'}
            </AppButton>
            {isOverLimit ? (
              <span className={styles.stockWarning}>
                Vượt hạn mức: bạn chỉ còn được mua {props.maxSelectableQuantity} sản phẩm. Vui lòng bỏ bớt.
              </span>
            ) : !selectedItems.length && props.items.length > 0 ? (
              <span className={styles.summaryHint}>Chọn ít nhất một sản phẩm để tạo đơn.</span>
            ) : undefined}
          </div>
        </aside>
      </div>
    </section>
  );
}
