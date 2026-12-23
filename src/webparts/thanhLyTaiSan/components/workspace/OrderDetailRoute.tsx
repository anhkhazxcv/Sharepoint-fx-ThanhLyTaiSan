import * as React from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DataGate } from '../common';
import type { IOrderDetail, IOrderLineChange } from '../types';
import { ROUTE_PATHS, getReturnPath } from './routePaths';

const OrderDetailPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'order-detail-page' */ '../orderDetail/OrderDetailPage');
  return { default: module.OrderDetailPage };
});

export interface IOrderDetailRouteProps {
  orders: IOrderDetail[];
  isAdmin: boolean;
  isActionProcessing: boolean;
  fallbackPath: string;
  isLoading: boolean;
  loadError: string;
  onRetry: () => void;
  onConfirmPayment: (orderId: string) => void;
  onConfirmHandover: (orderId: string) => void;
  onEditOrder?: (orderId: string, changes: IOrderLineChange[]) => void;
}

export function OrderDetailRoute(props: IOrderDetailRouteProps): React.ReactElement {
  const params = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const orderDetail: IOrderDetail | undefined = props.orders.filter(
    (order: IOrderDetail) => order.orderId === params.orderId
  )[0];

  if (!orderDetail && (props.isLoading || props.loadError)) {
    return (
      <DataGate
        isLoading={props.isLoading}
        errorMessage={props.loadError}
        hasData={false}
        loadingMessage="Đang tải đơn hàng..."
        onRetry={props.onRetry}
      >
        {undefined}
      </DataGate>
    );
  }

  if (!orderDetail) {
    return <Navigate to={props.fallbackPath} replace />;
  }

  return (
    <OrderDetailPage
      orderDetail={orderDetail}
      isAdmin={props.isAdmin}
      isAdminView={props.fallbackPath === ROUTE_PATHS.admin}
      isActionProcessing={props.isActionProcessing}
      onConfirmPayment={props.onConfirmPayment}
      onConfirmHandover={props.onConfirmHandover}
      onEditOrder={props.onEditOrder}
      onBack={(): void => {
        navigate(getReturnPath(location.state, props.fallbackPath));
      }}
    />
  );
}
