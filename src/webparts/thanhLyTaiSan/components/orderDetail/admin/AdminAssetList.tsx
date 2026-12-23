import * as React from 'react';
import { AssetThumb, DataTable, StatusBadge, type IDataTableColumn, type IDataTableSortState } from '../../common';
import {
  getAssetStockStatusLabel,
  getAssetStockStatusVariant,
  type IAssetMonitorRecord,
  type IAssetMonitorSortState
} from '../../domain/assetMonitorUtils';
import type { IAssetMonitor } from '../../hooks/useAssetMonitor';
import { formatCurrency } from '../../utils/format';
import styles from '../AdminAssetMonitorPage.module.scss';

export interface IAdminAssetListProps {
  monitor: IAssetMonitor;
  lowStockThreshold: number;
}

export function AdminAssetList(props: IAdminAssetListProps): React.ReactElement {
  const { pageItems, sortState, setSortState, setSelectedProductCode } = props.monitor;

  const tableColumns: IDataTableColumn<IAssetMonitorRecord>[] = React.useMemo(
    () => [
      {
        key: 'assetCode',
        header: 'Mã',
        sortable: true,
        cellClassName: styles.codeCell,
        render: (record: IAssetMonitorRecord) => record.asset.assetCode
      },
      {
        key: 'assetName',
        header: 'Tên tài sản',
        sortable: true,
        minWidth: 240,
        render: (record: IAssetMonitorRecord) => (
          <div className={styles.assetCell}>
            <AssetThumb src={record.asset.imageUrl} size="sm" />
            <button
              type="button"
              className={styles.nameButton}
              onClick={(): void => setSelectedProductCode(record.asset.assetCode)}
            >
              {record.asset.assetName}
            </button>
          </div>
        )
      },
      {
        key: 'quantity',
        header: 'Tồn',
        sortable: true,
        align: 'right',
        cellClassName: styles.numCell,
        render: (record: IAssetMonitorRecord) => record.asset.quantity
      },
      {
        key: 'stockStatus',
        header: 'Trạng thái',
        sortable: true,
        render: (record: IAssetMonitorRecord) => (
          <StatusBadge
            label={getAssetStockStatusLabel(record.asset.quantity, props.lowStockThreshold)}
            variant={getAssetStockStatusVariant(record.asset.quantity, props.lowStockThreshold)}
          />
        )
      },
      {
        key: 'price',
        header: 'Giá',
        sortable: true,
        align: 'right',
        cellClassName: styles.numCell,
        render: (record: IAssetMonitorRecord) =>
          record.asset.price > 0 ? formatCurrency(record.asset.price) : 'Miễn phí'
      },
      {
        key: 'soldQty',
        header: 'Đã đăng ký',
        sortable: true,
        align: 'right',
        cellClassName: styles.numCell,
        render: (record: IAssetMonitorRecord) => record.soldQty
      },
      {
        key: 'cartQty',
        header: 'Trong giỏ',
        sortable: true,
        align: 'right',
        cellClassName: styles.numCell,
        render: (record: IAssetMonitorRecord) => record.cartQty
      },
      {
        key: 'legalEntity',
        header: 'Pháp nhân, địa điểm',
        sortable: true,
        minWidth: 180,
        render: (record: IAssetMonitorRecord) => (
          <div className={styles.entity}>
            <span>{record.asset.legalEntity || '-'}</span>
            {record.asset.site && <span className={styles.site}>{record.asset.site}</span>}
          </div>
        )
      },
      {
        key: 'visible',
        header: 'Hiển thị',
        sortable: true,
        render: (record: IAssetMonitorRecord) => (
          <StatusBadge
            label={record.asset.isVisibleToBuyer ? 'Có' : 'Không'}
            variant={record.asset.isVisibleToBuyer ? 'success' : 'neutral'}
          />
        )
      },
      {
        key: 'condition',
        header: 'Tình trạng',
        sortable: true,
        minWidth: 180,
        isLongText: true,
        render: (record: IAssetMonitorRecord) => record.asset.condition || '-'
      }
    ],
    [props.lowStockThreshold]
  );

  function handleTableSortChange(nextSort: IDataTableSortState): void {
    setSortState({
      columnKey: nextSort.columnKey as IAssetMonitorSortState['columnKey'],
      direction: nextSort.direction
    });
  }

  return (
    <DataTable
      items={pageItems}
      columns={tableColumns}
      getRowKey={(record: IAssetMonitorRecord) => record.asset.assetCode}
      sort={sortState}
      onSortChange={handleTableSortChange}
      tableClassName={styles.assetMonitorTable}
      ariaLabel="Danh sách tài sản"
    />
  );
}
