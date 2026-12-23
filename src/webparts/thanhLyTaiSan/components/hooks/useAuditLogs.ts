import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteAuditLogs, getAuditLogs } from '../services/auditLogService';
import { useToast } from '../ToastProvider';
import type { IAuditLogFilters, IAuditLogPage, IAuditLogRecord } from '../types';
import { useLatestRequest } from './useLatestRequest';

export interface IAuditLogsOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  filters: IAuditLogFilters;
  onDeleted: () => void;
}

export interface IAuditLogs {
  records: IAuditLogRecord[];
  nextPageUrl: string | undefined;
  isLoading: boolean;
  errorMessage: string;
  isDeleting: boolean;
  selectedIds: number[];
  setSelectedIds: React.Dispatch<React.SetStateAction<number[]>>;
  toggleSelected: (id: number) => void;
  /** Có pageUrl: tải thêm trang kế; không có: tải lại từ đầu. */
  load: (pageUrl?: string) => void;
  deleteSelected: () => void;
}

/** Đọc nhật ký theo bộ lọc, tải thêm từng trang và xóa các dòng đã chọn. */
export function useAuditLogs(options: IAuditLogsOptions): IAuditLogs {
  const { filters } = options;
  const { showToast } = useToast();
  const beginRequest = useLatestRequest();
  const [records, setRecords] = React.useState<IAuditLogRecord[]>([]);
  const [nextPageUrl, setNextPageUrl] = React.useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [errorMessage, setErrorMessage] = React.useState<string>('');
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [isDeleting, setIsDeleting] = React.useState<boolean>(false);

  const load = React.useCallback(
    (pageUrl?: string): void => {
      const isCurrent: () => boolean = beginRequest();
      setIsLoading(true);
      setErrorMessage('');
      if (!pageUrl) {
        setSelectedIds([]);
      }

      getAuditLogs(options.siteUrl, options.spHttpClient, filters, pageUrl)
        .then((page: IAuditLogPage): void => {
          // Bộ lọc đã đổi trong lúc chờ: bỏ kết quả cũ.
          if (!isCurrent()) {
            return;
          }
          setRecords((previous: IAuditLogRecord[]) => (pageUrl ? previous.concat(page.records) : page.records));
          setNextPageUrl(page.nextPageUrl);
          setIsLoading(false);
        })
        .catch((error: Error): void => {
          if (!isCurrent()) {
            return;
          }
          // eslint-disable-next-line no-console
          console.error('Không thể tải nhật ký', error);
          if (!pageUrl) {
            setRecords([]);
            setNextPageUrl(undefined);
          }
          setErrorMessage(error.message);
          setIsLoading(false);
        });
    },
    [beginRequest, filters, options.siteUrl, options.spHttpClient]
  );

  React.useEffect(() => {
    load();
  }, [load]);

  function toggleSelected(id: number): void {
    setSelectedIds((previous: number[]) =>
      previous.indexOf(id) >= 0 ? previous.filter((item: number) => item !== id) : previous.concat(id)
    );
  }

  function deleteSelected(): void {
    setIsDeleting(true);

    deleteAuditLogs(options.siteUrl, options.spHttpClient, selectedIds)
      .then((result: { deleted: number; failed: number }): void => {
        if (result.failed) {
          showToast(
            'Đã xóa ' + String(result.deleted) + ' dòng, ' + String(result.failed) + ' dòng không xóa được.',
            'error'
          );
        } else {
          showToast('Đã xóa ' + String(result.deleted) + ' dòng log.', 'success');
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể xóa log', error);
        showToast('Không thể xóa log. Vui lòng thử lại.', 'error');
      })
      .then(
        (): void => {
          setIsDeleting(false);
          options.onDeleted();
          load();
        },
        (): undefined => undefined
      );
  }

  return {
    records,
    nextPageUrl,
    isLoading,
    errorMessage,
    isDeleting,
    selectedIds,
    setSelectedIds,
    toggleSelected,
    load,
    deleteSelected
  };
}
