import * as React from 'react';
import type { IOrderDetail } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { getOrderQuantity } from '../domain/orderQuantity';
import { AppButton, DataTable, EmptyState, PageHeader, StatusBadge, getStatusBadgeVariantFromOrderStatus, type IDataTableColumn } from '../common';
import styles from './OrderListPage.module.scss';

export interface IOrderListPageProps {
  orders: IOrderDetail[];
  onOpenOrder: (order: IOrderDetail) => void;
  onBrowseAssets: () => void;
}

export function OrderListPage(props: IOrderListPageProps): React.ReactElement {
  const columns: IDataTableColumn<IOrderDetail>[] = React.useMemo(
    () => [
      {
        key: 'orderCode',
        header: 'Mã đơn',
        cellClassName: styles.codeCell,
        render: (order: IOrderDetail) => (
          <button type="button" className={styles.codeLink} onClick={(): void => props.onOpenOrder(order)}>
            {order.orderCode}
          </button>
        )
      },
      {
        key: 'purchaseDate',
        header: 'Ngày mua',
        render: (order: IOrderDetail) => formatDate(order.purchaseDate)
      },
      {
        key: 'quantity',
        header: 'Số lượng',
        align: 'right',
        render: (order: IOrderDetail) => getOrderQuantity(order)
      },
      {
        key: 'totalAmount',
        header: 'Tổng tiền',
        align: 'right',
        render: (order: IOrderDetail) => formatCurrency(order.totalAmount)
      },
      {
        key: 'paymentStatus',
        header: 'Thanh toán',
        render: (order: IOrderDetail) => (
          <StatusBadge
            label={order.paymentStatus}
            variant={getStatusBadgeVariantFromOrderStatus(order.paymentStatus, 'payment')}
          />
        )
      },
      {
        key: 'handoverStatus',
        header: 'Bàn giao',
        render: (order: IOrderDetail) => (
          <StatusBadge
            label={order.handoverStatus}
            variant={getStatusBadgeVariantFromOrderStatus(order.handoverStatus, 'handover')}
          />
        )
      },
      {
        key: 'actions',
        header: 'Thao tác',
        align: 'right',
        render: (order: IOrderDetail) => (
          <AppButton variant="ghost" onClick={(): void => props.onOpenOrder(order)}>
            Xem chi tiết
          </AppButton>
        )
      }
    ],
    [props.onOpenOrder]
  );

  if (!props.orders.length) {
    return (
      <section className={styles.card}>
        <PageHeader title="Đơn hàng của tôi" />
        <EmptyState
          title="Chưa có đơn hàng nào"
          description="Đơn mua của bạn sẽ xuất hiện tại đây sau khi tạo từ giỏ hàng."
          actionLabel="Xem tài sản đang bán"
          onAction={props.onBrowseAssets}
        />
      </section>
    );
  }

  return (
    <section className={styles.card}>
      <PageHeader
        title="Đơn hàng của tôi"
        subtitle="Theo dõi tình trạng thanh toán và bàn giao các đơn đã đăng ký."
        meta={<span className={styles.summaryChip}>{props.orders.length} đơn</span>}
      />

      <DataTable
        items={props.orders}
        columns={columns}
        getRowKey={(order: IOrderDetail) => order.orderId}
        ariaLabel="Danh sách đơn hàng"
      />
    </section>
  );
}
