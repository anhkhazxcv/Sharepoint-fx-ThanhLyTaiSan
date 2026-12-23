import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  CheckboxField,
  SelectField,
  AppButton,
  ConfirmDialog,
  DataGate,
  DataTable,
  DialogSection,
  EmptyState,
  FilterPanel,
  NoticeBanner,
  PageHeader,
  StatusBadge,
  type IDataTableColumn
} from '../common';
import { AUDIT_ACTIONS } from '../constants/auditActions';
import { useAuditLogs } from '../hooks/useAuditLogs';
import type { IAuditLogFilters, IAuditLogRecord } from '../types';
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
  const [isConfirmOpen, setIsConfirmOpen] = React.useState<boolean>(false);
  const {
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
  } = useAuditLogs({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    filters,
    onDeleted: (): void => setIsConfirmOpen(false)
  });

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
        <CheckboxField
          checked={isAllSelected}
          indeterminate={!!selectedIds.length}
          disabled={isLoading}
          ariaLabel="Chọn tất cả dòng đang hiển thị"
          onChange={(): void => setSelectedIds(isAllSelected ? [] : records.map((record: IAuditLogRecord) => record.id))}
        />
      ),
      render: (record: IAuditLogRecord) => (
        <CheckboxField
          checked={selectedIds.indexOf(record.id) >= 0}
          disabled={isLoading}
          ariaLabel={'Chọn dòng log ' + String(record.id)}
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
    { key: 'user', header: 'Người thực hiện', minWidth: 130, render: (record: IAuditLogRecord) => record.userName || '-' },
    { key: 'action', header: 'Thao tác', minWidth: 100, render: (record: IAuditLogRecord) => record.action },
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
      isLongText: true,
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
        primaryAction={{ label: 'Xóa', loadingLabel: 'Đang xóa...', onClick: deleteSelected, disabled: isDeleting }}
      >
        <DialogSection warning>
          Xóa {selectedIds.length} dòng log? Các dòng này sẽ không còn để đối chiếu tồn kho.
        </DialogSection>
        <DialogSection>Có thể khôi phục từ Thùng rác SharePoint.</DialogSection>
      </ConfirmDialog>
      <PageHeader
        title="Nhật ký"
        subtitle="Mọi thay đổi tồn kho và đơn hàng. Bấm vào một mã để xem các dòng liên quan."
        actions={
          <>
            {selectedIds.length > 0 && (
              <AppButton variant="danger" disabled={isLoading || isDeleting} onClick={(): void => setIsConfirmOpen(true)}>
                {'Xóa ' + String(selectedIds.length) + ' dòng'}
              </AppButton>
            )}
            <AppButton variant="secondary" disabled={isLoading || isDeleting} onClick={(): void => load()}>
              Tải lại
            </AppButton>
          </>
        }
      />

      <FilterPanel
        searchValue={searchInput}
        searchLabel="Tìm theo mã (nhập đủ mã)"
        searchPlaceholder="Mã đơn, mã sản phẩm hoặc mã thao tác"
        onSearchChange={setSearchInput}
        onSearchSubmit={(): void => setFilters({ ...filters, searchCode: searchInput.trim() })}
        activeCount={(filters.onlyIssues ? 1 : 0) + (filters.action ? 1 : 0)}
        onClear={(): void => searchCode('')}
      >
        <SelectField
          label="Kết quả"
          value={filters.onlyIssues ? ISSUES_ONLY : ''}
          options={[{ value: ISSUES_ONLY, label: 'Cần xử lý' }]}
          emptyLabel="Tất cả"
          onChange={(value: string): void => setFilters({ ...filters, onlyIssues: value === ISSUES_ONLY })}
        />

        <SelectField
          label="Thao tác"
          value={filters.action}
          options={AUDIT_ACTIONS}
          emptyLabel="Tất cả"
          onChange={(value: string): void => setFilters({ ...filters, action: value })}
        />
      </FilterPanel>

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
