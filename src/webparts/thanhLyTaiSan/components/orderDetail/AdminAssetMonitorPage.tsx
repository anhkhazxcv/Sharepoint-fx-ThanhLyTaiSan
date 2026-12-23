import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, EmptyState, LoadingState, PageHeader, PaginationBar, StatCard, StatGrid } from '../common';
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
    <AppButton variant="primary" onClick={(): void => setIsImportDialogOpen(true)}>
      Nhập từ Excel
    </AppButton>
  );

  if (isLoading) {
    return (
      <section className={styles.card}>
        <PageHeader title="Quản lý tài sản" />
        <LoadingState message="Đang tải dữ liệu tài sản..." />
      </section>
    );
  }

  if (loadError) {
    return (
      <section className={styles.card}>
        <PageHeader title="Quản lý tài sản" />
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
      <section className={styles.card}>
        <PageHeader title="Quản lý tài sản" actions={importButton} />
        <EmptyState
          title="Chưa có tài sản nào"
          description="Nhập danh sách tài sản từ file Excel để bắt đầu."
        />
        {renderImportDialog()}
      </section>
    );
  }

  return (
    <section className={styles.card}>
      <PageHeader
        title="Quản lý tài sản"
        subtitle="Tồn kho, số lượng đã đăng ký mua và đang trong giỏ."
        actions={
          <>
            <AppButton variant="danger" onClick={(): void => setIsDeleteAllDialogOpen(true)}>
              Xóa tất cả
            </AppButton>
            {importButton}
          </>
        }
      />

      <StatGrid>
        <StatCard label="Mã tài sản" value={kpi.totalCount} />
        <StatCard label="Còn hàng" value={kpi.availableCount} />
        <StatCard label="Sắp hết" value={kpi.lowStockCount} />
        <StatCard label="Hết hàng" value={kpi.soldOutCount} />
        <StatCard label="Giá trị tồn" value={formatCurrency(kpi.remainingInventoryValue)} />
      </StatGrid>

      <AdminAssetFilters monitor={monitor} totalCount={props.assets.length} />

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
        <AdminAssetDetailPanel
          record={selectedRecord}
          relatedOrders={monitor.relatedOrders}
          lowStockThreshold={props.lowStockThreshold}
          onClose={(): void => monitor.setSelectedProductCode(undefined)}
          onOpenOrder={props.onOpenOrder}
        />
      )}

      {renderImportDialog()}
      {renderDeleteAllDialog()}
    </section>
  );
}
