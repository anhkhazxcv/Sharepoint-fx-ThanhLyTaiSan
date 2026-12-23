import * as React from 'react';
import { AppButton, CheckboxField } from '../../common';
import styles from './AdminBulkActionBar.module.scss';

export interface IAdminBulkActionBarProps {
  allSelectableSelected: boolean;
  selectableCount: number;
  selectedCount: number;
  isProcessing?: boolean;
  onSelectAll: () => void;
  onConfirmPayment: () => void;
  onConfirmHandover: () => void;
  onDelete: () => void;
}

export function AdminBulkActionBar(props: IAdminBulkActionBarProps): React.ReactElement {
  return (
    <div className={styles.bulkActionBar}>
      <CheckboxField
        label={
          props.selectedCount
            ? 'Đã chọn ' + String(props.selectedCount) + ' đơn'
            : 'Chọn tất cả ' + String(props.selectableCount) + ' đơn chưa hoàn tất'
        }
        checked={props.allSelectableSelected}
        indeterminate={!!props.selectedCount}
        disabled={!props.selectableCount || !!props.isProcessing}
        onChange={props.onSelectAll}
      />

      {props.selectedCount > 0 && (
        <div className={styles.bulkActionButtons}>
          <AppButton variant="danger" disabled={!!props.isProcessing} onClick={props.onDelete}>
            Xóa đơn
          </AppButton>
          <AppButton variant="secondary" disabled={!!props.isProcessing} onClick={props.onConfirmHandover}>
            Xác nhận bàn giao
          </AppButton>
          <AppButton variant="primary" disabled={!!props.isProcessing} onClick={props.onConfirmPayment}>
            Xác nhận thanh toán
          </AppButton>
        </div>
      )}
    </div>
  );
}
