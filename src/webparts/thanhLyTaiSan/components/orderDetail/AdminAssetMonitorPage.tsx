import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, EmptyState, PageHeader, PaginationBar, StatCard } from '../common';
import { useAssetMonitor, type IAssetMonitor } from '../hooks/useAssetMonitor';
import type { IAssetItem, IOrderDetail, IUserTransactionRecord } from '../types';
import { formatCurrency } from '../utils/format';
import { AdminAssetFilters } from './admin/AdminAssetFilters';
import { AdminAssetList } from './admin/AdminAssetList';
import { AdminAssetDetailPanel } from './AdminAssetDetailPanel';
import styles from './AdminAssetMonitorPage.module.scss';

const AdminAssetImportDialog = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-asset-import-dialog' */ './AdminAssetImportDialog');
  return { default: module.AdminAssetImportDialog };
});
const AdminAssetDeleteAllDialog = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-asset-delete-dialog' */ './AdminAssetDeleteAllDialog');
  return { default: module.AdminAssetDeleteAllDialog };
});

export interface IAdminAssetMonitorPageProps {
  spHttpClient: SPHttpClient;
  siteUrl: string;
  assets: IAssetItem[];
  transactions: IUserTransactionRecord[];
  lowStockThreshold: number;
  onOpenOrder: (order: IOrderDetail) => void;
  onAssetsRefresh?: () => Promise<unknown>;
}

export function AdminAssetMonitorPage(props: IAdminAssetMonitorPageProps): React.ReactElement {
  const [isImportDialogOpen, setIsImportDialogOpen] = React.useState<boolean>(false);
  const [isDeleteAllDialogOpen, setIsDeleteAllDialogOpen] = React.useState<boolean>(false);
  const monitor: IAssetMonitor = useAssetMonitor({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    assets: props.assets,
    transactions: props.transactions,
    lowStockThreshold: props.lowStockThreshold,
    onAssetsRefresh: props.onAssetsRefresh
  });
  const { isLoading, loadError, reloadCartLines, refreshAssetData, filteredRecords, kpi, selectedRecord } = monitor;

  function renderDeleteAllDialog(): React.ReactNode {
    if (!isDeleteAllDialogOpen) {
      return <></>;
    }

    return (
      <React.Suspense fallback={<></>}>
        <AdminAssetDeleteAllDialog
          siteUrl={props.siteUrl}
          spHttpClient={props.spHttpClient}
          orderCount={props.transactions.length}
          cartLineCount={monitor.cartLineCount}
          onClose={(): void => setIsDeleteAllDialogOpen(false)}
          onCompleted={refreshAssetData}
        />
      </React.Suspense>
    );
  }

  function renderImportDialog(): React.ReactNode {
    if (!isImportDialogOpen) {
      return <></>;
    }

    return (
      <React.Suspense fallback={<></>}>
        <AdminAssetImportDialog
          isOpen={isImportDialogOpen}
          siteUrl={props.siteUrl}
          spHttpClient={props.spHttpClient}
          onClose={(): void => setIsImportDialogOpen(false)}
          onCompleted={refreshAssetData}
        />
      </React.Suspense>
    );
  }

  const importButton: React.ReactElement = (
    <AppButton variant="secondary" onClick={(): void => setIsImportDialogOpen(true)}>
      Import sản phẩm
    </AppButton>
  );

  if (isLoading) {
    return <div className={styles.loadingState}>Đang tải dữ liệu giám sát tài sản...</div>;
  }

  if (loadError) {
    return (
      <section className={styles.page}>
        <EmptyState
          title={loadError}
          actionLabel="Thử lại"
          onAction={(): void => {
            reloadCartLines().catch((): void => undefined);
          }}
        />
      </section>
    );
  }

  if (!props.assets.length) {
    return (
      <section className={styles.page}>
        <PageHeader title="Giám sát tài sản" subtitle="Import hoặc đối soát tài sản từ SharePoint." actions={importButton} />
        <EmptyState
          title="Chưa có tài sản nào"
          description="Danh sách tài sản sẽ hiển thị khi SharePoint có dữ liệu trong lstSanPham."
        />
        {renderImportDialog()}
      </section>
    );
  }

  return (
    <section className={styles.page}>
      <PageHeader
        title="Giám sát tài sản"
        subtitle="Đối soát tồn kho, đơn đã đăng ký mua và hàng đang trong giỏ."
        meta={<span className={styles.summaryChip}>{filteredRecords.length} mã tài sản</span>}
        actions={
          <div className={styles.headerActions}>
            {importButton}
            <AppButton variant="danger" onClick={(): void => setIsDeleteAllDialogOpen(true)}>
              Xóa tất cả sản phẩm
            </AppButton>
          </div>
        }
      />

      <div className={styles.kpiGrid}>
        <StatCard label="Tổng mã tài sản" value={kpi.totalCount} />
        <StatCard label="Còn hàng" value={kpi.availableCount} />
        <StatCard label="Sắp hết" value={kpi.lowStockCount} />
        <StatCard label="Hết hàng" value={kpi.soldOutCount} />
        <StatCard label="Giá trị tồn còn lại" value={formatCurrency(kpi.remainingInventoryValue)} />
      </div>

      <AdminAssetFilters monitor={monitor} />

      {!filteredRecords.length ? (
        <EmptyState
          title="Không tìm thấy tài sản phù hợp"
          description="Thử đổi bộ lọc hoặc xóa điều kiện tìm kiếm."
          actionLabel="Xóa bộ lọc"
          onAction={monitor.resetFilters}
        />
      ) : (
        <>
          <AdminAssetList monitor={monitor} lowStockThreshold={props.lowStockThreshold} />
          <PaginationBar {...monitor.paginationProps} />
        </>
      )}

      {selectedRecord && (
        <>
          <button type="button" className={styles.backdrop} aria-label="Đóng chi tiết" onClick={(): void => monitor.setSelectedProductCode(undefined)} />
          <AdminAssetDetailPanel
            record={selectedRecord}
            relatedOrders={monitor.relatedOrders}
            lowStockThreshold={props.lowStockThreshold}
            onClose={(): void => monitor.setSelectedProductCode(undefined)}
            onOpenOrder={props.onOpenOrder}
          />
        </>
      )}

      {renderImportDialog()}
      {renderDeleteAllDialog()}
    </section>
  );
}
