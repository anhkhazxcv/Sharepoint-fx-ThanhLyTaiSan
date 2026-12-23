import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog } from '../common';
import type { IAssetImportResult } from '../types';
import { useAssetImport } from '../hooks/useAssetImport';
import styles from './AdminAssetImportDialog.module.scss';

export interface IAdminAssetImportDialogProps {
  isOpen: boolean;
  siteUrl: string;
  spHttpClient: SPHttpClient;
  onClose: () => void;
  onCompleted: (result: IAssetImportResult) => void;
}

export function AdminAssetImportDialog(props: IAdminAssetImportDialogProps): React.ReactElement {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const {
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
  } = useAssetImport({
    isOpen: props.isOpen,
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    onClose: props.onClose,
    onCompleted: props.onCompleted
  });

  function openFilePicker(): void {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const inputElement: HTMLInputElement = event.target;
    const selectedFile: File | undefined = inputElement.files?.[0];

    if (!selectedFile) {
      return;
    }

    // Xóa giá trị sau khi đọc xong để chọn lại đúng file đó vẫn được.
    const clearInput = (): void => {
      inputElement.value = '';
    };
    selectFile(selectedFile).then(clearInput, clearInput);
  }

  function renderBody(): React.ReactNode {
    if (step === 'pickFile') {
      return (
        <>
          <div className={styles.dropZone}>
            <p className={styles.dropZoneTitle}>Chọn file Excel (.xlsx, .xls)</p>
            <p className={styles.dropZoneHint}>Đọc sheet đầu tiên. Khóa upsert: ProductCode.</p>
            {selectedFileName ? <p className={styles.fileName}>{selectedFileName}</p> : <></>}
            <AppButton variant="secondary" onClick={openFilePicker}>
              Chọn file
            </AppButton>
          </div>
          {parseError ? <ul className={styles.errorList}>{parseError}</ul> : <></>}
        </>
      );
    }

    if (step === 'preview') {
      return (
        <>
          <p className={styles.fileName}>{selectedFileName}</p>
          <ul className={styles.summaryList}>
            <li>{totalRows} dòng hợp lệ</li>
            <li>Thêm mới: {insertCount}</li>
            <li>Cập nhật: {updateCount}</li>
            {skippedEmptyRows > 0 ? <li>Bỏ qua {skippedEmptyRows} dòng trống</li> : <></>}
          </ul>
        </>
      );
    }

    if (step === 'importing') {
      return <p className={styles.progressText}>{batchProgress}</p>;
    }

    if (!importResult) {
      return <></>;
    }

    return (
      <>
        <ul className={styles.summaryList}>
          <li>Đã thêm mới: {importResult.inserted}</li>
          <li>Đã cập nhật: {importResult.updated}</li>
          {importResult.failed > 0 ? <li>Lỗi: {importResult.failed}</li> : <></>}
        </ul>
        {importResult.errors.length ? (
          <ul className={styles.errorList}>
            {importResult.errors.map((errorMessage: string) => (
              <li key={errorMessage}>{errorMessage}</li>
            ))}
          </ul>
        ) : (
          <></>
        )}
      </>
    );
  }

  const isBlocking: boolean = step === 'importing';
  const isResultStep: boolean = step === 'result';

  return (
    <>
      <input
        ref={fileInputRef}
        className={styles.fileInput}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileChange}
      />

      <ConfirmDialog
        isOpen={props.isOpen}
        title={isResultStep ? 'Kết quả import' : 'Import sản phẩm'}
        isBlocking={isBlocking}
        onDismiss={handleClose}
        secondaryAction={
          isResultStep || step === 'pickFile'
            ? undefined
            : {
                label: 'Hủy',
                onClick: handleClose,
                disabled: isBlocking
              }
        }
        primaryAction={
          step === 'pickFile'
            ? {
                label: 'Chọn file',
                onClick: openFilePicker
              }
            : step === 'preview'
            ? {
                label: 'Xác nhận import',
                onClick: (): void => {
                  startImport().then((): undefined => undefined, (): undefined => undefined);
                }
              }
            : {
                label: isResultStep ? 'Đóng' : 'Đang import...',
                loadingLabel: 'Đang import...',
                onClick: handleClose,
                disabled: isBlocking
              }
        }
      >
        {renderBody()}
      </ConfirmDialog>
    </>
  );
}
