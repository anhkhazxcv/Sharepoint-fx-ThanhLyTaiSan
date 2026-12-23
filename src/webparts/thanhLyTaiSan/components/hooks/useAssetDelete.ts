import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteAssetItems, loadAllAssetItemIds, type IAssetDeleteResult } from '../services/assetDeleteService';
import { useToast } from '../ToastProvider';

export type TAssetDeleteStep = 'loading' | 'confirm' | 'deleting' | 'result';

export interface IAssetDeleteHookOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  onClose: () => void;
  onCompleted: () => void;
}

export interface IAssetDelete {
  step: TAssetDeleteStep;
  itemCount: number;
  progress: string;
  loadError: string;
  result: IAssetDeleteResult | undefined;
  handleClose: () => void;
  startDelete: () => void;
}

/** Đếm rồi xóa toàn bộ sản phẩm trong lstSanPham theo từng batch. */
export function useAssetDelete(options: IAssetDeleteHookOptions): IAssetDelete {
  const { showToast } = useToast();
  const [step, setStep] = React.useState<TAssetDeleteStep>('loading');
  const [itemIds, setItemIds] = React.useState<number[]>([]);
  const [progress, setProgress] = React.useState<string>('');
  const [loadError, setLoadError] = React.useState<string>('');
  const [result, setResult] = React.useState<IAssetDeleteResult | undefined>(undefined);
  const isDeletingRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    let isMounted: boolean = true;

    loadAllAssetItemIds(options.siteUrl, options.spHttpClient)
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
  }, [options.siteUrl, options.spHttpClient]);

  // Chỉ tải lại dữ liệu khi đóng: trang cha ẩn dialog lúc tải nên sẽ mất màn hình kết quả.
  function handleClose(): void {
    if (isDeletingRef.current) {
      return;
    }

    options.onClose();

    if (result) {
      options.onCompleted();
    }
  }

  function startDelete(): void {
    if (isDeletingRef.current || !itemIds.length) {
      return;
    }

    isDeletingRef.current = true;
    setStep('deleting');
    setProgress('Đang xóa sản phẩm trên SharePoint...');

    deleteAssetItems({
      siteUrl: options.siteUrl,
      spHttpClient: options.spHttpClient,
      itemIds,
      onProgress: (completedBatches: number, totalBatches: number): void => {
        setProgress('Đang xóa batch ' + String(completedBatches) + '/' + String(totalBatches) + '...');
      }
    })
      .then((deleteResult: IAssetDeleteResult): void => {
        isDeletingRef.current = false;

        if (!deleteResult.failed) {
          showToast('Đã xóa ' + String(deleteResult.deleted) + ' sản phẩm.', 'success');
          options.onClose();
          options.onCompleted();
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

  return { step, itemCount: itemIds.length, progress, loadError, result, handleClose, startDelete };
}
