import * as React from 'react';
import { ConfirmDialog, DialogSection } from '../../common';
import { splitPaymentRefs } from '../../domain/paymentReconciliationUtils';
import { joinTransactionRefs, type ISelectedReconcileItem } from '../../domain/reconciliationSelection';
import { formatCurrency } from '../../utils/format';

export interface IReconciliationConfirmDialogProps {
  isOpen: boolean;
  isProcessing: boolean;
  selectedItems: ISelectedReconcileItem[];
  selectedAmount: number;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function ReconciliationConfirmDialog(props: IReconciliationConfirmDialogProps): React.ReactElement {
  const { selectedItems, selectedAmount } = props;
  const overpaidItems: ISelectedReconcileItem[] = selectedItems.filter(
    (item: ISelectedReconcileItem) => item.entry.group === 'mismatch'
  );

  return (
    <ConfirmDialog
      isOpen={props.isOpen}
      title={'Xác nhận thanh toán ' + String(selectedItems.length) + ' đơn'}
      titleId="payment-reconcile-dialog-title"
      isBlocking={props.isProcessing}
      onDismiss={(): void => {
        if (!props.isProcessing) {
          props.onDismiss();
        }
      }}
      secondaryAction={{ label: 'Hủy', onClick: (): void => props.onDismiss(), disabled: props.isProcessing }}
      primaryAction={{
        label: 'Xác nhận',
        loadingLabel: props.isProcessing ? 'Đang xác nhận...' : undefined,
        onClick: props.onConfirm,
        disabled: props.isProcessing || !selectedItems.length
      }}
    >
      <DialogSection>
        Xác nhận thanh toán {selectedItems.length} đơn, tổng tiền nhận {formatCurrency(selectedAmount)}. Hệ thống sẽ gửi email
        xác nhận cho {selectedItems.length} người mua và lưu Số bút toán vào từng đơn.
      </DialogSection>
      {overpaidItems.length > 0 && (
        <DialogSection warning>
          Có {overpaidItems.length} đơn chuyển thừa:{' '}
          {overpaidItems
            .map((item: ISelectedReconcileItem) => item.order.orderCode + ' (' + formatCurrency(item.entry.receivedAmount - item.entry.expectedAmount) + ')')
            .join(', ')}
          .
        </DialogSection>
      )}
      {selectedItems.some((item: ISelectedReconcileItem) => splitPaymentRefs(joinTransactionRefs(item.entry.transactions)).length > 1) && (
        <DialogSection>Một số đơn được xác nhận bằng nhiều giao dịch cộng lại.</DialogSection>
      )}
    </ConfirmDialog>
  );
}
