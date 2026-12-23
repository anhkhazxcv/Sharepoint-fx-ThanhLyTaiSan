import * as React from 'react';
import { AppButton } from '../../common';
import { STATEMENT_FILE_EXTENSIONS } from '../../hooks/useBankStatementFile';
import styles from '../AdminPaymentReconciliationPage.module.scss';

export interface IStatementUploadZoneProps {
  isReading: boolean;
  onFile: (file: File | undefined) => void;
}

export function StatementUploadZone(props: IStatementUploadZoneProps): React.ReactElement {
  const [isDragging, setIsDragging] = React.useState<boolean>(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div
      className={styles.dropZone + (isDragging ? ' ' + styles.dropZoneActive : '')}
      onDragOver={(event: React.DragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(): void => setIsDragging(false)}
      onDrop={(event: React.DragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(false);
        props.onFile(event.dataTransfer.files[0]);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={STATEMENT_FILE_EXTENSIONS.join(',')}
        className={styles.hiddenInput}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
          const file: File | undefined = event.target.files ? event.target.files[0] : undefined;
          // Xóa giá trị để chọn lại đúng file đó vẫn được.
          event.target.value = '';
          props.onFile(file);
        }}
      />
      <strong>Kéo thả file sao kê Techcombank (.xls, .xlsx) vào đây</strong>
      <AppButton variant="secondary" disabled={props.isReading} onClick={(): void => fileInputRef.current?.click()}>
        {props.isReading ? 'Đang đọc file...' : 'Chọn file'}
      </AppButton>
      <ol className={styles.guide}>
        <li>Vào Internet Banking, mở sao kê tài khoản nhận tiền thanh lý.</li>
        <li>Chọn khoảng ngày cần đối soát, xuất file Excel.</li>
        <li>Kéo file vào đây. Có thể tải lại file đã đối soát: giao dịch đã xử lý không bị xác nhận lần nữa.</li>
      </ol>
      <span className={styles.muted}>File chỉ được đọc trên máy bạn, không tải lên SharePoint.</span>
    </div>
  );
}
