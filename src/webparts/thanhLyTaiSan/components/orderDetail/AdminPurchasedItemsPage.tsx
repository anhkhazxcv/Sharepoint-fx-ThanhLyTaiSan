import * as React from 'react';
import {
  AppButton,
  DataTable,
  EmptyState,
  PageHeader,
  PaginationBar,
  StatCard,
  StatusBadge,
  getStatusBadgeVariantFromOrderStatus,
  type IDataTableColumn,
  type IDataTableSortState
} from '../common';
import { useExcelExport } from '../hooks/useExcelExport';
import { usePagination } from '../hooks/usePagination';
import { formatCurrency, formatDate } from '../utils/format';
import type { IOrderDetail } from '../types';
import {
  buildPurchasedItemRows,
  filterPurchasedItemRows,
  sortPurchasedItemRows,
  summarizePurchasedItems,
  type IPurchasedItemRow,
  type IPurchasedItemSort,
  type IPurchasedItemSummary,
  type TPurchasedItemSortKey
} from '../domain/purchasedItemUtils';
import styles from './AdminPurchasedItemsPage.module.scss';

export interface IAdminPurchasedItemsPageProps {
  orders: IOrderDetail[];
  onOpenOrder: (order: IOrderDetail) => void;
}

const PAGE_SIZE_OPTIONS: number[] = [20, 50, 100];
const DEFAULT_SORT: IPurchasedItemSort = { columnKey: 'purchaseDate', direction: 'desc' };

function parseDateInputValue(value: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const parsedDate: Date = new Date(value);
  return isNaN(parsedDate.getTime()) ? undefined : parsedDate;
}

function getDistinctValues(rows: IPurchasedItemRow[], pick: (row: IPurchasedItemRow) => string): string[] {
  return rows
    .map(pick)
    .filter((value: string, index: number, values: string[]) => !!value && values.indexOf(value) === index);
}

export function AdminPurchasedItemsPage(props: IAdminPurchasedItemsPageProps): React.ReactElement {
  const { isExporting, exportPurchasedItems } = useExcelExport();
  const [search, setSearch] = React.useState<string>('');
  const [paymentStatus, setPaymentStatus] = React.useState<string>('');
  const [handoverStatus, setHandoverStatus] = React.useState<string>('');
  const [fromDateInput, setFromDateInput] = React.useState<string>('');
  const [toDateInput, setToDateInput] = React.useState<string>('');
  const [sort, setSort] = React.useState<IPurchasedItemSort>(DEFAULT_SORT);

  const allRows: IPurchasedItemRow[] = React.useMemo(() => buildPurchasedItemRows(props.orders), [props.orders]);
  const paymentStatuses: string[] = React.useMemo(
    () => getDistinctValues(allRows, (row: IPurchasedItemRow) => row.paymentStatus),
    [allRows]
  );
  const handoverStatuses: string[] = React.useMemo(
    () => getDistinctValues(allRows, (row: IPurchasedItemRow) => row.handoverStatus),
    [allRows]
  );

  const fromDate: Date | undefined = React.useMemo(() => parseDateInputValue(fromDateInput), [fromDateInput]);
  const toDate: Date | undefined = React.useMemo(() => parseDateInputValue(toDateInput), [toDateInput]);
  const isRangeInvalid: boolean = !!fromDate && !!toDate && fromDate.getTime() > toDate.getTime();

  const visibleRows: IPurchasedItemRow[] = React.useMemo(() => {
    if (isRangeInvalid) {
      return [];
    }

    const filtered: IPurchasedItemRow[] = filterPurchasedItemRows(allRows, {
      search: search,
      paymentStatus: paymentStatus,
      handoverStatus: handoverStatus,
      fromDate: fromDate,
      toDate: toDate
    });
    return sortPurchasedItemRows(filtered, sort);
  }, [allRows, fromDate, handoverStatus, isRangeInvalid, paymentStatus, search, sort, toDate]);

  const summary: IPurchasedItemSummary = React.useMemo(() => summarizePurchasedItems(visibleRows), [visibleRows]);
  const { pageItems, paginationProps } = usePagination<IPurchasedItemRow>(visibleRows, PAGE_SIZE_OPTIONS, [
    search,
    paymentStatus,
    handoverStatus,
    fromDateInput,
    toDateInput,
    sort
  ]);

  const hasFilter: boolean = !!search || !!paymentStatus || !!handoverStatus || !!fromDateInput || !!toDateInput;

  function clearFilters(): void {
    setSearch('');
    setPaymentStatus('');
    setHandoverStatus('');
    setFromDateInput('');
    setToDateInput('');
  }

  function handleExport(): void {
    if (!visibleRows.length || isExporting) {
      return;
    }

    exportPurchasedItems(visibleRows).then((): undefined => undefined, (): undefined => undefined);
  }

  const columns: IDataTableColumn<IPurchasedItemRow>[] = [
    {
      key: 'purchaseDate',
      header: 'Ngày mua',
      sortable: true,
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => formatDate(row.purchaseDate)
    },
    {
      key: 'assetCode',
      header: 'Mã tài sản',
      sortable: true,
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => row.assetCode || '-'
    },
    {
      key: 'assetName',
      header: 'Tên tài sản',
      sortable: true,
      cellClassName: styles.assetName,
      render: (row: IPurchasedItemRow) => row.assetName || '-'
    },
    {
      key: 'buyerName',
      header: 'Người mua',
      sortable: true,
      render: (row: IPurchasedItemRow) => (
        <div className={styles.buyer}>
          <span>{row.buyerName || '-'}</span>
          {row.buyerEmail && <span className={styles.muted}>{row.buyerEmail}</span>}
        </div>
      )
    },
    {
      key: 'orderCode',
      header: 'Mã đơn',
      sortable: true,
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => (
        <button
          type="button"
          className={styles.codeButton}
          title="Mở chi tiết đơn hàng"
          onClick={(): void => props.onOpenOrder(row.order)}
        >
          {row.orderCode}
        </button>
      )
    },
    {
      key: 'quantity',
      header: 'SL',
      sortable: true,
      align: 'right',
      render: (row: IPurchasedItemRow) => row.quantity
    },
    {
      key: 'amount',
      header: 'Thành tiền',
      sortable: true,
      align: 'right',
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => formatCurrency(row.amount)
    },
    {
      key: 'paymentStatus',
      header: 'Thanh toán',
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => (
        <StatusBadge
          label={row.paymentStatus}
          variant={getStatusBadgeVariantFromOrderStatus(row.paymentStatus, 'payment')}
        />
      )
    },
    {
      key: 'handoverStatus',
      header: 'Bàn giao',
      cellClassName: styles.nowrap,
      render: (row: IPurchasedItemRow) => (
        <StatusBadge
          label={row.handoverStatus}
          variant={getStatusBadgeVariantFromOrderStatus(row.handoverStatus, 'handover')}
        />
      )
    }
  ];

  return (
    <section className={styles.card}>
      <PageHeader
        title="Sản phẩm đã mua"
        subtitle="Từng sản phẩm trong mọi đơn hàng: ai mua, số lượng, đã thanh toán và bàn giao chưa."
        actions={
          <AppButton variant="secondary" disabled={!visibleRows.length || isExporting} onClick={handleExport}>
            {isExporting ? 'Đang xuất...' : 'Xuất Excel'}
          </AppButton>
        }
      />

      <div className={styles.kpiGrid}>
        <StatCard label="Dòng sản phẩm" value={summary.lineCount} />
        <StatCard label="Tổng số lượng" value={summary.totalQuantity} />
        <StatCard label="Chưa bàn giao" value={summary.pendingHandoverQuantity} meta="số lượng, gồm cả đơn chưa thanh toán" />
        <StatCard label="Tổng thành tiền" value={formatCurrency(summary.totalAmount)} />
      </div>

      <div className={styles.filterPanel}>
        <label className={styles.filterField + ' ' + styles.searchField}>
          <span className={styles.filterLabel}>Tìm kiếm</span>
          <input
            type="text"
            className={styles.input}
            placeholder="Mã/tên tài sản, mã đơn, người mua, email"
            value={search}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setSearch(event.target.value)}
          />
        </label>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Thanh toán</span>
          <select
            className={styles.input}
            value={paymentStatus}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>): void => setPaymentStatus(event.target.value)}
          >
            <option value="">Tất cả</option>
            {paymentStatuses.map((status: string) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Bàn giao</span>
          <select
            className={styles.input}
            value={handoverStatus}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>): void => setHandoverStatus(event.target.value)}
          >
            <option value="">Tất cả</option>
            {handoverStatuses.map((status: string) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Từ ngày</span>
          <input
            type="date"
            className={styles.input}
            value={fromDateInput}
            max={toDateInput || undefined}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setFromDateInput(event.target.value)}
          />
        </label>

        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Đến ngày</span>
          <input
            type="date"
            className={styles.input}
            value={toDateInput}
            min={fromDateInput || undefined}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setToDateInput(event.target.value)}
          />
        </label>
      </div>

      {visibleRows.length ? (
        <>
          <DataTable<IPurchasedItemRow>
            items={pageItems}
            columns={columns}
            getRowKey={(row: IPurchasedItemRow) => row.key}
            sort={sort}
            onSortChange={(next: IDataTableSortState): void =>
              setSort({ columnKey: next.columnKey as TPurchasedItemSortKey, direction: next.direction })
            }
            tableClassName={styles.table}
            ariaLabel="Danh sách sản phẩm đã mua"
          />
          <PaginationBar {...paginationProps} />
        </>
      ) : (
        <EmptyState
          title={isRangeInvalid ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc' : hasFilter ? 'Không có sản phẩm nào phù hợp' : 'Chưa có sản phẩm nào được mua'}
          actionLabel={hasFilter ? 'Xóa bộ lọc' : undefined}
          onAction={hasFilter ? clearFilters : undefined}
        />
      )}
    </section>
  );
}
