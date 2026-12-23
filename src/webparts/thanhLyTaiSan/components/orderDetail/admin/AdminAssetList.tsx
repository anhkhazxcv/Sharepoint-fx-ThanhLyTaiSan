import * as React from 'react';
import { DataTable, StatusBadge, type IDataTableColumn, type IDataTableSortState } from '../../common';
import { MAG_MEDIA_QUERIES } from '../../constants/breakpoints';
import {
  getAssetStockStatusLabel,
  getAssetStockStatusVariant,
  type IAssetMonitorRecord,
  type IAssetMonitorSortState
} from '../../domain/assetMonitorUtils';
import type { IAssetMonitor } from '../../hooks/useAssetMonitor';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatCurrency } from '../../utils/format';
import styles from '../AdminAssetMonitorPage.module.scss';

export interface IAdminAssetListProps {
  monitor: IAssetMonitor;
  lowStockThreshold: number;
}

/** Danh sách tài sản: bảng trên màn hình rộng, thẻ trên màn hình hẹp. */
export function AdminAssetList(props: IAdminAssetListProps): React.ReactElement {
  const isDesktopLayout: boolean = useMediaQuery(MAG_MEDIA_QUERIES.aboveTablet);
  const { pageItems, sortState, setSortState, setSelectedProductCode } = props.monitor;

  const tableColumns: IDataTableColumn<IAssetMonitorRecord>[] = React.useMemo(
    () => [
      {
        key: 'image',
        header: 'Ảnh',
        headerClassName: styles.thumbCell,
        cellClassName: styles.thumbCell,
        render: (record: IAssetMonitorRecord) =>
          record.asset.imageUrl ? (
            <img src={record.asset.imageUrl} alt="" className={styles.thumb} />
          ) : (
            <span className={styles.thumbFallback}>N/A</span>
          )
      },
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
        render: (record: IAssetMonitorRecord) => (
          <button
            type="button"
            className={styles.nameButton}
            onClick={(): void => setSelectedProductCode(record.asset.assetCode)}
          >
            {record.asset.assetName}
          </button>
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
        key: 'price',
        header: 'Giá',
        sortable: true,
        align: 'right',
        cellClassName: styles.numCell,
        render: (record: IAssetMonitorRecord) =>
          record.asset.price > 0 ? formatCurrency(record.asset.price) : 'Miễn phí'
      },
      {
        key: 'legalEntity',
        header: 'Pháp nhân',
        sortable: true,
        render: (record: IAssetMonitorRecord) => record.asset.legalEntity || '-'
      },
      {
        key: 'site',
        header: 'Site',
        sortable: true,
        render: (record: IAssetMonitorRecord) => record.asset.site || '-'
      },
      {
        key: 'condition',
        header: 'Tình trạng',
        sortable: true,
        render: (record: IAssetMonitorRecord) => record.asset.condition || '-'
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
        key: 'unit',
        header: 'Đơn vị',
        sortable: true,
        render: (record: IAssetMonitorRecord) => record.asset.unitOfMeasure || '-'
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

  if (isDesktopLayout) {
    return (
      <DataTable
        items={pageItems}
        columns={tableColumns}
        getRowKey={(record: IAssetMonitorRecord) => record.asset.assetCode}
        sort={sortState}
        onSortChange={handleTableSortChange}
        tableClassName={styles.assetMonitorTable}
        ariaLabel="Bảng giám sát tài sản"
      />
    );
  }

  return (
    <div className={styles.mobileList}>
      {pageItems.map((record: IAssetMonitorRecord) => (
        <article key={record.asset.assetCode} className={styles.mobileCard}>
          <div className={styles.mobileHeader}>
            <strong>{record.asset.assetCode}</strong>
            <button type="button" className={styles.nameButton} onClick={(): void => setSelectedProductCode(record.asset.assetCode)}>
              Chi tiết
            </button>
          </div>
          <div className={styles.mobileRow}>
            <span>Tên tài sản</span>
            <strong>{record.asset.assetName}</strong>
          </div>
          <div className={styles.mobileRow}>
            <span>Tồn</span>
            <strong>{record.asset.quantity}</strong>
          </div>
          <div className={styles.mobileRow}>
            <span>Trạng thái</span>
            <StatusBadge
              label={getAssetStockStatusLabel(record.asset.quantity, props.lowStockThreshold)}
              variant={getAssetStockStatusVariant(record.asset.quantity, props.lowStockThreshold)}
            />
          </div>
          <div className={styles.mobileRow}>
            <span>Hiển thị cho người mua</span>
            <StatusBadge
              label={record.asset.isVisibleToBuyer ? 'Có' : 'Không'}
              variant={record.asset.isVisibleToBuyer ? 'success' : 'neutral'}
            />
          </div>
          <div className={styles.mobileRow}>
            <span>Đã đăng ký / Trong giỏ</span>
            <strong>
              {record.soldQty} / {record.cartQty}
            </strong>
          </div>
        </article>
      ))}
    </div>
  );
}
