import * as React from 'react';
import { ConfirmDialog, DialogSection } from '../../common';
import type { IInvalidSelectionSummary } from '../../domain/bulkOrderCheck';
import type { TOrderAction } from '../../domain/orderWorkflow';
import type { IAdminOrderList } from '../../hooks/useAdminOrderList';
import { formatCurrency } from '../../utils/format';

const BULK_LABELS: Record<TOrderAction, { title: string; valid: string }> = {
  payment: { title: 'Xác nhận thanh toán ', valid: 'Có thể xác nhận' },
  handover: { title: 'Xác nhận bàn giao ', valid: 'Có thể xác nhận' },
  delete: { title: 'Xóa ', valid: 'Có thể xóa' }
};

export interface IAdminOrderDialogsProps {
  list: IAdminOrderList;
  isProcessing?: boolean;
}

/** Hộp thoại xác nhận hàng loạt và xóa đơn. */
export function AdminOrderDialogs(props: IAdminOrderDialogsProps): React.ReactElement {
  const { list } = props;
  const isBulkDelete: boolean = !!list.bulkDialogState && list.bulkDialogState.actionType === 'delete';
  const validCount: number = list.bulkDialogState ? list.bulkDialogState.validOrderIds.length : 0;

  return (
    <>
      <ConfirmDialog
        isOpen={!!list.bulkDialogState}
        title={
          list.bulkDialogState
            ? BULK_LABELS[list.bulkDialogState.actionType].title +
              String(list.bulkDialogState.selectedCount) +
              ' đơn hàng'
            : ''
        }
        titleId="admin-bulk-dialog-title"
        isBlocking={!!props.isProcessing}
        onDismiss={list.closeBulkDialog}
        secondaryAction={{
          label: 'Huỷ',
          onClick: list.closeBulkDialog,
          disabled: !!props.isProcessing
        }}
        primaryAction={{
          label: isBulkDelete ? 'Xóa ' + String(validCount) + ' đơn' : 'Chỉ xác nhận đơn hợp lệ',
          variant: isBulkDelete ? 'danger' : 'primary',
          loadingLabel: props.isProcessing ? 'Đang xử lý...' : undefined,
          onClick: list.handleBulkConfirm,
          disabled: !list.bulkDialogState?.validOrderIds.length || !!props.isProcessing
        }}
      >
        {list.bulkDialogState && (
          <>
            <DialogSection>
              <strong>{BULK_LABELS[list.bulkDialogState.actionType].valid}:</strong> {list.bulkDialogState.validOrderIds.length} đơn
            </DialogSection>
            <DialogSection>
              <strong>Không hợp lệ:</strong>{' '}
              {list.bulkDialogState.invalidSummaries.length
                ? list.bulkDialogState.invalidSummaries
                    .map((summary: IInvalidSelectionSummary) => summary.count + ' ' + summary.label)
                    .join(', ')
                : 'Không có đơn không hợp lệ trong lựa chọn hiện tại.'}
            </DialogSection>
            {isBulkDelete && (
              <DialogSection warning>
                Các đơn này sẽ bị xóa hẳn và tồn kho được hoàn lại. Không thể khôi phục đơn đã xóa.
              </DialogSection>
            )}
          </>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={list.isDeleteDialogOpen}
        title="Xác nhận xóa đơn hàng"
        titleId="admin-delete-dialog-title"
        isBlocking={!!props.isProcessing}
        onDismiss={list.closeDeleteDialog}
        secondaryAction={{
          label: 'Huỷ',
          onClick: list.closeDeleteDialog,
          disabled: !!props.isProcessing
        }}
        primaryAction={{
          label: 'Xác nhận xóa',
          loadingLabel: 'Đang xóa...',
          variant: 'danger',
          onClick: list.confirmDeleteOrder,
          disabled: !!props.isProcessing
        }}
      >
        {list.deleteTargetOrder && (
          <DialogSection>
            Đơn <strong>{list.deleteTargetOrder.orderCode}</strong> của <strong>{list.deleteTargetOrder.buyerName}</strong>,{' '}
            {list.deleteTargetOrder.items.length} loại tài sản, tổng tiền{' '}
            <strong>{formatCurrency(list.deleteTargetOrder.totalAmount)}</strong>.
          </DialogSection>
        )}
        <DialogSection warning>Đơn sẽ bị xóa và tồn kho được hoàn lại.</DialogSection>
      </ConfirmDialog>
    </>
  );
}
