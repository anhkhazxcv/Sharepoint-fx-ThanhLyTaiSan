import * as React from 'react';
import { AppButton, ConfirmDialog, DialogSection } from '../common';
import type { IOrderLineChange } from '../services/orderEditService';
import { formatCurrency } from './utils/format';
import type { IOrderDetail, IOrderItem } from './types';
import styles from './OrderEditDialog.module.scss';

export interface IOrderEditDialogProps {
  orderDetail: IOrderDetail;
  onDismiss: () => void;
  onSubmit: (changes: IOrderLineChange[]) => void;
}

function parseQuantity(value: string | undefined, item: IOrderItem): number | undefined {
  const quantity: number = Number(value);

  if (value === undefined || !value.trim() || Math.floor(quantity) !== quantity || quantity < 0 || quantity > item.quantity) {
    return undefined;
  }

  return quantity;
}

/** Admin chỉ được giảm số lượng hoặc bỏ sản phẩm; thêm hàng phải qua giỏ hàng để kiểm tra tồn kho và hạn mức. */
export function OrderEditDialog(props: IOrderEditDialogProps): React.ReactElement {
  // Chốt đơn lúc mở để số lượng gửi đi luôn khớp với những gì admin đang nhìn thấy.
  const [items] = React.useState<IOrderItem[]>(props.orderDetail.items);
  const [drafts, setDrafts] = React.useState<string[]>(items.map((item: IOrderItem) => String(item.quantity)));

  function setDraft(index: number, value: string): void {
    setDrafts((prevDrafts: string[]): string[] =>
      prevDrafts.map((draft: string, draftIndex: number) => (draftIndex === index ? value : draft))
    );
  }

  const quantities: Array<number | undefined> = items.map((item: IOrderItem, index: number) =>
    parseQuantity(drafts[index], item)
  );
  const isInvalid: boolean = quantities.some((quantity: number | undefined) => quantity === undefined);
  const isEmpty: boolean = quantities.every((quantity: number | undefined) => quantity === 0);
  const isChanged: boolean = quantities.some(
    (quantity: number | undefined, index: number) => quantity !== items[index].quantity
  );
  const nextTotal: number = items.reduce((sum: number, item: IOrderItem, index: number) => {
    const quantity: number = quantities[index] || 0;
    return sum + (quantity === item.quantity ? item.amount : quantity * item.unitPrice);
  }, 0);

  return (
    <ConfirmDialog
      isOpen
      title="Sửa đơn hàng"
      titleId="order-edit-dialog-title"
      onDismiss={props.onDismiss}
      secondaryAction={{ label: 'Hủy', onClick: props.onDismiss }}
      primaryAction={{
        label: 'Lưu thay đổi',
        disabled: isInvalid || isEmpty || !isChanged,
        onClick: (): void =>
          props.onSubmit(
            items.map((item: IOrderItem, index: number): IOrderLineChange => ({
              productCode: item.assetCode,
              currentQuantity: item.quantity,
              nextQuantity: quantities[index] || 0
            }))
          )
      }}
    >
      <DialogSection>
        Đơn <strong>{props.orderDetail.orderCode}</strong> của <strong>{props.orderDetail.buyerName}</strong>. Giảm số lượng
        hoặc bỏ sản phẩm; phần giảm được hoàn lại tồn kho.
      </DialogSection>

      <div className={styles.list}>
        {items.map((item: IOrderItem, index: number) => {
          const isRemoved: boolean = quantities[index] === 0;

          return (
            <div key={item.id} className={isRemoved ? styles.row + ' ' + styles.removed : styles.row}>
              <div className={styles.info}>
                <strong>{item.assetName}</strong>
                <span>
                  {item.assetCode} · {formatCurrency(item.unitPrice)}
                </span>
              </div>
              <label className={styles.quantity}>
                <input
                  type="number"
                  min={0}
                  max={item.quantity}
                  value={drafts[index]}
                  aria-label={'Số lượng ' + item.assetName}
                  aria-invalid={quantities[index] === undefined}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setDraft(index, event.target.value)}
                />
                <span>/ {item.quantity}</span>
              </label>
              <AppButton
                variant={isRemoved ? 'ghost' : 'danger'}
                onClick={(): void => setDraft(index, isRemoved ? String(item.quantity) : '0')}
              >
                {isRemoved ? 'Giữ lại' : 'Bỏ'}
              </AppButton>
            </div>
          );
        })}
      </div>

      {isInvalid && (
        <p className={styles.error} role="alert">
          Số lượng phải là số nguyên, từ 0 đến số lượng hiện có trong đơn.
        </p>
      )}
      {isEmpty && (
        <p className={styles.error} role="alert">
          Đơn phải còn ít nhất một sản phẩm. Nếu muốn hủy cả đơn, hãy xóa đơn ở trang Quản lý giao dịch.
        </p>
      )}

      <div className={styles.total}>
        <span>Tổng tiền</span>
        <span>
          {isChanged && !isInvalid && <del>{formatCurrency(props.orderDetail.totalAmount)}</del>}{' '}
          <strong>{isInvalid ? '—' : formatCurrency(nextTotal)}</strong>
        </span>
      </div>

      <DialogSection warning>
        Mã QR sẽ đổi theo số tiền mới. Hệ thống không tự gửi email, vui lòng báo người mua, nhất là khi họ có thể đã chuyển
        khoản.
      </DialogSection>
    </ConfirmDialog>
  );
}
