import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { ConfirmDialog } from '../common';
import { deleteAssetItems, loadAllAssetItemIds, type IAssetDeleteResult } from '../services/assetDeleteService';
import { useToast } from '../ToastProvider';
import styles from './AdminAssetDeleteAllDialog.module.scss';

type TDeleteDialogStep = 'loading' | 'confirm' | 'deleting' | 'result';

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
  const { showToast } = useToast();
  const [step, setStep] = React.useState<TDeleteDialogStep>('loading');
  const [itemIds, setItemIds] = React.useState<number[]>([]);
  const [confirmText, setConfirmText] = React.useState<string>('');
  const [progress, setProgress] = React.useState<string>('');
  const [loadError, setLoadError] = React.useState<string>('');
  const [result, setResult] = React.useState<IAssetDeleteResult | undefined>(undefined);
  const isDeletingRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    let isMounted: boolean = true;

    loadAllAssetItemIds(props.siteUrl, props.spHttpClient)
      .then((ids: number[]): void => {
        if (isMounted) {
          setItemIds(ids);
          setStep('confirm');
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải danh sách sản phẩm để xóa', error);

        if (isMounted) {
          setLoadError('Không tải được danh sách sản phẩm. Vui lòng đóng và thử lại.');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [props.siteUrl, props.spHttpClient]);

  const isConfirmed: boolean = confirmText.trim().toUpperCase() === CONFIRM_KEYWORD;
  const isDeleting: boolean = step === 'deleting';

  // Chỉ tải lại dữ liệu khi đóng: trang cha ẩn dialog lúc tải nên sẽ mất màn hình kết quả.
  function handleClose(): void {
    if (isDeletingRef.current) {
      return;
    }

    props.onClose();

    if (result) {
      props.onCompleted();
    }
  }

  function handleConfirmDelete(): void {
    if (isDeletingRef.current || !isConfirmed || !itemIds.length) {
      return;
    }

    isDeletingRef.current = true;
    setStep('deleting');
    setProgress('Đang xóa sản phẩm trên SharePoint...');

    deleteAssetItems({
      siteUrl: props.siteUrl,
      spHttpClient: props.spHttpClient,
      itemIds,
      onProgress: (completedBatches: number, totalBatches: number): void => {
        setProgress('Đang xóa batch ' + String(completedBatches) + '/' + String(totalBatches) + '...');
      }
    })
      .then((deleteResult: IAssetDeleteResult): void => {
        isDeletingRef.current = false;

        if (!deleteResult.failed) {
          showToast('Đã xóa ' + String(deleteResult.deleted) + ' sản phẩm.', 'success');
          props.onClose();
          props.onCompleted();
          return;
        }

        showToast('Có ' + String(deleteResult.failed) + ' sản phẩm chưa xóa được.', 'error');
        setResult(deleteResult);
        setStep('result');
      })
      .catch((error: Error): void => {
        isDeletingRef.current = false;
        // eslint-disable-next-line no-console
        console.error('Không thể xóa tất cả sản phẩm', error);
        showToast('Xóa sản phẩm bị gián đoạn. Vui lòng kiểm tra lại.', 'error');
        setResult({ total: itemIds.length, deleted: 0, failed: 0, errors: [error.message] });
        setStep('result');
      });
  }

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

    if (!itemIds.length) {
      return <p className={styles.text}>Không có sản phẩm nào để xóa.</p>;
    }

    return (
      <>
        <p className={styles.text}>
          Bạn sắp xóa <strong>toàn bộ {itemIds.length} sản phẩm</strong> khỏi SharePoint, không phụ thuộc bộ lọc đang chọn.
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
              label: 'Xóa ' + String(itemIds.length) + ' sản phẩm',
              loadingLabel: isDeleting ? 'Đang xóa...' : undefined,
              variant: 'danger',
              onClick: handleConfirmDelete,
              disabled: step !== 'confirm' || !isConfirmed || !itemIds.length
            }
      }
    >
      {renderBody()}
    </ConfirmDialog>
  );
}
