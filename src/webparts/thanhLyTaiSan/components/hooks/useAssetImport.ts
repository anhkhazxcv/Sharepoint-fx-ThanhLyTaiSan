import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { importAssetsFromExcel, loadProductCodeIdMap, previewAssetImportFromExcel } from '../services/assetImportService';
import { useToast } from '../ToastProvider';
import type { IAssetImportResult } from '../types';

export type TAssetImportStep = 'pickFile' | 'preview' | 'importing' | 'result';

export interface IAssetImportHookOptions {
  isOpen: boolean;
  siteUrl: string;
  spHttpClient: SPHttpClient;
  onClose: () => void;
  onCompleted: (result: IAssetImportResult) => void;
}

export interface IAssetImport {
  step: TAssetImportStep;
  selectedFileName: string;
  totalRows: number;
  insertCount: number;
  updateCount: number;
  skippedEmptyRows: number;
  parseError: string;
  importResult: IAssetImportResult | undefined;
  batchProgress: string;
  handleClose: () => void;
  selectFile: (file: File) => Promise<void>;
  startImport: () => Promise<void>;
}

function buildImportToastMessage(result: IAssetImportResult): string {
  const summary: string =
    'thêm mới ' + String(result.inserted) + ', cập nhật ' + String(result.updated);

  if (result.failed > 0) {
    return 'Nhập xong nhưng có lỗi: ' + summary + ', lỗi ' + String(result.failed);
  }

  return 'Nhập thành công: ' + summary;
}

/** Đọc file Excel, xem trước rồi thêm mới hoặc cập nhật tài sản theo ProductCode. */
export function useAssetImport(options: IAssetImportHookOptions): IAssetImport {
  const { showToast } = useToast();
  const [step, setStep] = React.useState<TAssetImportStep>('pickFile');
  const [selectedFileName, setSelectedFileName] = React.useState<string>('');
  const [fileBuffer, setFileBuffer] = React.useState<ArrayBuffer | undefined>(undefined);
  const [totalRows, setTotalRows] = React.useState<number>(0);
  const [insertCount, setInsertCount] = React.useState<number>(0);
  const [updateCount, setUpdateCount] = React.useState<number>(0);
  const [skippedEmptyRows, setSkippedEmptyRows] = React.useState<number>(0);
  const [parseError, setParseError] = React.useState<string>('');
  const [importResult, setImportResult] = React.useState<IAssetImportResult | undefined>(undefined);
  const [batchProgress, setBatchProgress] = React.useState<string>('');

  React.useEffect(() => {
    if (!options.isOpen) {
      setStep('pickFile');
      setSelectedFileName('');
      setFileBuffer(undefined);
      setTotalRows(0);
      setInsertCount(0);
      setUpdateCount(0);
      setSkippedEmptyRows(0);
      setParseError('');
      setImportResult(undefined);
      setBatchProgress('');
    }
  }, [options.isOpen]);

  // Chỉ báo hoàn tất khi đóng: trang cha ẩn dialog lúc tải lại dữ liệu nên sẽ mất màn hình kết quả.
  function handleClose(): void {
    if (step === 'importing') {
      return;
    }

    options.onClose();

    if (step === 'result' && importResult) {
      options.onCompleted(importResult);
    }
  }

  async function selectFile(selectedFile: File): Promise<void> {
    setParseError('');
    setSelectedFileName(selectedFile.name);

    try {
      const buffer: ArrayBuffer = await selectedFile.arrayBuffer();
      const existingCodeToIdMap: Map<string, number> = await loadProductCodeIdMap(options.siteUrl, options.spHttpClient);
      const preview = await previewAssetImportFromExcel(buffer, existingCodeToIdMap);

      setFileBuffer(buffer);
      setTotalRows(preview.totalRows);
      setInsertCount(preview.insertCount);
      setUpdateCount(preview.updateCount);
      setSkippedEmptyRows(preview.skippedEmptyRows);
      setStep('preview');
    } catch (error: unknown) {
      const message: string = error instanceof Error ? error.message : 'Không đọc được file Excel.';
      setParseError(message);
      showToast(message, 'error');
      setStep('pickFile');
      setFileBuffer(undefined);
    }
  }

  async function startImport(): Promise<void> {
    if (!fileBuffer) {
      return;
    }

    setStep('importing');
    setBatchProgress('Đang ghi dữ liệu lên SharePoint...');

    try {
      const result: IAssetImportResult = await importAssetsFromExcel({
        siteUrl: options.siteUrl,
        spHttpClient: options.spHttpClient,
        fileBuffer,
        onProgress: (completedBatches: number, totalBatches: number): void => {
          setBatchProgress('Đang ghi batch ' + String(completedBatches) + '/' + String(totalBatches) + '...');
        }
      });

      if (result.failed === 0) {
        showToast(buildImportToastMessage(result), 'success');
        options.onCompleted(result);
        options.onClose();
        return;
      }

      showToast(buildImportToastMessage(result), 'error');
      setImportResult(result);
      setStep('result');
    } catch (error: unknown) {
      const message: string = error instanceof Error ? error.message : 'Import thất bại.';
      showToast(message, 'error');
      setImportResult({
        inserted: 0,
        updated: 0,
        failed: totalRows,
        errors: [message],
        totalRows
      });
      setStep('result');
    }
  }

  return {
    step,
    selectedFileName,
    totalRows,
    insertCount,
    updateCount,
    skippedEmptyRows,
    parseError,
    importResult,
    batchProgress,
    handleClose,
    selectFile,
    startImport
  };
}
