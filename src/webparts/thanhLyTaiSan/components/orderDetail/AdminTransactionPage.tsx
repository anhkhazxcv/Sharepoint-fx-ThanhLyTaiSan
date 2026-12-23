import * as React from 'react';
import { AppButton, EmptyState, PageHeader, PaginationBar } from '../common';
import { useAdminOrderList, type IAdminOrderList } from '../hooks/useAdminOrderList';
import type { IOrderDetail } from '../types';
import { scrollToElement } from '../utils/scrollToElement';
import { AdminBulkActionBar } from './admin/AdminBulkActionBar';
import { AdminOrderDialogs } from './admin/AdminOrderDialogs';
import { AdminOrderFilters } from './admin/AdminOrderFilters';
import { AdminOrderList } from './admin/AdminOrderList';
import styles from './AdminTransactionPage.module.scss';

const AdminTransactionExportDialog = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-transaction-export-dialog' */ './AdminTransactionExportDialog');
  return { default: module.AdminTransactionExportDialog };
});

export interface IAdminTransactionPageProps {
  orders: IOrderDetail[];
  onOpenOrder: (order: IOrderDetail) => void;
  onConfirmBulkPayment: (orderIds: string[]) => Promise<string[]>;
  onConfirmBulkHandover: (orderIds: string[]) => Promise<string[]>;
  onDeleteOrders: (orderIds: string[]) => Promise<string[]>;
  isProcessing?: boolean;
}

export function AdminTransactionPage(props: IAdminTransactionPageProps): React.ReactElement {
  const [isExportDialogOpen, setIsExportDialogOpen] = React.useState<boolean>(false);
  const listSectionRef = React.useRef<HTMLElement>(null);
  const list: IAdminOrderList = useAdminOrderList({
    orders: props.orders,
    isProcessing: props.isProcessing,
    onConfirmBulkPayment: props.onConfirmBulkPayment,
    onConfirmBulkHandover: props.onConfirmBulkHandover,
    onDeleteOrders: props.onDeleteOrders,
    onPageChanged: (): void => {
      window.requestAnimationFrame((): void => scrollToElement(listSectionRef.current ?? undefined));
    }
  });

  if (!props.orders.length) {
    return (
      <section className={styles.page}>
        <EmptyState
          title="Chưa có giao dịch nào"
          description="Danh sách giao dịch admin sẽ hiển thị tại đây khi SharePoint có dữ liệu đơn hàng."
        />
      </section>
    );
  }

  return (
    <section className={styles.card} ref={listSectionRef}>
      <PageHeader
        title="Quản lý giao dịch admin"
        subtitle="Theo dõi toàn bộ đơn hàng và lọc theo mã đơn, thanh toán, bàn giao."
        meta={<span className={styles.summaryChip}>Tổng giao dịch: {list.filteredOrders.length}</span>}
        actions={
          <AppButton variant="secondary" onClick={(): void => setIsExportDialogOpen(true)}>
            Xuất giao dịch
          </AppButton>
        }
      />

      <AdminOrderFilters
        searchValue={list.searchValue}
        paymentFilter={list.paymentFilter}
        handoverFilter={list.handoverFilter}
        paymentStatuses={list.paymentStatuses}
        handoverStatuses={list.handoverStatuses}
        onSearchChange={list.setSearchValue}
        onPaymentFilterChange={list.setPaymentFilter}
        onHandoverFilterChange={list.setHandoverFilter}
      />

      <AdminBulkActionBar
        allSelectableSelected={list.isAllSelected}
        selectableCount={list.selectableCount}
        selectedCount={list.selectedCount}
        isProcessing={props.isProcessing}
        onSelectAll={list.handleSelectAllFilteredOrders}
        onConfirmPayment={(): void => list.openBulkDialog('payment')}
        onConfirmHandover={(): void => list.openBulkDialog('handover')}
        onDelete={(): void => list.openBulkDialog('delete')}
      />

      {!list.filteredOrders.length ? (
        <div className={styles.noResult}>Không tìm thấy giao dịch phù hợp với điều kiện lọc.</div>
      ) : (
        <>
          <AdminOrderList list={list} isProcessing={props.isProcessing} onOpenOrder={props.onOpenOrder} />
          <PaginationBar {...list.paginationProps} />
        </>
      )}

      <AdminOrderDialogs list={list} isProcessing={props.isProcessing} />

      {isExportDialogOpen && (
        <React.Suspense fallback={<></>}>
          <AdminTransactionExportDialog
            isOpen={isExportDialogOpen}
            orders={list.filteredOrders}
            onClose={(): void => setIsExportDialogOpen(false)}
          />
        </React.Suspense>
      )}
    </section>
  );
}
