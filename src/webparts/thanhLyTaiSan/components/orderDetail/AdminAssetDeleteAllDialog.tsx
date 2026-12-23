import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { ConfirmDialog } from '../common';
import { useAssetDelete } from '../hooks/useAssetDelete';
import styles from './AdminAssetDeleteAllDialog.module.scss';

const CONFIRM_KEYWORD: string = 'XOA';

export interface IAdminAssetDeleteAllDialogProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderCount: number;
  cartLineCount: number;
  onClose: () => void;
  onCompleted: () => void;
}

export function AdminAssetDeleteAllDialog(props: IAdminAssetDeleteAllDialogProps): React.ReactElement {
  const { step, itemCount, progress, loadError, result, handleClose, startDelete } = useAssetDelete({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    onClose: props.onClose,
    onCompleted: props.onCompleted
  });
  const [confirmText, setConfirmText] = React.useState<string>('');
  const isConfirmed: boolean = confirmText.trim().toUpperCase() === CONFIRM_KEYWORD;
  const isDeleting: boolean = step === 'deleting';

  function renderBody(): React.ReactNode {
    if (step === 'loading') {
      return <p className={styles.text}>{loadError || 'Đang đếm số sản phẩm...'}</p>;
    }

    if (step === 'deleting') {
      return <p className={styles.text}>{progress} Vui lòng không đóng trang.</p>;
    }

    if (step === 'result' && result) {
      return (
        <>
          {result.failed ? (
            <p className={styles.text}>
              Đã xóa {result.deleted}/{result.total} sản phẩm, lỗi {result.failed}. Bạn có thể bấm xóa lại để xử lý phần
              còn lại.
            </p>
          ) : (
            <p className={styles.text}>
              Quá trình xóa bị gián đoạn, một phần sản phẩm có thể đã bị xóa. Đóng hộp thoại để tải lại danh sách.
            </p>
          )}
          <ul className={styles.errorList}>
            {result.errors.map((message: string, index: number) => (
              <li key={String(index) + message}>{message}</li>
            ))}
          </ul>
        </>
      );
    }

    if (!itemCount) {
      return <p className={styles.text}>Không có sản phẩm nào để xóa.</p>;
    }

    return (
      <>
        <p className={styles.text}>
          Bạn sắp xóa <strong>toàn bộ {itemCount} sản phẩm</strong> khỏi SharePoint, không phụ thuộc bộ lọc đang chọn.
        </p>
        <ul className={styles.warningList}>
          {props.orderCount > 0 && (
            <li>
              Đang có {props.orderCount} đơn hàng. Đơn không bị xóa nhưng sẽ mất tên, ảnh sản phẩm và không hoàn được tồn
              kho khi hủy.
            </li>
          )}
          {props.cartLineCount > 0 && <li>Đang có {props.cartLineCount} dòng trong giỏ hàng của nhân viên.</li>}
          <li>Nên dừng phiên thanh lý trước khi xóa.</li>
        </ul>
        <label className={styles.confirmField}>
          <span>
            Gõ <strong>{CONFIRM_KEYWORD}</strong> để xác nhận
          </span>
          <input
            type="text"
            className={styles.input}
            autoComplete="off"
            value={confirmText}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setConfirmText(event.target.value)}
          />
        </label>
      </>
    );
  }

  return (
    <ConfirmDialog
      isOpen
      title={step === 'result' ? 'Kết quả xóa sản phẩm' : 'Xóa tất cả sản phẩm'}
      titleId="mag-delete-all-dialog-title"
      isBlocking={isDeleting}
      onDismiss={handleClose}
      secondaryAction={step === 'result' ? undefined : { label: 'Hủy', onClick: handleClose }}
      primaryAction={
        step === 'result'
          ? { label: 'Đóng', onClick: handleClose }
          : {
              label: 'Xóa ' + String(itemCount) + ' sản phẩm',
              loadingLabel: isDeleting ? 'Đang xóa...' : undefined,
              variant: 'danger',
              onClick: startDelete,
              disabled: step !== 'confirm' || !isConfirmed || !itemCount
            }
      }
    >
      {renderBody()}
    </ConfirmDialog>
  );
}
