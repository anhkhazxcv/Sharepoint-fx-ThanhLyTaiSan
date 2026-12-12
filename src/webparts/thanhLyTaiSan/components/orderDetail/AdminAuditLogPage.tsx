import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  AppButton,
  ConfirmDialog,
  DataGate,
  DataTable,
  DialogSection,
  EmptyState,
  NoticeBanner,
  PageHeader,
  StatusBadge,
  type IDataTableColumn
} from '../common';
import { useToast } from '../ToastProvider';
import {
  AUDIT_ACTIONS,
  deleteAuditLogs,
  getAuditLogs,
  type IAuditLogFilters,
  type IAuditLogPage,
  type IAuditLogRecord
} from '../services/auditLogService';
import { formatDateTime } from '../utils/format';
import styles from './AdminAuditLogPage.module.scss';

export interface IAdminAuditLogPageProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
}

const DEFAULT_FILTERS: IAuditLogFilters = { searchCode: '', onlyIssues: false, action: '' };
const ISSUES_ONLY: string = 'issues';

function isIssue(record: IAuditLogRecord): boolean {
  return record.result !== 'Thành công';
}

function renderNumber(value: number | undefined): React.ReactNode {
  return value === undefined ? '-' : value;
}

function renderChange(value: number | undefined): React.ReactNode {
  if (value === undefined) {
    return '-';
  }

  return (
    <strong className={value < 0 ? styles.decrease : styles.increase}>{(value > 0 ? '+' : '') + String(value)}</strong>
  );
}

export function AdminAuditLogPage(props: IAdminAuditLogPageProps): React.ReactElement {
  const [filters, setFilters] = React.useState<IAuditLogFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = React.useState<string>('');
  const [records, setRecords] = React.useState<IAuditLogRecord[]>([]);
  const [nextPageUrl, setNextPageUrl] = React.useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [errorMessage, setErrorMessage] = React.useState<string>('');
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [isConfirmOpen, setIsConfirmOpen] = React.useState<boolean>(false);
  const [isDeleting, setIsDeleting] = React.useState<boolean>(false);
  const { showToast } = useToast();
  const requestIdRef = React.useRef<number>(0);

  const load = React.useCallback(
    (pageUrl?: string): void => {
      requestIdRef.current += 1;
      const requestId: number = requestIdRef.current;
      setIsLoading(true);
      setErrorMessage('');
      if (!pageUrl) {
        setSelectedIds([]);
      }

      getAuditLogs(props.siteUrl, props.spHttpClient, filters, pageUrl)
        .then((page: IAuditLogPage): void => {
          // Bộ lọc đã đổi trong lúc chờ: bỏ kết quả cũ.
          if (requestId !== requestIdRef.current) {
            return;
          }
          setRecords((previous: IAuditLogRecord[]) => (pageUrl ? previous.concat(page.records) : page.records));
          setNextPageUrl(page.nextPageUrl);
          setIsLoading(false);
        })
        .catch((error: Error): void => {
          if (requestId !== requestIdRef.current) {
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
    [filters, props.siteUrl, props.spHttpClient]
  );

  React.useEffect(() => {
    load();
    return (): void => {
      requestIdRef.current += 1;
    };
  }, [load]);

  function toggleSelected(id: number): void {
    setSelectedIds((previous: number[]) =>
      previous.indexOf(id) >= 0 ? previous.filter((item: number) => item !== id) : previous.concat(id)
    );
  }

  function handleDelete(): void {
    setIsDeleting(true);

    deleteAuditLogs(props.siteUrl, props.spHttpClient, selectedIds)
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
          setIsConfirmOpen(false);
          load();
        },
        (): undefined => undefined
      );
  }

  function searchCode(code: string): void {
    setSearchInput(code);
    setFilters({ ...DEFAULT_FILTERS, searchCode: code });
  }

  function renderCode(code: string): React.ReactNode {
    return code ? (
      <button type="button" className={styles.codeButton} title="Xem mọi dòng có mã này" onClick={(): void => searchCode(code)}>
        {code}
      </button>
    ) : (
      '-'
    );
  }

  const isAllSelected: boolean = records.length > 0 && selectedIds.length === records.length;
  const columns: IDataTableColumn<IAuditLogRecord>[] = [
    {
      key: 'select',
      header: 'Chọn',
      renderHeader: () => (
        <input
          type="checkbox"
          checked={isAllSelected}
          disabled={isLoading}
          aria-label="Chọn tất cả dòng đang hiển thị"
          onChange={(): void => setSelectedIds(isAllSelected ? [] : records.map((record: IAuditLogRecord) => record.id))}
        />
      ),
      render: (record: IAuditLogRecord) => (
        <input
          type="checkbox"
          checked={selectedIds.indexOf(record.id) >= 0}
          disabled={isLoading}
          aria-label={'Chọn dòng log ' + String(record.id)}
          onChange={(): void => toggleSelected(record.id)}
        />
      )
    },
    {
      key: 'created',
      header: 'Thời gian',
      cellClassName: styles.nowrap,
      render: (record: IAuditLogRecord) => formatDateTime(record.created)
    },
    { key: 'user', header: 'Người thực hiện', render: (record: IAuditLogRecord) => record.userName || '-' },
    { key: 'action', header: 'Thao tác', render: (record: IAuditLogRecord) => record.action },
    {
      key: 'result',
      header: 'Kết quả',
      cellClassName: styles.nowrap,
      render: (record: IAuditLogRecord) => (
        <StatusBadge
          label={record.result}
          variant={!isIssue(record) ? 'success' : record.result === 'Thất bại' ? 'danger' : 'warning'}
        />
      )
    },
    { key: 'orderId', header: 'Mã đơn', render: (record: IAuditLogRecord) => renderCode(record.orderId) },
    { key: 'productCode', header: 'Mã sản phẩm', render: (record: IAuditLogRecord) => renderCode(record.productCode) },
    { key: 'before', header: 'Tồn trước', align: 'right', render: (record: IAuditLogRecord) => renderNumber(record.stockBefore) },
    { key: 'change', header: 'Thay đổi', align: 'right', render: (record: IAuditLogRecord) => renderChange(record.quantityChange) },
    { key: 'after', header: 'Tồn sau', align: 'right', render: (record: IAuditLogRecord) => renderNumber(record.stockAfter) },
    {
      key: 'detail',
      header: 'Chi tiết',
      cellClassName: styles.detail,
      render: (record: IAuditLogRecord) => record.detail || '-'
    },
    {
      key: 'operationId',
      header: 'Mã thao tác',
      cellClassName: styles.nowrap,
      render: (record: IAuditLogRecord) => renderCode(record.operationId)
    }
  ];
  const hasFilter: boolean = !!filters.searchCode || filters.onlyIssues || !!filters.action;

  return (
    <section className={styles.card}>
      <ConfirmDialog
        isOpen={isConfirmOpen}
        title="Xác nhận xóa log"
        titleId="delete-log-dialog-title"
        isBlocking={isDeleting}
        onDismiss={(): void => {
          if (!isDeleting) {
            setIsConfirmOpen(false);
          }
        }}
        secondaryAction={{ label: 'Hủy', onClick: (): void => setIsConfirmOpen(false), disabled: isDeleting }}
        primaryAction={{ label: 'Xóa', loadingLabel: 'Đang xóa...', onClick: handleDelete, disabled: isDeleting }}
      >
        <DialogSection warning>
          Xóa {selectedIds.length} dòng log? Các dòng này sẽ không còn để đối chiếu tồn kho.
        </DialogSection>
        <DialogSection>Có thể khôi phục từ Thùng rác SharePoint.</DialogSection>
      </ConfirmDialog>
      <PageHeader
        title="Nhật ký"
        subtitle="Mọi lần thay đổi tồn kho và đơn hàng, mới nhất trước. Bấm vào một mã để xem toàn bộ dòng liên quan."
        actions={
          <>
            <AppButton
              variant="danger"
              disabled={isLoading || isDeleting || !selectedIds.length}
              onClick={(): void => setIsConfirmOpen(true)}
            >
              {selectedIds.length ? 'Xóa ' + String(selectedIds.length) + ' dòng' : 'Xóa log'}
            </AppButton>
            <AppButton variant="secondary" disabled={isLoading || isDeleting} onClick={(): void => load()}>
              Tải lại
            </AppButton>
          </>
        }
      />

      <div className={styles.filterPanel}>
        <form
          className={styles.filterField}
          onSubmit={(event: React.FormEvent<HTMLFormElement>): void => {
            event.preventDefault();
            setFilters({ ...filters, searchCode: searchInput.trim() });
          }}
        >
          <label className={styles.filterLabel} htmlFor="audit-log-search">
            Tìm theo mã (nhập đủ mã)
          </label>
          <div className={styles.searchRow}>
            <input
              id="audit-log-search"
              type="text"
              className={styles.input}
              placeholder="Mã đơn, mã sản phẩm hoặc mã thao tác"
              value={searchInput}
              onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setSearchInput(event.target.value)}
            />
            <AppButton type="submit">Tìm</AppButton>
          </div>
        </form>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Kết quả</span>
          <select
            className={styles.select}
            value={filters.onlyIssues ? ISSUES_ONLY : ''}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>): void =>
              setFilters({ ...filters, onlyIssues: event.target.value === ISSUES_ONLY })
            }
          >
            <option value="">Tất cả</option>
            <option value={ISSUES_ONLY}>Cần xử lý</option>
          </select>
        </label>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Thao tác</span>
          <select
            className={styles.select}
            value={filters.action}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>): void =>
              setFilters({ ...filters, action: event.target.value })
            }
          >
            <option value="">Tất cả</option>
            {AUDIT_ACTIONS.map((action: string) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </label>
      </div>

      <DataGate
        isLoading={isLoading}
        errorMessage={records.length ? '' : errorMessage}
        hasData={records.length > 0}
        loadingMessage="Đang tải nhật ký..."
        onRetry={(): void => load()}
      >
        {records.length ? (
          <>
            <DataTable<IAuditLogRecord>
              items={records}
              columns={columns}
              getRowKey={(record: IAuditLogRecord) => String(record.id)}
              getRowClassName={(record: IAuditLogRecord) => (isIssue(record) ? styles.issueRow : undefined)}
              tableClassName={styles.table}
              ariaLabel="Nhật ký thay đổi tồn kho và đơn hàng"
            />
            {errorMessage && <NoticeBanner variant="error">{errorMessage}</NoticeBanner>}
            <div className={styles.footer}>
              <span>Đang hiển thị {records.length} dòng</span>
              {nextPageUrl && (
                <AppButton variant="secondary" disabled={isLoading} onClick={(): void => load(nextPageUrl)}>
                  {isLoading ? 'Đang tải...' : 'Tải thêm'}
                </AppButton>
              )}
            </div>
          </>
        ) : (
          <EmptyState
            title={hasFilter ? 'Không có dòng nào phù hợp' : 'Chưa có nhật ký nào'}
            actionLabel={hasFilter ? 'Xóa bộ lọc' : undefined}
            onAction={(): void => searchCode('')}
          />
        )}
      </DataGate>
    </section>
  );
}
