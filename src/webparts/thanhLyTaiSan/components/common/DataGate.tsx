import * as React from 'react';
import { AppButton } from './AppButton';
import { EmptyState } from './EmptyState';
import { NoticeBanner } from './NoticeBanner';
import styles from './DataGate.module.scss';

export interface IDataGateProps {
  isLoading: boolean;
  errorMessage?: string;
  /** Đã có dữ liệu để hiển thị thì không che nội dung khi đang tải lại. */
  hasData: boolean;
  loadingMessage?: string;
  onRetry: () => void;
  children: React.ReactNode;
}

export function LoadingState(props: { message: string }): React.ReactElement {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} aria-hidden="true" />
      <span>{props.message}</span>
    </div>
  );
}

export function DataGate(props: IDataGateProps): React.ReactElement {
  if (!props.hasData && props.isLoading) {
    return <LoadingState message={props.loadingMessage || 'Đang tải dữ liệu...'} />;
  }

  if (!props.hasData && props.errorMessage) {
    return (
      <div className={styles.error}>
        <EmptyState title={props.errorMessage} actionLabel="Thử lại" onAction={props.onRetry} />
      </div>
    );
  }

  return (
    <>
      {props.errorMessage && (
        <div className={styles.error}>
          <NoticeBanner variant="error">
            <span className={styles.bannerContent}>
              {props.errorMessage}
              <AppButton variant="ghost" onClick={props.onRetry} disabled={props.isLoading}>
                Thử lại
              </AppButton>
            </span>
          </NoticeBanner>
        </div>
      )}
      {props.children}
    </>
  );
}
